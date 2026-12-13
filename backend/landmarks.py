"""Shared MediaPipe landmark extraction and normalization helpers."""

from __future__ import annotations

import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions
from mediapipe.tasks.python.vision import (
    HolisticLandmarker,
    HolisticLandmarkerOptions,
    RunningMode,
)

from sign_config import (
    ACTIVE_HAND_Y_MAX,
    HOLISTIC_MODEL_PATH,
    MIN_TRIMMED_FRAMES,
    MP_MIN_FACE_DET_CONF,
    MP_MIN_HAND_LANDMARKS_CONF,
    MP_MIN_POSE_DET_CONF,
    MP_MIN_POSE_PRESENCE_CONF,
)

# Upper-body MediaPipe Pose landmark indices:
# nose (0), shoulders (11,12), elbows (13,14), wrists (15,16),
# pinky/index knuckles (17..20), hips (23,24).
POSE_INDICES: tuple[int, ...] = (0, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 23, 24)

NUM_POSE_POINTS = len(POSE_INDICES)
NUM_HAND_POINTS = 21
SEQUENCE_LEN = 24
# 39 (pose) + 6 (left/right wrist offsets) + 63 (left hand) + 63 (right hand) + 2 (hand flags)
FEATURE_DIM = NUM_POSE_POINTS * 3 + 6 + NUM_HAND_POINTS * 3 * 2 + 2


def _is_valid_point(pt: np.ndarray) -> bool:
    """Return True when x and y are finite numbers."""
    return bool(np.isfinite(pt[0]) and np.isfinite(pt[1]))


def _body_anchor_and_scale(pose: np.ndarray) -> tuple[np.ndarray, float]:
    """Compute shoulder midpoint and shoulder-width scale from (33, 3) pose."""
    ls = pose[11]
    rs = pose[12]
    if _is_valid_point(ls) and _is_valid_point(rs):
        center = (ls + rs) * 0.5
        if not np.isfinite(center[2]):
            center = np.array([center[0], center[1], 0.0], dtype=np.float32)
        dist = float(np.linalg.norm(ls[:2] - rs[:2]))
        return center.astype(np.float32), max(dist, 0.08)

    lh = pose[23]
    rh = pose[24]
    if _is_valid_point(lh) and _is_valid_point(rh):
        center = (lh + rh) * 0.5
        if not np.isfinite(center[2]):
            center = np.array([center[0], center[1], 0.0], dtype=np.float32)
        dist = float(np.linalg.norm(lh[:2] - rh[:2]))
        return center.astype(np.float32), max(dist, 0.08)

    return np.array([0.5, 0.5, 0.0], dtype=np.float32), 0.25


def _normalize_hand(hand: np.ndarray) -> tuple[np.ndarray, float]:
    """Normalize (21, 3) hand relative to wrist (0) and palm scale (0->9)."""
    if not _is_valid_point(hand[0]):
        return np.zeros((NUM_HAND_POINTS, 3), dtype=np.float32), 0.0

    wrist = np.nan_to_num(hand[0], nan=0.0).astype(np.float32)
    centered = np.nan_to_num(hand - wrist, nan=0.0).astype(np.float32)

    if _is_valid_point(hand[9]):
        palm_scale = float(np.linalg.norm(centered[9, :2]))
    else:
        palm_scale = float(np.max(np.linalg.norm(centered[:, :2], axis=1)))
    palm_scale = max(palm_scale, 0.025)

    return (centered / palm_scale).astype(np.float32), 1.0


def normalize_frame(
    pose: np.ndarray,
    left_hand: np.ndarray,
    right_hand: np.ndarray,
) -> np.ndarray:
    """Convert one frame of (33,3) pose and (21,3) hands into a 173-D feature vector."""
    center, body_scale = _body_anchor_and_scale(pose)

    pose_sub = pose[list(POSE_INDICES)]
    pose_norm = np.nan_to_num((pose_sub - center) / body_scale, nan=0.0).astype(np.float32)

    if _is_valid_point(left_hand[0]):
        lw = np.nan_to_num((left_hand[0] - center) / body_scale, nan=0.0).astype(np.float32)
    elif _is_valid_point(pose[15]):
        lw = np.nan_to_num((pose[15] - center) / body_scale, nan=0.0).astype(np.float32)
    else:
        lw = np.zeros(3, dtype=np.float32)

    if _is_valid_point(right_hand[0]):
        rw = np.nan_to_num((right_hand[0] - center) / body_scale, nan=0.0).astype(np.float32)
    elif _is_valid_point(pose[16]):
        rw = np.nan_to_num((pose[16] - center) / body_scale, nan=0.0).astype(np.float32)
    else:
        rw = np.zeros(3, dtype=np.float32)

    lh_norm, lh_flag = _normalize_hand(left_hand)
    rh_norm, rh_flag = _normalize_hand(right_hand)

    return np.concatenate([
        pose_norm.ravel(),
        lw,
        rw,
        lh_norm.ravel(),
        rh_norm.ravel(),
        np.array([lh_flag, rh_flag], dtype=np.float32),
    ])


def fill_missing_hand_frames(
    seq: np.ndarray,
    valid_mask: list[bool] | np.ndarray,
) -> np.ndarray:
    """Linearly interpolate missing-hand frames between valid captures so timing stays intact."""
    n = len(seq)
    if n == 0:
        return seq
    mask = np.asarray(valid_mask, dtype=bool)
    valid_idx = np.where(mask)[0]
    if len(valid_idx) == 0 or len(valid_idx) == n:
        return seq.astype(np.float32)

    out = seq.astype(np.float32).copy()
    first_v, last_v = int(valid_idx[0]), int(valid_idx[-1])
    for i in range(0, first_v):
        out[i] = out[first_v]
    for i in range(last_v + 1, n):
        out[i] = out[last_v]

    for a, b in zip(valid_idx[:-1], valid_idx[1:]):
        gap = int(b - a)
        if gap <= 1:
            continue
        for step in range(1, gap):
            alpha = step / float(gap)
            interp = (1.0 - alpha) * out[a] + alpha * out[b]
            interp[171] = 1.0 if (out[a, 171] > 0.5 or out[b, 171] > 0.5) else 0.0
            interp[172] = 1.0 if (out[a, 172] > 0.5 or out[b, 172] > 0.5) else 0.0
            out[a + step] = interp
    return out


def mirror_sequence_173(seq: np.ndarray) -> np.ndarray:
    """Horizontally mirror a (T, 173) normalized sequence (negate X, swap L/R body & hands)."""
    out = seq.astype(np.float32).copy()
    pose = out[:, :39].reshape(-1, 13, 3)
    pose[:, :, 0] *= -1.0
    for l_sub, r_sub in ((1, 2), (3, 4), (5, 6), (7, 8), (9, 10), (11, 12)):
        tmp = pose[:, l_sub, :].copy()
        pose[:, l_sub, :] = pose[:, r_sub, :]
        pose[:, r_sub, :] = tmp
    out[:, :39] = pose.reshape(-1, 39)

    lw = out[:, 39:42].copy()
    rw = out[:, 42:45].copy()
    lw[:, 0] *= -1.0
    rw[:, 0] *= -1.0
    out[:, 39:42] = rw
    out[:, 42:45] = lw

    lh = out[:, 45:108].reshape(-1, 21, 3).copy()
    rh = out[:, 108:171].reshape(-1, 21, 3).copy()
    lh[:, :, 0] *= -1.0
    rh[:, :, 0] *= -1.0
    out[:, 45:108] = rh.reshape(-1, 63)
    out[:, 108:171] = lh.reshape(-1, 63)

    l_flag = out[:, 171].copy()
    r_flag = out[:, 172].copy()
    out[:, 171] = r_flag
    out[:, 172] = l_flag
    return out


def trim_active_frames(
    seq: np.ndarray,
    min_frames: int = MIN_TRIMMED_FRAMES,
) -> np.ndarray:
    """Keep the active signing window where at least one hand is raised above waist."""
    if len(seq) < min_frames:
        return seq
    lw_raised = (seq[:, 171] > 0.5) & (seq[:, 40] < ACTIVE_HAND_Y_MAX)
    rw_raised = (seq[:, 172] > 0.5) & (seq[:, 43] < ACTIVE_HAND_Y_MAX)
    idx = np.where(lw_raised | rw_raised)[0]
    if len(idx) == 0:
        return seq[:0]
    start = int(idx[0])
    end = int(idx[-1]) + 1
    return seq[start:end]


def resample_sequence(seq: np.ndarray, target_len: int = SEQUENCE_LEN) -> np.ndarray:
    """Resample a (T, D) sequence cleanly to (target_len, D) via linear interpolation."""
    num_frames, dim = seq.shape
    if num_frames == target_len:
        return seq.astype(np.float32)
    if num_frames == 1:
        return np.repeat(seq, target_len, axis=0).astype(np.float32)

    src_x = np.linspace(0.0, 1.0, num_frames, dtype=np.float32)
    dst_x = np.linspace(0.0, 1.0, target_len, dtype=np.float32)
    out = np.empty((target_len, dim), dtype=np.float32)
    for col in range(dim):
        out[:, col] = np.interp(dst_x, src_x, seq[:, col])
    return out


def _landmarks_to_array(lm_list: list | None, expected_len: int) -> np.ndarray:
    """Convert a MediaPipe landmark list into an (expected_len, 3) NaN-padded array."""
    arr = np.full((expected_len, 3), np.nan, dtype=np.float32)
    if not lm_list:
        return arr
    for i, lm in enumerate(lm_list[:expected_len]):
        arr[i, 0] = lm.x
        arr[i, 1] = lm.y
        arr[i, 2] = lm.z
    return arr


def _frame_motion(prev_feat: np.ndarray | None, cur_feat: np.ndarray) -> float:
    """Measure 2D (XY-only, no noisy Z) wrist + finger motion averaged across active hands."""
    if prev_feat is None:
        return 0.0
    motion = 0.0
    active_hands = 0
    if prev_feat[171] > 0.5 and cur_feat[171] > 0.5:
        lw_move = float(np.linalg.norm(cur_feat[39:41] - prev_feat[39:41]))
        lh_xy_cur = cur_feat[45:108].reshape(21, 3)[:, :2]
        lh_xy_prev = prev_feat[45:108].reshape(21, 3)[:, :2]
        lh_move = float(np.mean(np.abs(lh_xy_cur - lh_xy_prev)))
        motion += lw_move + lh_move * 0.4
        active_hands += 1
    if prev_feat[172] > 0.5 and cur_feat[172] > 0.5:
        rw_move = float(np.linalg.norm(cur_feat[42:44] - prev_feat[42:44]))
        rh_xy_cur = cur_feat[108:171].reshape(21, 3)[:, :2]
        rh_xy_prev = prev_feat[108:171].reshape(21, 3)[:, :2]
        rh_move = float(np.mean(np.abs(rh_xy_cur - rh_xy_prev)))
        motion += rw_move + rh_move * 0.4
        active_hands += 1
    return motion / active_hands if active_hands > 0 else 0.0


def _create_landmarker(running_mode: RunningMode) -> HolisticLandmarker:
    """Create a configured MediaPipe HolisticLandmarker instance."""
    if not HOLISTIC_MODEL_PATH.exists():
        raise FileNotFoundError(f"Missing Holistic model file: {HOLISTIC_MODEL_PATH}")
    options = HolisticLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(HOLISTIC_MODEL_PATH)),
        running_mode=running_mode,
        min_face_detection_confidence=MP_MIN_FACE_DET_CONF,
        min_pose_detection_confidence=MP_MIN_POSE_DET_CONF,
        min_pose_presence_confidence=MP_MIN_POSE_PRESENCE_CONF,
        min_hand_landmarks_confidence=MP_MIN_HAND_LANDMARKS_CONF,
    )
    return HolisticLandmarker.create_from_options(options)
