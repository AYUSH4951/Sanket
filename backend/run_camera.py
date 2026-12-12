"""Hands-free live webcam Indian Sign Language to English sentence converter."""

from __future__ import annotations

import argparse
import pathlib
import sys
import time

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions
from mediapipe.tasks.python.vision import (
    HolisticLandmarker,
    HolisticLandmarkerOptions,
    RunningMode,
)

from landmarks import POSE_INDICES, normalize_frame, trim_active_frames
from recognizer import DEFAULT_MODEL_PATH, Prediction, SignRecognizer
from sentence_builder import build_sentence

MODEL_PATH = pathlib.Path(__file__).resolve().parent / "models" / "holistic_landmarker.task"

MIN_DISPLAY_CONF = 0.45
MIN_COMMIT_CONF = 0.60

# Hands-free gesture segmentation thresholds
START_MOTION_THRESH = 0.045
STOP_MOTION_THRESH = 0.025
END_PAUSE_SEC = 0.45
SENTENCE_IDLE_TIMEOUT = 2.4
MIN_CAPTURE_FRAMES = 10
MAX_CAPTURE_FRAMES = 55

HAND_CONNECTIONS = (
    (0, 1), (1, 2), (2, 3), (3, 4),
    (0, 5), (5, 6), (6, 7), (7, 8),
    (5, 9), (9, 10), (10, 11), (11, 12),
    (9, 13), (13, 14), (14, 15), (15, 16),
    (13, 17), (0, 17), (17, 18), (18, 19), (19, 20),
)

POSE_CONNECTIONS = (
    (11, 12), (11, 13), (13, 15),
    (12, 14), (14, 16), (11, 23),
    (12, 24), (23, 24),
)


def _landmarks_to_array(lm_list: list | None, expected_len: int) -> np.ndarray:
    arr = np.full((expected_len, 3), np.nan, dtype=np.float32)
    if not lm_list:
        return arr
    for i, lm in enumerate(lm_list[:expected_len]):
        arr[i, 0] = lm.x
        arr[i, 1] = lm.y
        arr[i, 2] = lm.z
    return arr


def _frame_motion(prev_feat: np.ndarray | None, cur_feat: np.ndarray) -> float:
    """Measure 2D wrist + finger movement between two consecutive frames (flicker-safe)."""
    if prev_feat is None:
        return 0.0
    motion = 0.0
    # Left hand present in both frames
    if prev_feat[171] > 0.5 and cur_feat[171] > 0.5:
        lw_move = float(np.linalg.norm(cur_feat[39:41] - prev_feat[39:41]))
        lh_move = float(np.mean(np.abs(cur_feat[45:108] - prev_feat[45:108])))
        motion += lw_move + lh_move * 0.6
    # Right hand present in both frames
    if prev_feat[172] > 0.5 and cur_feat[172] > 0.5:
        rw_move = float(np.linalg.norm(cur_feat[42:44] - prev_feat[42:44]))
        rh_move = float(np.mean(np.abs(cur_feat[108:171] - prev_feat[108:171])))
        motion += rw_move + rh_move * 0.6
    return motion


def _draw_skeleton(
    canvas: np.ndarray,
    pose: np.ndarray,
    left_hand: np.ndarray,
    right_hand: np.ndarray,
    mirror: bool = True,
) -> None:
    """Draw pose and hand landmarks onto canvas (mirroring x to match selfie view)."""
    h, w = canvas.shape[:2]

    def to_px(pt: np.ndarray) -> tuple[int, int] | None:
        if not (np.isfinite(pt[0]) and np.isfinite(pt[1])):
            return None
        x_norm = (1.0 - float(pt[0])) if mirror else float(pt[0])
        return int(x_norm * w), int(float(pt[1]) * h)

    for a, b in POSE_CONNECTIONS:
        pa, pb = to_px(pose[a]), to_px(pose[b])
        if pa and pb:
            cv2.line(canvas, pa, pb, (200, 200, 200), 2)
    for idx in POSE_INDICES:
        pt = to_px(pose[idx])
        if pt:
            cv2.circle(canvas, pt, 4, (230, 230, 230), -1)

    for hand_arr, color, tag in (
        (left_hand, (80, 230, 120), "L"),
        (right_hand, (60, 180, 255), "R"),
    ):
        for a, b in HAND_CONNECTIONS:
            pa, pb = to_px(hand_arr[a]), to_px(hand_arr[b])
            if pa and pb:
                cv2.line(canvas, pa, pb, color, 2)
        for k in range(21):
            pt = to_px(hand_arr[k])
            if pt:
                cv2.circle(canvas, pt, 3, color, -1)
        wrist_pt = to_px(hand_arr[0])
        if wrist_pt:
            cv2.putText(canvas, tag, (wrist_pt[0] + 6, wrist_pt[1] - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.55, color, 2)


def _draw_hud(
    frame: np.ndarray,
    mode_auto: bool,
    capturing: bool,
    capture_len: int,
    hands_ok: tuple[bool, bool],
    flash_text: str,
    preds: list[Prediction],
    words: list[str],
    live_sentence: str,
    completed_sentence: str,
) -> np.ndarray:
    """Render status header and live/completed sentence footer."""
    h, w = frame.shape[:2]

    overlay = frame.copy()
    cv2.rectangle(overlay, (0, 0), (w, 86), (18, 20, 28), -1)
    cv2.rectangle(overlay, (0, h - 152), (w, h), (18, 20, 28), -1)
    cv2.addWeighted(overlay, 0.78, frame, 0.22, 0, frame)

    if not mode_auto:
        state_label = f"MANUAL RECORDING ({capture_len}f)" if capturing else "MANUAL (SPACE to sign)"
        state_color = (60, 140, 255) if capturing else (180, 200, 255)
    elif capturing:
        state_label = f"SIGNING ({capture_len}f)"
        state_color = (60, 180, 255)
    else:
        state_label = "HANDS-FREE: IDLE"
        state_color = (80, 220, 130)

    lh_str = "L:OK" if hands_ok[0] else "L:--"
    rh_str = "R:OK" if hands_ok[1] else "R:--"
    cv2.putText(frame, f"{state_label} | {lh_str} {rh_str}", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.62, state_color, 2)

    if flash_text:
        cv2.putText(frame, flash_text, (w - 310, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (90, 255, 160), 2)

    non_idle_preds = [p for p in preds if p.word != "_idle_"]
    if capturing:
        msg = "Recording sign... pause briefly when done" if mode_auto else "Recording... press SPACE when done"
        cv2.putText(frame, msg, (14, 62), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (120, 210, 255), 2)
    elif non_idle_preds and preds and preds[0].word != "_idle_" and preds[0].confidence >= MIN_DISPLAY_CONF:
        top = preds[0]
        visible_alts = [p for p in non_idle_preds[1:3] if p.confidence >= 0.15]
        alt = " | ".join(f"{p.word} ({p.confidence*100:.0f}%)" for p in visible_alts)
        cv2.putText(
            frame,
            f"Last Sign: {top.word.upper()} ({top.confidence*100:.0f}%)",
            (14, 62),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.74,
            (255, 255, 255),
            2,
        )
        if alt:
            cv2.putText(frame, f"Next: {alt}", (370, 62), cv2.FONT_HERSHEY_SIMPLEX, 0.50, (190, 200, 215), 1)
    else:
        if mode_auto:
            weak = "Idle - raise hand(s) and show a sign..."
            if non_idle_preds and preds and preds[0].word != "_idle_":
                weak = f"Idle - show a sign... (unclear: {non_idle_preds[0].word} {non_idle_preds[0].confidence*100:.0f}%)"
        else:
            weak = "Idle - press SPACE to start signing, SPACE again to translate"
        cv2.putText(frame, weak, (14, 62), cv2.FONT_HERSHEY_SIMPLEX, 0.58, (170, 180, 195), 1)

    # Bottom panel: building words + live sentence + completed sentence
    word_line = "Words: " + (" + ".join(words[-10:]) if words else "(none yet)")
    cv2.putText(frame, word_line, (14, h - 120), cv2.FONT_HERSHEY_SIMPLEX, 0.56, (185, 220, 255), 1)

    live_text = f"Building: {live_sentence}" if live_sentence else "Building: (sign words to form a sentence...)"
    live_color = (235, 245, 255) if live_sentence else (130, 140, 155)
    cv2.putText(frame, live_text[:78], (14, h - 84), cv2.FONT_HERSHEY_SIMPLEX, 0.68, live_color, 2)

    done_text = f"Sentence: {completed_sentence}" if completed_sentence else "Sentence: (finalizes after 2.4s pause)"
    done_color = (100, 255, 210) if completed_sentence else (130, 140, 155)
    cv2.putText(frame, done_text[:78], (14, h - 46), cv2.FONT_HERSHEY_SIMPLEX, 0.78, done_color, 2)

    controls = "[M] Auto/Manual  [SPACE] Manual Sign  [F] Flip L/R  [Bksp] Undo  [C] Clear  [Q] Quit"
    cv2.putText(frame, controls, (14, h - 14), cv2.FONT_HERSHEY_SIMPLEX, 0.46, (165, 175, 190), 1)
    return frame


def _create_landmarker(running_mode: RunningMode) -> HolisticLandmarker:
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Missing Holistic model file: {MODEL_PATH}")
    options = HolisticLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(MODEL_PATH)),
        running_mode=running_mode,
        min_face_detection_confidence=0.4,
        min_pose_detection_confidence=0.5,
        min_hand_landmarks_confidence=0.5,
    )
    return HolisticLandmarker.create_from_options(options)


def run_self_check(
    model_path: pathlib.Path = DEFAULT_MODEL_PATH,
    labels_path: pathlib.Path | None = None,
) -> int:
    """Verify HolisticLandmarker, SignRecognizer, motion helper, and sentence_builder."""
    rec = SignRecognizer(model_path=model_path, labels_path=labels_path)
    with _create_landmarker(RunningMode.IMAGE) as landmarker:
        dummy_rgb = np.zeros((240, 320, 3), dtype=np.uint8)
        mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=dummy_rgb)
        res = landmarker.detect(mp_img)
        pose = _landmarks_to_array(res.pose_landmarks, 33)
        lh = _landmarks_to_array(res.left_hand_landmarks, 21)
        rh = _landmarks_to_array(res.right_hand_landmarks, 21)
        feat = normalize_frame(pose, lh, rh)

    assert _frame_motion(feat, feat) == 0.0
    seq = np.repeat(feat[None, :], 24, axis=0)
    preds = rec.predict(seq, top_k=3)
    sent = build_sentence(["today", "mother", "sick"])
    print(f"CHECK OK | classes={len(rec.classes)} | blank_pred={preds[0].word} ({preds[0].confidence*100:.1f}%) | sample_sentence='{sent}'")
    return 0


def _evaluate_segment(
    rec: SignRecognizer,
    frames: list[np.ndarray],
    words: list[str],
    now: float,
) -> tuple[list[Prediction], str, str]:
    """Predict a completed sign segment and append if confident & non-idle."""
    seq_arr = trim_active_frames(np.stack(frames, axis=0))
    preds = rec.predict(seq_arr, top_k=3)
    if not preds:
        return preds, "", ""

    top = preds[0]
    top_str = ", ".join(f"{p.word}({p.confidence*100:.0f}%)" for p in preds)
    print(f"[SEGMENT frames={len(frames)}->{len(seq_arr)}] {top_str}")

    if top.word != "_idle_" and top.confidence >= MIN_COMMIT_CONF:
        words.append(top.word)
        live_sentence = build_sentence(words)
        flash = f"+ {top.word.upper()} ({top.confidence*100:.0f}%)"
        return preds, live_sentence, flash

    return preds, build_sentence(words), ""


def run_camera(
    camera_index: int = 0,
    model_path: pathlib.Path = DEFAULT_MODEL_PATH,
    labels_path: pathlib.Path | None = None,
) -> int:
    rec = SignRecognizer(model_path=model_path, labels_path=labels_path)
    cap = cv2.VideoCapture(camera_index)
    if not cap.isOpened():
        print(f"ERROR: Could not open webcam (index {camera_index}).", file=sys.stderr)
        return 1

    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 960)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 540)

    capture_frames: list[np.ndarray] = []
    words: list[str] = []
    live_sentence = ""
    completed_sentence = ""
    preds: list[Prediction] = []

    mode_auto = True
    capturing = False
    flip_input = False
    prev_feat: np.ndarray | None = None
    motion_streak = 0
    last_active_time = 0.0
    last_commit_time = 0.0
    flash_text = ""
    flash_until = 0.0

    word_count = sum(1 for c in rec.classes if c != "_idle_")
    print(f"Loaded ISLNet ({word_count} words, val_acc={100*rec.val_acc:.1f}%). Hands-free AUTO mode active.")
    with _create_landmarker(RunningMode.VIDEO) as landmarker:
        t0 = time.perf_counter()
        while True:
            ok, bgr_frame = cap.read()
            if not ok:
                break

            if flip_input:
                bgr_frame = cv2.flip(bgr_frame, 1)

            rgb_frame = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)
            timestamp_ms = int((time.perf_counter() - t0) * 1000)
            mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)
            result = landmarker.detect_for_video(mp_img, timestamp_ms)

            pose = _landmarks_to_array(result.pose_landmarks, 33)
            lh = _landmarks_to_array(result.left_hand_landmarks, 21)
            rh = _landmarks_to_array(result.right_hand_landmarks, 21)

            has_lh = bool(result.left_hand_landmarks)
            has_rh = bool(result.right_hand_landmarks)
            any_hand = has_lh or has_rh
            now = time.perf_counter()

            feat = normalize_frame(pose, lh, rh)
            motion = _frame_motion(prev_feat, feat)
            prev_feat = feat

            if now > flash_until:
                flash_text = ""

            if not mode_auto:
                if capturing:
                    capture_frames.append(feat)
            else:
                if not capturing:
                    # Wait for 2 consecutive moving hand frames to auto-start a sign
                    if any_hand and motion >= START_MOTION_THRESH:
                        motion_streak += 1
                        if motion_streak >= 2:
                            capturing = True
                            capture_frames = [feat]
                            last_active_time = now
                            motion_streak = 0
                    else:
                        motion_streak = 0
                        # Finalize sentence automatically after a quiet pause
                        if words and (now - last_commit_time >= SENTENCE_IDLE_TIMEOUT):
                            completed_sentence = build_sentence(words)
                            print(f"[SENTENCE COMPLETE] {completed_sentence}")
                            words.clear()
                            live_sentence = ""
                            flash_text = "Sentence finalized"
                            flash_until = now + 1.5
                else:
                    if any_hand:
                        capture_frames.append(feat)
                        if motion >= STOP_MOTION_THRESH:
                            last_active_time = now

                    paused_done = (now - last_active_time) >= END_PAUSE_SEC
                    too_long = len(capture_frames) >= MAX_CAPTURE_FRAMES
                    if paused_done or too_long:
                        capturing = False
                        if len(capture_frames) >= MIN_CAPTURE_FRAMES:
                            preds, live_sentence, new_flash = _evaluate_segment(rec, capture_frames, words, now)
                            if new_flash:
                                last_commit_time = now
                                flash_text = new_flash
                                flash_until = now + 1.5
                        capture_frames.clear()

            display = bgr_frame.copy() if flip_input else cv2.flip(bgr_frame, 1)
            _draw_skeleton(display, pose, lh, rh, mirror=(not flip_input))
            _draw_hud(
                display,
                mode_auto,
                capturing,
                len(capture_frames),
                (has_lh, has_rh),
                flash_text,
                preds,
                words,
                live_sentence,
                completed_sentence,
            )
            cv2.imshow("ISL Real-Time Sign to Sentence Converter", display)

            key = cv2.waitKey(1) & 0xFF
            if key in (ord("q"), ord("Q"), 27):
                break
            elif key in (ord("m"), ord("M")):
                mode_auto = not mode_auto
                capturing = False
                capture_frames.clear()
                motion_streak = 0
            elif key == ord(" ") and not mode_auto:
                if not capturing:
                    capturing = True
                    capture_frames.clear()
                else:
                    capturing = False
                    if len(capture_frames) >= 8:
                        preds, live_sentence, new_flash = _evaluate_segment(rec, capture_frames, words, now)
                        if new_flash:
                            last_commit_time = now
                            flash_text = new_flash
                            flash_until = now + 1.5
                    capture_frames.clear()
            elif key in (ord("f"), ord("F")):
                flip_input = not flip_input
                capturing = False
                capture_frames.clear()
                preds = []
                print(f"Input flip toggled: flip_input={flip_input}")
            elif key in (8, 127):  # Backspace
                if words:
                    words.pop()
                    live_sentence = build_sentence(words)
            elif key in (ord("c"), ord("C")):
                words.clear()
                live_sentence = ""
                completed_sentence = ""
                preds = []
                flash_text = ""

    cap.release()
    cv2.destroyAllWindows()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Live ISL camera sign-to-sentence converter.")
    parser.add_argument("--camera", type=int, default=0, help="Webcam device index (default: 0)")
    parser.add_argument(
        "--model",
        type=pathlib.Path,
        default=DEFAULT_MODEL_PATH,
        help="Path to trained ISLNet checkpoint (default: models/isl_model.pt)",
    )
    parser.add_argument(
        "--labels",
        type=pathlib.Path,
        default=None,
        help="Optional labels JSON with a 'classes' list (default: classes stored in checkpoint)",
    )
    parser.add_argument("--check", action="store_true", help="Run headless initialization check and exit")
    args = parser.parse_args()

    if args.check:
        return run_self_check(args.model, args.labels)
    return run_camera(args.camera, args.model, args.labels)


if __name__ == "__main__":
    raise SystemExit(main())
