"""Shared MediaPipe landmark extraction and normalization helpers."""

from __future__ import annotations

import numpy as np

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
    else:
        lw = np.zeros(3, dtype=np.float32)

    if _is_valid_point(right_hand[0]):
        rw = np.nan_to_num((right_hand[0] - center) / body_scale, nan=0.0).astype(np.float32)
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


def trim_active_frames(seq: np.ndarray) -> np.ndarray:
    """Keep the active signing window where at least one hand is raised above waist."""
    if len(seq) < 12:
        return seq
    lw_raised = (seq[:, 171] > 0.5) & (seq[:, 40] < 0.70)
    rw_raised = (seq[:, 172] > 0.5) & (seq[:, 43] < 0.70)
    idx = np.where(lw_raised | rw_raised)[0]
    if len(idx) >= 8:
        start = int(idx[0])
        end = int(idx[-1]) + 1
        if end - start >= 8:
            return seq[start:end]
    return seq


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
