"""End-to-end synthetic verification for the ASL ONNX backend."""

from __future__ import annotations

import pathlib
import sys

import numpy as np

_BACKEND_DIR = pathlib.Path(__file__).resolve().parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from asl_onnx_recognizer import (  # noqa: E402
    N_TOTAL_543,
    AslOnnxRecognizer,
    Prediction,
    assemble_543_frame,
    fill_missing_543_frames,
    load_demo_vocab,
)
from landmarks import FEATURE_DIM, normalize_frame  # noqa: E402
from sentence_builder import build_sentence  # noqa: E402
from server import (  # noqa: E402
    _active_trim_bounds,
    api_demo_vocab,
    api_words,
    evaluate_commit_rule,
    evaluate_demo_commit_rule,
    get_recognizer,
    health,
)
import sign_config  # noqa: E402


def main() -> int:
    print("1) Verifying default MODE='asl_onnx' loads AslOnnxRecognizer...")
    assert sign_config.MODE == "asl_onnx", f"Expected MODE='asl_onnx', got {sign_config.MODE}"
    rec_asl = get_recognizer("asl_onnx")
    assert isinstance(rec_asl, AslOnnxRecognizer)
    assert len(rec_asl.classes) == 250
    assert "zebra" in rec_asl.extended_words and "hello" in rec_asl.core_words

    print("3) Testing synthetic [T, 543, 3] capture -> missing-hand fill -> active trim -> ONNX...")
    T = 24
    seq_173 = []
    seq_543 = []
    valid_mask = []
    rng = np.random.default_rng(7)
    for t in range(T):
        pose = np.full((33, 3), np.nan, dtype=np.float32)
        pose[0] = [0.50, 0.25, -0.10]
        pose[11] = [0.62, 0.48, 0.0]
        pose[12] = [0.38, 0.48, 0.0]
        pose[23] = [0.58, 0.85, 0.0]
        pose[24] = [0.42, 0.85, 0.0]
        face = rng.normal(0.5, 0.02, size=(468, 3)).astype(np.float32)
        lh = np.full((21, 3), np.nan, dtype=np.float32)
        rh = np.full((21, 3), np.nan, dtype=np.float32)
        if t < 4 or t >= 20:
            # Resting below shoulder/waist line
            pose[16] = [0.35, 0.90, 0.0]
            rh[:] = [0.35, 0.90, 0.0]
            pose[16, 1] = 0.90
        elif t in (10, 11):
            # Missing hand gap mid-sign
            pass
        else:
            pose[16] = [0.36 + 0.04 * np.sin(t * 0.4), 0.28, -0.04]
            rh[:] = pose[16] + rng.normal(0.0, 0.01, size=(21, 3)).astype(np.float32)

        is_valid = np.isfinite(rh[0, 0]) or np.isfinite(lh[0, 0])
        valid_mask.append(bool(is_valid))
        seq_173.append(normalize_frame(pose, lh, rh))
        seq_543.append(assemble_543_frame(face, lh, pose, rh))

    # Drop invalid frames like live capture loop does
    arr_173 = np.stack(seq_173, axis=0)
    arr_543 = np.stack(seq_543, axis=0)
    assert arr_173.shape == (T, FEATURE_DIM) and arr_543.shape == (T, N_TOTAL_543, 3)

    filled_543 = fill_missing_543_frames(arr_543, valid_mask)
    assert np.all(np.isfinite(filled_543[10, 522, :2])), "Gap interpolation failed to restore right hand"
    start, end = _active_trim_bounds(arr_173)
    trimmed_543 = filled_543[start:end]
    assert 8 <= len(trimmed_543) < T, f"Expected trimmed active slice, got {len(trimmed_543)}"

    preds = rec_asl.predict(trimmed_543, top_k=3)
    assert len(preds) == 3 and abs(sum(p.confidence for p in preds) - 1.0) <= 1.0
    print("   ONNX top-3 synthetic:", [(p.word, round(p.confidence, 4)) for p in preds])

    print("4) Testing ASL daily-use vs novelty gating & margin rules...")
    ok1, r1, _ = evaluate_commit_rule(
        [Prediction("water", "daily", 0.3, 0.70), Prediction("milk", "daily", 0.85, 0.15)],
        None,
        extended_words=rec_asl.extended_words,
        mode="asl_onnx",
    )
    assert ok1 and r1 == "asl_conf_margin"

    # Novelty word ("zebra") must NOT auto-commit even at 0.95 confidence
    ok_nov, r_nov, _ = evaluate_commit_rule(
        [Prediction("zebra", "novelty", 0.05, 0.95), Prediction("horse", "novelty", 0.98, 0.02)],
        None,
        extended_words=rec_asl.extended_words,
        mode="asl_onnx",
    )
    assert not ok_nov and r_nov == "extended_top3_only"

    # Tight margin waits, then 2x repeat commits
    ok_h, r_h, nxt = evaluate_commit_rule(
        [Prediction("water", "daily", 0.65, 0.35), Prediction("milk", "daily", 0.70, 0.30)],
        None,
        extended_words=rec_asl.extended_words,
        mode="asl_onnx",
    )
    assert not ok_h and r_h == "hold_for_confirm" and nxt == "water"
    ok_2x, r_2x, _ = evaluate_commit_rule(
        [Prediction("water", "daily", 0.65, 0.35), Prediction("milk", "daily", 0.70, 0.30)],
        nxt,
        extended_words=rec_asl.extended_words,
        mode="asl_onnx",
    )
    assert ok_2x and r_2x == "asl_consecutive_2x"

    print("5) Checking /health, /api/words, and 12-word demo restriction...")
    h = health()
    aw = api_words()
    expected_demo = [
        "hello", "thankyou", "please", "water", "sick", "mom",
        "callonphone", "go", "home", "where", "finish", "book",
    ]
    assert h["mode"] == "asl_onnx" and h["classes"] == len(expected_demo)
    assert aw["mode"] == "asl_onnx" and aw["words"] == expected_demo and aw["extended"] == []
    assert build_sentence(["minemy", "hungry"], mode="asl_onnx") == "I am hungry."

    print("6) Verifying Focused 12-word closest-match prediction and commit rules...")
    eff_demo, active_demo, backup_demo, enable_backup = load_demo_vocab(valid_labels=set(rec_asl.classes))
    assert eff_demo == expected_demo
    assert len(active_demo) == 12 and len(backup_demo) == 0 and enable_backup is False
    demo_api = api_demo_vocab()
    assert demo_api["demo_enabled"] is True and demo_api["words"] == eff_demo

    rres = rec_asl.predict_restricted(trimmed_543, top_k=3, raw_top_k=5)
    assert len(rres["raw_top"]) == 5 and len(rres["restricted_top"]) == 3
    if rres["vocab_mass"] > 1e-6:
        restricted_all = rec_asl.predict_restricted(trimmed_543, top_k=len(eff_demo), raw_top_k=5)["restricted_top"]
        assert abs(sum(p.confidence for p in restricted_all) - 1.0) < 1e-3

    # With DEMO_MIN_VOCAB_MASS = 0.0, low raw mass still picks the closest demo word
    ok_low, r_low, _ = evaluate_demo_commit_rule(
        [Prediction("hello", "demo", 0.45, 0.55), Prediction("go", "demo", 0.85, 0.15)],
        vocab_mass=0.05,
        prev_top1_word=None,
    )
    assert ok_low and r_low == "demo_high_conf"

    # Conf >= 0.35 and margin >= 0.10 -> commit
    ok_dm, r_dm, _ = evaluate_demo_commit_rule(
        [Prediction("hello", "demo", 0.60, 0.40), Prediction("go", "demo", 0.80, 0.20)],
        vocab_mass=0.12,
        prev_top1_word=None,
    )
    assert ok_dm and r_dm == "demo_conf_margin"

    # Below threshold -> hold, then consecutive 2x -> commit
    ok_dh, r_dh, nxt_dh = evaluate_demo_commit_rule(
        [Prediction("book", "demo", 0.70, 0.30), Prediction("go", "demo", 0.76, 0.24)],
        vocab_mass=0.10,
        prev_top1_word=None,
    )
    assert not ok_dh and r_dh == "hold_for_confirm" and nxt_dh == "book"
    ok_d2x, r_d2x, _ = evaluate_demo_commit_rule(
        [Prediction("book", "demo", 0.72, 0.28), Prediction("go", "demo", 0.76, 0.24)],
        vocab_mass=0.10,
        prev_top1_word=nxt_dh,
    )
    assert ok_d2x and r_d2x == "demo_consecutive_2x"

    print("ALL ASL ONNX PIPELINE CHECKS PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
