"""FastAPI WebSocket server for real-time ISL sign recognition from JPEG frames."""

from __future__ import annotations

import base64
import json
import pathlib
import struct
import sys
import time

_BACKEND_DIR = str(pathlib.Path(__file__).resolve().parent)
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)

import cv2
import mediapipe as mp
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from mediapipe.tasks.python.vision import RunningMode

from asl_onnx_recognizer import (
    N_FACE,
    AslOnnxRecognizer,
    Prediction,
    assemble_543_frame,
    fill_missing_543_frames,
    load_demo_vocab,
)
from landmarks import (
    _create_landmarker,
    _frame_motion,
    _landmarks_to_array,
    fill_missing_hand_frames,
    normalize_frame,
)
from sentence_builder import build_sentence
from sign_config import (
    ACTIVE_HAND_Y_MAX,
    ASL_ACTIVE_HAND_Y_MAX,
    ASL_CONSECUTIVE_MIN_CONF,
    ASL_DEMO_VOCAB_PATH,
    ASL_MIN_CAPTURE_FRAMES,
    ASL_MIN_COMMIT_CONF,
    ASL_MIN_MARGIN,
    ASL_MIN_TRIMMED_FRAMES,
    ASL_MIRROR_INPUT,
    DEBUG_OVERLAY,
    DEMO_CONSECUTIVE_MIN_CONF,
    DEMO_HIGH_CONF_OVERRIDE,
    DEMO_MIN_CONF,
    DEMO_MIN_MARGIN,
    DEMO_MIN_VOCAB_MASS,
    DEMO_MODE_ENABLED,
    EXTENDED_AUTO_COMMIT,
    LANDMARK_LOG_DIR,
    LOG_DIR,
    LOG_PER_FRAME,
    LOG_PREDICTIONS_TO_FILE,
    MIN_TRIMMED_FRAMES,
    MODE,
    MOTION_EMA_ALPHA,
    SAVE_LANDMARK_LOG,
    SENTENCE_IDLE_TIMEOUT,
    WS_END_PAUSE_SEC,
    WS_LOG_PATH,
    WS_MAX_CAPTURE_FRAMES,
    WS_MAX_CAPTURE_SEC,
    WS_MIN_CAPTURE_FRAMES,
    WS_START_MOTION_THRESH,
    WS_STOP_MOTION_THRESH,
)

app = FastAPI(title="Sanket Sign Recognition Server", version="0.4.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_recognizer: AslOnnxRecognizer | None = None


def get_recognizer(mode: str | None = None) -> AslOnnxRecognizer:
    """Lazily load and cache the ASL ONNX recognizer."""
    global _recognizer
    active_mode = mode or MODE
    if active_mode != "asl_onnx":
        raise ValueError(f"Unsupported sign recognition MODE: {active_mode!r}")
    if _recognizer is None:
        _recognizer = AslOnnxRecognizer()
    return _recognizer


def _log_line(line: str) -> None:
    print(line, flush=True)
    if LOG_PREDICTIONS_TO_FILE:
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        with WS_LOG_PATH.open("a", encoding="utf-8") as fh:
            fh.write(f"{line}\n")


def _extract_timestamp_and_jpeg(
    msg: dict[str, object],
) -> tuple[bytes | None, float | None, str | None]:
    """Decode binary (optionally SK-timestamped) or JSON frame/command payloads."""
    frame_bytes = msg.get("bytes")
    client_ts_ms: float | None = None

    if isinstance(frame_bytes, (bytes, bytearray)):
        raw = bytes(frame_bytes)
        if len(raw) > 10 and raw[:2] == b"SK" and raw[10:12] == b"\xff\xd8":
            client_ts_ms = float(struct.unpack("<d", raw[2:10])[0])
            raw = raw[10:]
        return raw, client_ts_ms, None

    text = msg.get("text")
    if isinstance(text, str) and text:
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            return None, None, None
        cmd_type = data.get("type")
        if cmd_type in {"reset", "undo"}:
            return None, None, str(cmd_type)
        ts_val = data.get("timestamp")
        if isinstance(ts_val, (int, float)):
            client_ts_ms = float(ts_val)
        b64 = data.get("frame")
        if isinstance(b64, str):
            if "," in b64:
                b64 = b64.split(",", 1)[1]
            return base64.b64decode(b64), client_ts_ms, None

    return None, None, None


def _decode_jpeg(payload: bytes) -> np.ndarray | None:
    arr = np.frombuffer(payload, dtype=np.uint8)
    if arr.size == 0:
        return None
    return cv2.imdecode(arr, cv2.IMREAD_COLOR)


def _active_trim_bounds(
    seq_173: np.ndarray,
    min_frames: int = MIN_TRIMMED_FRAMES,
    hand_y_max: float = ACTIVE_HAND_Y_MAX,
) -> tuple[int, int]:
    """Return active [start, end) slice matching landmarks.trim_active_frames."""
    n = len(seq_173)
    if n < min_frames:
        return 0, n
    lw_raised = (seq_173[:, 171] > 0.5) & (seq_173[:, 40] < hand_y_max)
    rw_raised = (seq_173[:, 172] > 0.5) & (seq_173[:, 43] < hand_y_max)
    idx = np.where(lw_raised | rw_raised)[0]
    if len(idx) == 0:
        return 0, 0
    return int(idx[0]), int(idx[-1]) + 1


def _maybe_save_landmark_segment(
    seq_173: np.ndarray,
    seq_543: np.ndarray | None,
    preds: list[Prediction],
    committed: bool,
    mode: str,
) -> None:
    """Persist raw segment landmarks to LOG_DIR/landmarks/ when SAVE_LANDMARK_LOG is enabled."""
    if not SAVE_LANDMARK_LOG:
        return
    LANDMARK_LOG_DIR.mkdir(parents=True, exist_ok=True)
    ts_ms = int(time.time() * 1000)
    out_path = LANDMARK_LOG_DIR / f"seg_{mode}_{ts_ms}.npz"
    payload: dict[str, object] = {
        "seq_173": seq_173.astype(np.float16),
        "mode": mode,
        "committed": bool(committed),
        "top3_words": np.array([p.word for p in preds[:3]]),
        "top3_conf": np.array([float(p.confidence) for p in preds[:3]], dtype=np.float32),
    }
    if seq_543 is not None:
        payload["seq_543"] = seq_543.astype(np.float16)
    np.savez_compressed(out_path, **payload)


def evaluate_commit_rule(
    preds: list[Prediction],
    prev_top1_word: str | None,
    per_word_thresholds: dict[str, float] | None = None,
    extended_words: set[str] | None = None,
    mode: str | None = None,
) -> tuple[bool, str, str | None]:
    """Decide whether to commit Top-1 using daily-use gating, confidence, margin, or 2x repeat."""
    del per_word_thresholds, mode
    if not preds:
        return False, "no_preds", None

    top1 = preds[0]
    if extended_words and top1.word in extended_words and not EXTENDED_AUTO_COMMIT:
        return False, "extended_top3_only", None

    top2_conf = preds[1].confidence if len(preds) > 1 else 0.0
    margin = top1.confidence - top2_conf

    if top1.confidence >= ASL_MIN_COMMIT_CONF and margin >= ASL_MIN_MARGIN:
        return True, "asl_conf_margin", None
    if (
        prev_top1_word is not None
        and top1.word == prev_top1_word
        and top1.confidence >= ASL_CONSECUTIVE_MIN_CONF
    ):
        return True, "asl_consecutive_2x", None
    return False, "hold_for_confirm", top1.word


def evaluate_demo_commit_rule(
    restricted_preds: list[Prediction],
    vocab_mass: float,
    prev_top1_word: str | None,
) -> tuple[bool, str, str | None]:
    """Evaluate restricted Demo Mode commit/rejection using closest-word demo probabilities."""
    if not restricted_preds:
        return False, "no_preds", None
    if DEMO_MIN_VOCAB_MASS > 0.0 and vocab_mass < DEMO_MIN_VOCAB_MASS:
        return False, "low_vocab_mass", None

    top1 = restricted_preds[0]
    top2_conf = restricted_preds[1].confidence if len(restricted_preds) > 1 else 0.0
    margin = top1.confidence - top2_conf

    if top1.confidence >= DEMO_HIGH_CONF_OVERRIDE:
        return True, "demo_high_conf", None
    if top1.confidence >= DEMO_MIN_CONF and margin >= DEMO_MIN_MARGIN:
        return True, "demo_conf_margin", None
    if (
        prev_top1_word is not None
        and top1.word == prev_top1_word
        and top1.confidence >= DEMO_CONSECUTIVE_MIN_CONF
    ):
        return True, "demo_consecutive_2x", None
    return False, "hold_for_confirm", top1.word


@app.get("/health")
def health() -> dict[str, object]:
    """Readiness check reporting active mode and loaded model class count."""
    rec = get_recognizer()
    demo_active = bool(DEMO_MODE_ENABLED and MODE == "asl_onnx" and isinstance(rec, AslOnnxRecognizer))
    return {
        "status": "ok",
        "mode": MODE,
        "classes": len(rec.demo_vocab) if demo_active else len(rec.classes),
        "demo_mode": demo_active,
        "debug_overlay": DEBUG_OVERLAY,
    }


@app.get("/api/words")
def api_words() -> dict[str, object]:
    """Return active mode and supported words (restricted to demo_vocab when Demo Mode is on)."""
    rec = get_recognizer()
    demo_active = bool(DEMO_MODE_ENABLED and MODE == "asl_onnx" and isinstance(rec, AslOnnxRecognizer))
    if demo_active:
        demo_words = list(rec.demo_vocab)
        return {
            "mode": MODE,
            "words": demo_words,
            "core": demo_words,
            "extended": [],
            "demo_mode": True,
            "debug_overlay": DEBUG_OVERLAY,
        }
    words = [c for c in rec.classes if c != "_idle_"]
    return {
        "mode": MODE,
        "words": words,
        "core": sorted(rec.core_words),
        "extended": sorted(rec.extended_words),
        "demo_mode": False,
        "debug_overlay": DEBUG_OVERLAY,
    }


@app.get("/api/demo-vocab")
def api_demo_vocab() -> dict[str, object]:
    """Return focused demo vocabulary configuration and tunable thresholds."""
    rec = get_recognizer()
    valid_labels = set(rec.classes)
    words, active, backup, enable_backup = load_demo_vocab(
        ASL_DEMO_VOCAB_PATH,
        valid_labels=valid_labels,
    )
    return {
        "demo_enabled": bool(DEMO_MODE_ENABLED and MODE == "asl_onnx"),
        "debug_overlay": DEBUG_OVERLAY,
        "words": words,
        "active": active,
        "backup": backup,
        "enable_backup": enable_backup,
        "thresholds": {
            "DEMO_MIN_VOCAB_MASS": DEMO_MIN_VOCAB_MASS,
            "DEMO_MIN_CONF": DEMO_MIN_CONF,
            "DEMO_MIN_MARGIN": DEMO_MIN_MARGIN,
            "DEMO_HIGH_CONF_OVERRIDE": DEMO_HIGH_CONF_OVERRIDE,
            "DEMO_CONSECUTIVE_MIN_CONF": DEMO_CONSECUTIVE_MIN_CONF,
        },
    }


@app.websocket("/ws/sign")
async def ws_sign(websocket: WebSocket) -> None:
    """Accept JPEG frames and emit {state, word?, confidence?, top3?, committed?, glosses?, det?, sentence?} JSON."""
    await websocket.accept()
    active_mode = MODE
    rec = get_recognizer(active_mode)
    is_asl_onnx = active_mode == "asl_onnx"

    capture_frames: list[np.ndarray] = []
    capture_frames_543: list[np.ndarray] = []
    capture_valid_hands: list[bool] = []
    words: list[str] = []
    capturing = False
    prev_feat: np.ndarray | None = None
    last_valid_feat: np.ndarray | None = None
    last_valid_543: np.ndarray | None = None
    smooth_motion = 0.0
    motion_streak = 0
    capture_start_sec = 0.0
    last_active_sec = 0.0
    last_commit_sec = 0.0
    prev_top1_word: str | None = None
    segment_id = 0
    last_ts_ms = -1

    with _create_landmarker(RunningMode.VIDEO) as landmarker:
        t0 = time.perf_counter()
        client_t0_ms: float | None = None
        last_frame_sec = 0.0
        prev_any_hand = False
        prev_543: np.ndarray | None = None

        try:
            while True:
                msg = await websocket.receive()
                if msg.get("type") == "websocket.disconnect":
                    break

                frame_bytes, client_ts_ms, cmd = _extract_timestamp_and_jpeg(msg)
                if cmd == "reset":
                    capture_frames.clear()
                    capture_frames_543.clear()
                    capture_valid_hands.clear()
                    words.clear()
                    capturing = False
                    prev_feat = None
                    last_valid_feat = None
                    last_valid_543 = None
                    smooth_motion = 0.0
                    motion_streak = 0
                    prev_top1_word = None
                    last_commit_sec = 0.0
                    prev_any_hand = False
                    prev_543 = None
                    await websocket.send_json({"state": "IDLE", "glosses": [], "sentence": ""})
                    continue

                if cmd == "undo":
                    if words:
                        words.pop()
                    prev_top1_word = None
                    rebuilt = build_sentence(words, mode=active_mode) if words else ""
                    await websocket.send_json({
                        "state": "IDLE",
                        "glosses": list(words),
                        "sentence": rebuilt,
                    })
                    continue

                if not frame_bytes:
                    continue

                bgr_frame = _decode_jpeg(frame_bytes)
                if bgr_frame is None:
                    continue
                if is_asl_onnx and ASL_MIRROR_INPUT:
                    bgr_frame = cv2.flip(bgr_frame, 1)

                wall_sec = time.perf_counter() - t0
                if client_ts_ms is not None:
                    if client_t0_ms is None:
                        client_t0_ms = client_ts_ms
                    frame_sec = max(last_frame_sec + 0.001, (client_ts_ms - client_t0_ms) / 1000.0)
                else:
                    frame_sec = max(last_frame_sec + 0.001, wall_sec)
                last_frame_sec = frame_sec

                rgb_frame = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)
                timestamp_ms = max(last_ts_ms + 1, int(frame_sec * 1000))
                last_ts_ms = timestamp_ms

                mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)
                result = landmarker.detect_for_video(mp_img, timestamp_ms)

                pose = _landmarks_to_array(result.pose_landmarks, 33)
                lh = _landmarks_to_array(result.left_hand_landmarks, 21)
                rh = _landmarks_to_array(result.right_hand_landmarks, 21)
                frame_543 = (
                    assemble_543_frame(
                        _landmarks_to_array(result.face_landmarks, N_FACE),
                        lh,
                        pose,
                        rh,
                    )
                    if is_asl_onnx
                    else None
                )

                has_pose = bool(result.pose_landmarks)
                has_lh = bool(result.left_hand_landmarks)
                has_rh = bool(result.right_hand_landmarks)
                any_hand = has_lh or has_rh
                det_info = {"lh": has_lh, "rh": has_rh, "pose": has_pose}

                feat = normalize_frame(pose, lh, rh)
                raw_motion = _frame_motion(prev_feat, feat)
                smooth_motion = (
                    MOTION_EMA_ALPHA * raw_motion + (1.0 - MOTION_EMA_ALPHA) * smooth_motion
                )
                prior_feat = prev_feat
                prior_any_hand = prev_any_hand
                prior_543 = prev_543
                prev_feat = feat
                prev_any_hand = any_hand
                prev_543 = frame_543
                if any_hand:
                    last_valid_feat = feat
                    if frame_543 is not None:
                        last_valid_543 = frame_543

                since_active = (frame_sec - last_active_sec) if capturing else 0.0
                if LOG_PER_FRAME:
                    _log_line(
                        f"[WS FRAME] t={frame_sec:.3f}s motion={smooth_motion:.4f} "
                        f"raw={raw_motion:.4f} any_hand={any_hand} "
                        f"state={'capturing' if capturing else 'idle'} "
                        f"since_active={since_active:.3f}s buf={len(capture_frames)}"
                    )

                if not capturing:
                    if any_hand and smooth_motion >= WS_START_MOTION_THRESH:
                        motion_streak += 1
                        required_streak = 1 if is_asl_onnx else 2
                        if motion_streak >= required_streak:
                            capturing = True
                            if prior_any_hand and prior_feat is not None:
                                capture_frames = [prior_feat, feat]
                                capture_frames_543 = (
                                    [prior_543, frame_543]
                                    if (prior_543 is not None and frame_543 is not None)
                                    else ([frame_543] if frame_543 is not None else [])
                                )
                                capture_valid_hands = [True, True]
                            else:
                                capture_frames = [feat]
                                capture_frames_543 = [frame_543] if frame_543 is not None else []
                                capture_valid_hands = [True]
                            capture_start_sec = frame_sec
                            last_active_sec = frame_sec
                            motion_streak = 0
                            await websocket.send_json({"state": "SIGNING", "det": det_info})
                            continue
                    else:
                        motion_streak = 0
                        if words and (frame_sec - last_commit_sec >= SENTENCE_IDLE_TIMEOUT):
                            finalized_glosses = list(words)
                            completed_sentence = build_sentence(finalized_glosses, mode=active_mode)
                            words.clear()
                            prev_top1_word = None
                            await websocket.send_json({
                                "state": "IDLE",
                                "sentence": completed_sentence,
                                "glosses": finalized_glosses,
                                "final": True,
                                "det": det_info,
                            })
                            continue

                    await websocket.send_json({"state": "IDLE", "det": det_info})
                else:
                    # Keep timeline intact when a hand drops mid-sign
                    if any_hand:
                        capture_frames.append(feat)
                        if frame_543 is not None:
                            capture_frames_543.append(frame_543)
                        capture_valid_hands.append(True)
                        if smooth_motion >= WS_STOP_MOTION_THRESH:
                            last_active_sec = frame_sec
                    else:
                        capture_frames.append(
                            last_valid_feat.copy() if last_valid_feat is not None else feat
                        )
                        if is_asl_onnx:
                            fallback_543 = (
                                last_valid_543.copy()
                                if last_valid_543 is not None
                                else frame_543
                            )
                            if fallback_543 is not None:
                                capture_frames_543.append(fallback_543)
                        capture_valid_hands.append(False)

                    elapsed_sec = max(frame_sec - capture_start_sec, 1e-3)
                    paused_done = (frame_sec - last_active_sec) >= WS_END_PAUSE_SEC
                    time_exceeded = elapsed_sec >= WS_MAX_CAPTURE_SEC
                    count_exceeded = len(capture_frames) >= WS_MAX_CAPTURE_FRAMES

                    if paused_done or time_exceeded or count_exceeded:
                        capturing = False
                        total_frames = len(capture_frames)
                        valid_count = sum(1 for v in capture_valid_hands if v)
                        hand_ratio = valid_count / max(1, total_frames)
                        eff_fps = total_frames / elapsed_sec
                        min_cap = ASL_MIN_CAPTURE_FRAMES if is_asl_onnx else WS_MIN_CAPTURE_FRAMES
                        min_trim = ASL_MIN_TRIMMED_FRAMES if is_asl_onnx else MIN_TRIMMED_FRAMES

                        if total_frames >= min_cap and valid_count > 0:
                            filled = fill_missing_hand_frames(
                                np.stack(capture_frames, axis=0),
                                capture_valid_hands,
                            )
                            trim_y_max = ASL_ACTIVE_HAND_Y_MAX if is_asl_onnx else ACTIVE_HAND_Y_MAX
                            trim_start, trim_end = _active_trim_bounds(
                                filled,
                                min_frames=min_trim,
                                hand_y_max=trim_y_max,
                            )
                            trimmed = filled[trim_start:trim_end]
                            trimmed_543 = None
                            if is_asl_onnx and capture_frames_543:
                                filled_543 = fill_missing_543_frames(
                                    np.stack(capture_frames_543, axis=0),
                                    capture_valid_hands,
                                )
                                valid_idx = np.where(np.asarray(capture_valid_hands, dtype=bool))[0]
                                first_v, last_v = int(valid_idx[0]), int(valid_idx[-1]) + 1
                                s543 = max(trim_start, first_v)
                                e543 = min(trim_end, last_v)
                                trimmed_543 = (
                                    filled_543[s543:e543]
                                    if (e543 - s543) >= min_trim
                                    else filled_543[first_v:last_v]
                                )
                                trim_len = len(trimmed_543)
                            else:
                                trim_len = len(trimmed)

                            capture_frames.clear()
                            capture_frames_543.clear()
                            capture_valid_hands.clear()

                            if trim_len < min_trim:
                                _log_line(
                                    f"[WS DISCARD] frames={total_frames} fps={eff_fps:.1f} "
                                    f"trim_len={trim_len}<{min_trim} hand_ratio={hand_ratio:.2f}"
                                )
                                await websocket.send_json({"state": "IDLE", "det": det_info})
                                continue

                            await websocket.send_json({"state": "PROCESSING", "det": det_info})
                            model_input = trimmed_543 if (is_asl_onnx and trimmed_543 is not None) else trimmed
                            demo_active = bool(
                                is_asl_onnx
                                and DEMO_MODE_ENABLED
                                and isinstance(rec, AslOnnxRecognizer)
                                and rec.demo_vocab
                            )

                            raw_top5: list[Prediction] = []
                            vocab_mass = 1.0
                            if demo_active:
                                restricted_res = rec.predict_restricted(model_input, top_k=3, raw_top_k=5)
                                raw_top5 = list(restricted_res["raw_top"])  # type: ignore[arg-type]
                                preds = list(restricted_res["restricted_top"])  # type: ignore[arg-type]
                                vocab_mass = float(restricted_res["vocab_mass"])  # type: ignore[arg-type]
                                committed, reason, next_prev = evaluate_demo_commit_rule(
                                    preds,
                                    vocab_mass,
                                    prev_top1_word,
                                )
                            else:
                                preds = rec.predict(model_input, top_k=3)
                                if DEBUG_OVERLAY and isinstance(rec, AslOnnxRecognizer):
                                    raw_top5 = rec.predict(model_input, top_k=5)
                                committed, reason, next_prev = evaluate_commit_rule(
                                    preds,
                                    prev_top1_word,
                                    per_word_thresholds=rec.per_word_thresholds,
                                    extended_words=rec.extended_words,
                                    mode=active_mode,
                                )

                            prev_top1_word = next_prev
                            rejected = reason == "low_vocab_mass"

                            _maybe_save_landmark_segment(trimmed, trimmed_543, preds, committed, active_mode)

                            top3_str = ", ".join(
                                f"{p.word}({p.confidence * 100:.1f}%)" for p in preds[:3]
                            )
                            end_cause = "pause" if paused_done else ("timeout" if time_exceeded else "max_frames")
                            _log_line(
                                f"[WS PRED] end={end_cause} frames={total_frames} fps={eff_fps:.1f} "
                                f"trim_len={trim_len} hands={valid_count} hand_ratio={hand_ratio:.2f} "
                                f"vocab_mass={vocab_mass:.3f} top3=[{top3_str}] committed={committed} reason={reason}"
                            )

                            if preds:
                                segment_id += 1
                                top1 = preds[0]
                                top3_payload = (
                                    []
                                    if rejected
                                    else [
                                        {"label": p.word, "confidence": round(float(p.confidence), 4)}
                                        for p in preds[:3]
                                    ]
                                )
                                payload: dict[str, object] = {
                                    "state": "IDLE",
                                    "segmentId": segment_id,
                                    "word": "not recognised" if rejected else top1.word,
                                    "confidence": 0.0 if rejected else round(float(top1.confidence), 4),
                                    "top3": top3_payload,
                                    "committed": committed,
                                    "rejected": rejected,
                                    "glosses": list(words),
                                    "det": det_info,
                                }
                                if DEBUG_OVERLAY:
                                    payload["debug"] = {
                                        "frames": total_frames,
                                        "trim_len": trim_len,
                                        "hands_detected": valid_count,
                                        "hand_ratio": round(float(hand_ratio), 3),
                                        "raw_top5": (
                                            []
                                            if demo_active
                                            else [
                                                {"label": p.word, "confidence": round(float(p.confidence), 4)}
                                                for p in raw_top5
                                            ]
                                        ),
                                        "vocab_mass": round(float(vocab_mass), 4),
                                        "restricted_top3": [
                                            {"label": p.word, "confidence": round(float(p.confidence), 4)}
                                            for p in preds[:3]
                                        ],
                                        "reason": reason,
                                    }
                                if committed:
                                    words.append(top1.word)
                                    last_commit_sec = frame_sec
                                    payload["glosses"] = list(words)
                                if words:
                                    live_sentence = build_sentence(words, mode=active_mode)
                                    if live_sentence:
                                        payload["sentence"] = live_sentence
                                await websocket.send_json(payload)
                                continue
                        else:
                            _log_line(
                                f"[WS DISCARD] frames={total_frames} fps={eff_fps:.1f} "
                                f"valid_hands={valid_count} (<{min_cap})"
                            )
                        capture_frames.clear()
                        capture_frames_543.clear()
                        capture_valid_hands.clear()
                        await websocket.send_json({"state": "IDLE", "det": det_info})
                    else:
                        await websocket.send_json({"state": "SIGNING", "det": det_info})
        except WebSocketDisconnect:
            pass
