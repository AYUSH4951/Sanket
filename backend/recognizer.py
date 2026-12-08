"""Trained PyTorch (1D-CNN + Bi-GRU + Attention) ISL sign recognizer."""

from __future__ import annotations

import argparse
import pathlib
import time
from dataclasses import dataclass

import numpy as np
import torch
import torch.nn as nn

from landmarks import SEQUENCE_LEN, resample_sequence

DEFAULT_MODEL_PATH = pathlib.Path(__file__).resolve().parent / "models" / "isl_model.pt"


@dataclass(frozen=True)
class Prediction:
    word: str
    category: str
    distance: float
    confidence: float


class ISLNet(nn.Module):
    """1D-CNN + Bi-GRU + Attention pooling over normalized MediaPipe sequences."""

    def __init__(self, in_dim: int, num_classes: int, hidden: int = 128) -> None:
        super().__init__()
        self.stem = nn.Sequential(
            nn.Conv1d(in_dim, hidden, kernel_size=3, padding=1),
            nn.BatchNorm1d(hidden),
            nn.GELU(),
            nn.Dropout(0.15),
        )
        self.gru = nn.GRU(
            hidden, hidden, num_layers=2, batch_first=True, bidirectional=True, dropout=0.25
        )
        self.attn = nn.Linear(hidden * 2, 1)
        self.head = nn.Sequential(
            nn.LayerNorm(hidden * 2),
            nn.Dropout(0.3),
            nn.Linear(hidden * 2, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.stem(x.transpose(1, 2)).transpose(1, 2)
        h, _ = self.gru(h)
        weights = torch.softmax(self.attn(h), dim=1)
        pooled = torch.sum(h * weights, dim=1)
        return self.head(pooled)


class SignRecognizer:
    """Real-time inference wrapper around trained ISLNet checkpoint (isl_model.pt)."""

    def __init__(self, model_path: pathlib.Path = DEFAULT_MODEL_PATH) -> None:
        if not model_path.exists():
            raise FileNotFoundError(f"Trained model not found: {model_path}")

        ckpt = torch.load(model_path, map_location="cpu", weights_only=False)
        self.classes: list[str] = list(ckpt["classes"])
        self.seq_len: int = int(ckpt.get("sequence_len", SEQUENCE_LEN))
        self.safe_idx = np.array(ckpt["safe_indices"], dtype=np.int64)
        self.in_dim: int = int(ckpt["in_dim"])
        self.val_acc: float = float(ckpt.get("val_acc", 0.0))

        self.model = ISLNet(in_dim=self.in_dim, num_classes=len(self.classes))
        self.model.load_state_dict(ckpt["state_dict"])
        self.model.eval()

    def _to_model_features(self, seq_173: np.ndarray) -> np.ndarray:
        s = resample_sequence(seq_173, self.seq_len)[:, self.safe_idx]
        delta = np.diff(s, axis=0, prepend=s[:1])
        return np.concatenate([s, delta], axis=1).astype(np.float32)

    @torch.inference_mode()
    def predict(
        self,
        seq: np.ndarray,
        top_k: int = 5,
    ) -> list[Prediction]:
        """Return top-k predicted words sorted by descending softmax probability."""
        feats = self._to_model_features(seq)
        xb = torch.from_numpy(feats).unsqueeze(0)
        probs = torch.softmax(self.model(xb), dim=1).squeeze(0).numpy()

        top_indices = np.argsort(probs)[::-1][:top_k]
        return [
            Prediction(
                word=self.classes[int(i)],
                category="",
                distance=float(1.0 - probs[int(i)]),
                confidence=float(probs[int(i)]),
            )
            for i in top_indices
        ]


def main() -> int:
    parser = argparse.ArgumentParser(description="Inspect trained ISLNet model.")
    parser.add_argument("--info", action="store_true", help="Print loaded model classes and latency")
    args = parser.parse_args()

    rec = SignRecognizer()
    words = [c for c in rec.classes if c != "_idle_"]
    t0 = time.perf_counter()
    preds = rec.predict(np.zeros((rec.seq_len, 173), dtype=np.float32), top_k=3)
    ms = (time.perf_counter() - t0) * 1000.0
    print(f"Loaded {DEFAULT_MODEL_PATH.name} | words={len(words)} (+_idle_) | val_acc={100*rec.val_acc:.1f}% | latency={ms:.2f}ms")
    print(f"Blank sanity check: {preds[0].word} ({preds[0].confidence*100:.1f}%)")
    if args.info:
        print("Words:", ", ".join(words))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
