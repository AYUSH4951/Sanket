# Sanket Sign Language Backend

Real-time, offline ASL-to-English inference server powered by MediaPipe Holistic Tasks (`models/holistic_landmarker.task`) and ONNX Runtime (`models/asl_onnx/asl-signs.onnx`).

> **License Note:** The ONNX checkpoint and 250-class vocabulary originate from the Google Kaggle **`asl-signs`** competition (PopSign ASL) and are subject to the competition rules.

---

## Focused Demo Vocabulary (`models/asl_onnx/demo_vocab.json`)

When `DEMO_MODE_ENABLED = True` in [`sign_config.py`](sign_config.py), predictions are restricted to these **12 words**:

`hello`, `thankyou`, `please`, `water`, `sick`, `mom`, `callonphone`, `go`, `home`, `where`, `finish`, `book`

All non-demo classes are excluded from predictions and `/api/words`, and probabilities are renormalized across these 12 words so the closest demo word is always selected.

---

## Quick Start

Install dependencies:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Start the FastAPI WebSocket server from `backend/`:

```powershell
python -m uvicorn server:app --host 127.0.0.1 --port 8000
```

- Health check: `GET http://127.0.0.1:8000/health`
- Words API: `GET http://127.0.0.1:8000/api/words`
- WebSocket endpoint: `ws://127.0.0.1:8000/ws/sign`

---

## Files

- [`server.py`](server.py) — FastAPI endpoints (`/health`, `/api/words`, `/api/demo-vocab`, `/ws/sign`), motion segmentation, and decision rules
- [`asl_onnx_recognizer.py`](asl_onnx_recognizer.py) — ONNX Runtime session, softmax + restricted 12-word normalization, `[T, 543, 3]` landmark packing
- [`landmarks.py`](landmarks.py) — MediaPipe Holistic wrapper, normalization, missing-hand interpolation, and motion calculation
- [`sentence_builder.py`](sentence_builder.py) — Offline ASL gloss-to-English cleanup using `models/asl_onnx/gloss_map.json`
- [`sign_config.py`](sign_config.py) — All tunable thresholds, segmentation timers, and demo/debug flags
- [`test_sentence_builder.py`](test_sentence_builder.py) & [`test_onnx_pipeline.py`](test_onnx_pipeline.py) — Automated unit & pipeline verification

---

## Verification

```powershell
python test_sentence_builder.py
python test_onnx_pipeline.py
```
