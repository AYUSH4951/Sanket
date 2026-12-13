"""ONNX Runtime recognizer wrapper for the pretrained 250-class asl-signs model."""

from __future__ import annotations

from dataclasses import dataclass
import json
import pathlib

import numpy as np
import onnxruntime as ort

from sign_config import (
    ASL_DAILY_WORDS_PATH,
    ASL_DEMO_VOCAB_PATH,
    ASL_ONNX_LABELS_PATH,
    ASL_ONNX_MODEL_PATH,
    DEMO_MODE_ENABLED,
)


@dataclass(frozen=True)
class Prediction:
    word: str
    category: str
    distance: float
    confidence: float

N_FACE = 468
N_LHAND = 21
N_POSE = 33
N_RHAND = 21
N_TOTAL_543 = N_FACE + N_LHAND + N_POSE + N_RHAND


def load_demo_vocab(
    path: pathlib.Path = ASL_DEMO_VOCAB_PATH,
    valid_labels: set[str] | None = None,
) -> tuple[list[str], list[str], list[str], bool]:
    """Load editable demo_vocab.json and return (effective_words, active, backup, enable_backup)."""
    default_active = [
        "hello", "thankyou", "please", "water", "sick", "mom",
        "callonphone", "go", "home", "where", "finish", "book",
    ]
    default_backup: list[str] = []
    active = list(default_active)
    backup = list(default_backup)
    enable_backup = False

    if path.exists():
        cfg = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(cfg.get("active"), list):
            active = [str(w).strip() for w in cfg["active"] if str(w).strip()]
        if isinstance(cfg.get("backup"), list):
            backup = [str(w).strip() for w in cfg["backup"] if str(w).strip()]
        enable_backup = bool(cfg.get("enable_backup", False))

    combined = active + (backup if enable_backup else [])
    deduped = list(dict.fromkeys(combined))
    if valid_labels is not None:
        deduped = [w for w in deduped if w in valid_labels]
    return deduped, active, backup, enable_backup


def assemble_543_frame(
    face: np.ndarray,
    left_hand: np.ndarray,
    pose: np.ndarray,
    right_hand: np.ndarray,
) -> np.ndarray:
    """Pack landmarks into [543, 3] Kaggle row order with NaNs for missing detections."""
    frame = np.full((N_TOTAL_543, 3), np.nan, dtype=np.float32)
    frame[0:N_FACE] = face[:N_FACE]
    frame[N_FACE : N_FACE + N_LHAND] = left_hand[:N_LHAND]
    frame[N_FACE + N_LHAND : N_FACE + N_LHAND + N_POSE] = pose[:N_POSE]
    frame[N_FACE + N_LHAND + N_POSE : N_TOTAL_543] = right_hand[:N_RHAND]
    return frame


def fill_missing_543_frames(
    seq_543: np.ndarray,
    valid_mask: list[bool] | np.ndarray,
) -> np.ndarray:
    """Hold/fill frames where neither hand was detected, preserving NaNs for undetected parts."""
    n = len(seq_543)
    if n == 0:
        return seq_543.astype(np.float32)
    mask = np.asarray(valid_mask, dtype=bool)
    valid_idx = np.where(mask)[0]
    if len(valid_idx) == 0 or len(valid_idx) == n:
        return seq_543.astype(np.float32)

    out = seq_543.astype(np.float32).copy()
    first_v, last_v = int(valid_idx[0]), int(valid_idx[-1])
    for i in range(0, first_v):
        out[i] = out[first_v]
    for i in range(last_v + 1, n):
        out[i] = out[last_v]

    # Repeat last valid frame across internal gaps so undetected landmarks stay NaN
    last_good = out[first_v]
    for i in range(first_v + 1, last_v):
        if mask[i]:
            last_good = out[i]
        else:
            out[i] = last_good
    return out


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits.astype(np.float64) - float(np.max(logits))
    exp = np.exp(shifted)
    return (exp / np.sum(exp)).astype(np.float32)


class AslOnnxRecognizer:
    """Real-time ONNX inference wrapper compatible with SignRecognizer API."""

    def __init__(
        self,
        model_path: pathlib.Path = ASL_ONNX_MODEL_PATH,
        labels_path: pathlib.Path = ASL_ONNX_LABELS_PATH,
        daily_words_path: pathlib.Path = ASL_DAILY_WORDS_PATH,
        demo_vocab_path: pathlib.Path = ASL_DEMO_VOCAB_PATH,
        demo_enabled: bool = DEMO_MODE_ENABLED,
    ) -> None:
        if not model_path.exists():
            raise FileNotFoundError(f"ASL ONNX model not found: {model_path}")
        if not labels_path.exists():
            raise FileNotFoundError(f"ASL label map not found: {labels_path}")

        self.model_path = model_path
        self.label_map: dict[str, int] = json.loads(labels_path.read_text(encoding="utf-8"))
        id_to_sign = {int(idx): str(word) for word, idx in self.label_map.items()}
        self.classes: list[str] = [id_to_sign[i] for i in range(len(id_to_sign))]

        self.session = ort.InferenceSession(
            str(model_path),
            providers=["CPUExecutionProvider"],
        )
        self.input_name = self.session.get_inputs()[0].name
        self.output_name = self.session.get_outputs()[0].name

        # Load daily-use whitelist; all non-daily words stay suggestion-only (extended_words)
        daily_use: set[str] = set()
        if daily_words_path.exists():
            cfg = json.loads(daily_words_path.read_text(encoding="utf-8"))
            raw_daily = cfg.get("daily_use", [])
            if isinstance(raw_daily, list):
                daily_use = {str(w) for w in raw_daily if str(w) in self.label_map}
        else:
            daily_use = set(self.classes)

        self.core_words: set[str] = daily_use
        self.extended_words: set[str] = set(self.classes) - daily_use
        self.per_word_thresholds: dict[str, float] = {}

        # Load focused demo vocabulary for restricted probability evaluation
        self.demo_vocab_path = demo_vocab_path
        self.demo_enabled = bool(demo_enabled)
        demo_words, active, backup, enable_backup = load_demo_vocab(
            demo_vocab_path,
            valid_labels=set(self.label_map.keys()),
        )
        self.demo_active_words = active
        self.demo_backup_words = backup
        self.demo_enable_backup = enable_backup
        self.demo_vocab: list[str] = demo_words
        self.demo_indices: list[int] = [int(self.label_map[w]) for w in demo_words]

    def _run_softmax_250(self, seq_543: np.ndarray) -> np.ndarray:
        arr = np.asarray(seq_543, dtype=np.float32)
        if arr.ndim != 3 or arr.shape[1:] != (N_TOTAL_543, 3):
            raise ValueError(f"Expected (T, {N_TOTAL_543}, 3) array, got {arr.shape}")
        if len(arr) == 0:
            return np.zeros((0,), dtype=np.float32)
        logits = self.session.run([self.output_name], {self.input_name: arr})[0]
        return _softmax(logits)

    def predict(self, seq_543: np.ndarray, top_k: int = 3) -> list[Prediction]:
        """Run asl-signs.onnx on (T, 543, 3) and return full-250 top-k predictions."""
        probs = self._run_softmax_250(seq_543)
        if probs.size == 0:
            return []
        top_indices = np.argsort(probs)[::-1][:top_k]
        return [
            Prediction(
                word=self.classes[int(i)],
                category="daily" if self.classes[int(i)] in self.core_words else "novelty",
                distance=float(1.0 - probs[int(i)]),
                confidence=float(probs[int(i)]),
            )
            for i in top_indices
        ]

    def predict_restricted(
        self,
        seq_543: np.ndarray,
        top_k: int = 3,
        raw_top_k: int = 5,
    ) -> dict[str, object]:
        """Softmax over 250 classes, compute demo vocab_mass, and renormalize demo probs."""
        probs_250 = self._run_softmax_250(seq_543)
        if probs_250.size == 0:
            return {
                "raw_top": [],
                "restricted_top": [],
                "vocab_mass": 0.0,
            }

        raw_indices = np.argsort(probs_250)[::-1][:raw_top_k]
        raw_top = [
            Prediction(
                word=self.classes[int(i)],
                category="daily" if self.classes[int(i)] in self.core_words else "novelty",
                distance=float(1.0 - probs_250[int(i)]),
                confidence=float(probs_250[int(i)]),
            )
            for i in raw_indices
        ]

        if not self.demo_indices:
            return {
                "raw_top": raw_top,
                "restricted_top": raw_top[:top_k],
                "vocab_mass": 1.0,
            }

        demo_probs = probs_250[self.demo_indices].astype(np.float64)
        vocab_mass = float(np.sum(demo_probs))
        if vocab_mass > 1e-12:
            norm_probs = (demo_probs / vocab_mass).astype(np.float32)
        else:
            norm_probs = np.zeros_like(demo_probs, dtype=np.float32)

        order = np.argsort(norm_probs)[::-1][:top_k]
        restricted_top = [
            Prediction(
                word=self.demo_vocab[int(j)],
                category="demo",
                distance=float(1.0 - norm_probs[int(j)]),
                confidence=float(norm_probs[int(j)]),
            )
            for j in order
        ]
        return {
            "raw_top": raw_top,
            "restricted_top": restricted_top,
            "vocab_mass": vocab_mass,
        }
