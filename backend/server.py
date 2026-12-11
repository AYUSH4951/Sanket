
"""FastAPI WebSocket server for real-time ISL sign recognition from JPEG frames."""

from __future__ import annotations

import base64
import json
import pathlib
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

from landmarks import normalize_frame
from recognizer import SignRecognizer
from run_camera import (
    END_PAUSE_SEC,
    MAX_CAPTURE_FRAMES,
    MIN_COMMIT_CONF,
    SENTENCE_IDLE_TIMEOUT,
    START_MOTION_THRESH,
    STOP_MOTION_THRESH,
    _create_landmarker,
    _frame_motion,
    _landmarks_to_array,
)
from sentence_builder import build_sentence

# Browser JPEG streaming runs around 8-12 FPS; allow slightly wider pause window
WS_END_PAUSE_SEC = max(END_PAUSE_SEC, 0.70)
WS_MIN_CAPTURE_FRAMES = 5
WS_MIN_COMMIT_CONF = min(MIN_COMMIT_CONF, 0.50)

app = FastAPI(title="Sanket Sign Recognition Server", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_recognizer: SignRecognizer | None = None


def get_recognizer() -> SignRecognizer:
    """Lazily load and cache the trained ISLNet recognizer."""
    global _recognizer
    if _recognizer is None:
        _recognizer = SignRecognizer()
    return _recognizer


@app.get("/health")
def health() -> dict[str, object]:
    """Readiness check reporting loaded model class count."""
    rec = get_recognizer()
    return {"status": "ok", "classes": len(rec.classes)}


def _decode_jpeg(payload: bytes) -> np.ndarray | None:
    arr = np.frombuffer(payload, dtype=np.uint8)
    if arr.size == 0:
        return None
    return cv2.imdecode(arr, cv2.IMREAD_COLOR)


@app.websocket("/ws/sign")
async def ws_sign(websocket: WebSocket) -> None:
    """Accept JPEG frames and emit {state, word?, confidence?, sentence?} JSON."""
    await websocket.accept()
    rec = get_recognizer()

    capture_frames: list[np.ndarray] = []
    words: list[str] = []
    capturing = False
    prev_feat: np.ndarray | None = None
    motion_streak = 0
    last_active_time = 0.0
    last_commit_time = 0.0
    last_ts_ms = -1

    with _create_landmarker(RunningMode.VIDEO) as landmarker:
        t0 = time.perf_counter()
        try:
            while True:
                msg = await websocket.receive()
                if msg.get("type") == "websocket.disconnect":
                    break

                frame_bytes = msg.get("bytes")
                if frame_bytes is None and msg.get("text"):
                    try:
                        data = json.loads(msg["text"])
                    except json.JSONDecodeError:
                        continue
                    if data.get("type") == "reset":
                        capture_frames.clear()
                        words.clear()
                        capturing = False
                        prev_feat = None
                        motion_streak = 0
                        last_commit_time = 0.0
                        await websocket.send_json({"state": "IDLE"})
                        continue
                    b64 = data.get("frame")
                    if isinstance(b64, str):
                        if "," in b64:
                            b64 = b64.split(",", 1)[1]
                        frame_bytes = base64.b64decode(b64)

                if not frame_bytes:
                    continue

                bgr_frame = _decode_jpeg(frame_bytes)
                if bgr_frame is None:
                    continue

                rgb_frame = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)
                timestamp_ms = max(last_ts_ms + 1, int((time.perf_counter() - t0) * 1000))
                last_ts_ms = timestamp_ms

                mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)
                result = landmarker.detect_for_video(mp_img, timestamp_ms)

                pose = _landmarks_to_array(result.pose_landmarks, 33)
                lh = _landmarks_to_array(result.left_hand_landmarks, 21)
                rh = _landmarks_to_array(result.right_hand_landmarks, 21)

                any_hand = bool(result.left_hand_landmarks or result.right_hand_landmarks)
                now = time.perf_counter()

                feat = normalize_frame(pose, lh, rh)
                motion = _frame_motion(prev_feat, feat)
                prev_feat = feat

                if not capturing:
                    if any_hand and motion >= START_MOTION_THRESH:
                        motion_streak += 1
                        if motion_streak >= 2:
                            capturing = True
                            capture_frames = [feat]
                            last_active_time = now
                            motion_streak = 0
                            await websocket.send_json({"state": "SIGNING"})
                            continue
                    else:
                        motion_streak = 0
                        if words and (now - last_commit_time >= SENTENCE_IDLE_TIMEOUT):
                            completed_sentence = build_sentence(words)
                            words.clear()
                            await websocket.send_json({
                                "state": "IDLE",
                                "sentence": completed_sentence,
                                "final": True,
                            })
                            continue

                    await websocket.send_json({"state": "IDLE"})
                else:
                    if any_hand:
                        capture_frames.append(feat)
                        if motion >= STOP_MOTION_THRESH:
                            last_active_time = now

                    paused_done = (now - last_active_time) >= WS_END_PAUSE_SEC
                    too_long = len(capture_frames) >= MAX_CAPTURE_FRAMES
                    if paused_done or too_long:
                        capturing = False
                        if len(capture_frames) >= WS_MIN_CAPTURE_FRAMES:
                            await websocket.send_json({"state": "PROCESSING"})
                            seq_arr = np.stack(capture_frames, axis=0)
                            preds = rec.predict(seq_arr, top_k=3)
                            capture_frames.clear()
                            if preds:
                                top_str = ", ".join(
                                    f"{p.word}({p.confidence * 100:.0f}%)" for p in preds
                                )
                                print(f"[WS SEGMENT frames={len(seq_arr)}] {top_str}", flush=True)
                                top = preds[0]
                                if top.word != "_idle_" and top.confidence >= WS_MIN_COMMIT_CONF:
                                    words.append(top.word)
                                    last_commit_time = now
                                    live_sentence = build_sentence(words)
                                    payload: dict[str, object] = {
                                        "state": "IDLE",
                                        "word": top.word,
                                        "confidence": round(float(top.confidence), 4),
                                    }
                                    if live_sentence:
                                        payload["sentence"] = live_sentence
                                    await websocket.send_json(payload)
                                    continue
                                if top.word != "_idle_" and top.confidence >= 0.30:
                                    await websocket.send_json({
                                        "state": "IDLE",
                                        "word": f"Unclear ({top.word} {top.confidence * 100:.0f}%) - sign slower",
                                        "confidence": 0,
                                    })
                                    continue
                        else:
                            print(
                                f"[WS SKIPPED frames={len(capture_frames)} < {WS_MIN_CAPTURE_FRAMES}]",
                                flush=True,
                            )
                        capture_frames.clear()
                        await websocket.send_json({"state": "IDLE"})
                    else:
                        await websocket.send_json({"state": "SIGNING"})
        except WebSocketDisconnect:
            pass
