# Sanket

**Offline-first, two-way communication and environmental safety assistant for deaf and hard-of-hearing users.**

Sanket combines **real-time ASL sign-to-sentence translation**, **live speech captions**, **offline quick phrases**, **Type & Reply**, and **on-device environmental sound alerts** inside a React + TypeScript PWA backed by a local Python inference server.

---

## Key Features

### 1. Talk Mode — Two-Way Communication
- **Sign to Speech (ASL -> Text -> Voice):**
  - Streams `320x240` webcam frames over WebSocket (`/ws/sign`) to `backend/server.py`, extracts MediaPipe Holistic landmarks (`holistic_landmarker.task`), and runs `asl-signs.onnx` via ONNX Runtime.
  - Restricted to 12 everyday demo words (`backend/models/asl_onnx/demo_vocab.json`): `hello`, `thankyou`, `please`, `water`, `sick`, `mom`, `callonphone`, `go`, `home`, `where`, `finish`, `book`.
  - Cleans signed glosses into English sentences with `backend/sentence_builder.py` (for example: `Hello, thank you.`, `Water, please.`, `Mom is sick.`, `Please call mom.`, `Where are you going?`, `I finished a book.`) and speaks completed sentences aloud via browser TTS.
- **Speech to Text:** Continuous browser `SpeechRecognition` live captions (`en-IN`, `hi-IN`, `en-US`) with online/offline status feedback.
- **Quick Phrases & Type to Talk:** 100% offline emergency/medical/daily phrases (including custom pinned phrases) plus bi-directional Type to Speak / Type to Reply.

### 2. Alert Mode — Environmental Sound Safety
- Self-hosted TensorFlow.js **YAMNet** (`frontend/public/models/yamnet/`) monitoring **Doorbell**, **Baby Cry**, **Vehicle Horn**, and **Fire Alarm** locally on-device with RMS gating, speech/music suppression, multi-hit confirmation, flash overlay, vibration, and WakeLock support.

---

## Repository Structure

```text
Sanket/
├── backend/
│   ├── server.py                      # FastAPI + WebSocket server (/health, /api/words, /ws/sign)
│   ├── asl_onnx_recognizer.py         # ONNX Runtime wrapper & 12-word probability normalization
│   ├── landmarks.py                   # MediaPipe Holistic helpers, motion & missing-hand fill
│   ├── sentence_builder.py            # Offline ASL gloss-to-English sentence builder
│   ├── sign_config.py                 # Central thresholds, timers, and demo configuration
│   ├── test_sentence_builder.py       # Sentence construction unit tests
│   ├── test_onnx_pipeline.py          # ONNX & commit rule verification
│   ├── requirements.txt               # Python dependencies
│   ├── README.md
│   └── models/
│       ├── holistic_landmarker.task
│       └── asl_onnx/
│           ├── asl-signs.onnx
│           ├── demo_vocab.json
│           ├── gloss_map.json
│           ├── daily_use_words.json
│           └── sign_to_prediction_index_map.json
├── frontend/
│   ├── public/                        # PWA manifest, Service Worker (sw.js), YAMNet weights
│   └── src/                           # React 19 UI pages, components, services, engine/, tests
├── docs/                              # Progress, interfaces, decisions, roadmap
├── AGENTS.md
├── CONTEXT.md
└── README.md
```

> **ASL License Note:** The `asl-signs.onnx` model and 250-class label map come from the Google Kaggle **`asl-signs`** competition (PopSign ASL) and are subject to the competition rules.

---

## Running Locally

### 1. Backend (`backend/`)
```powershell
python -m pip install -r backend\requirements.txt
python -m uvicorn server:app --app-dir backend --host 127.0.0.1 --port 8000
```

### 2. Frontend (`frontend/`)
```powershell
cd frontend
npm install
npm run dev
```

Vite proxies `/ws/sign`, `/health`, and `/api` automatically to `http://127.0.0.1:8000`. Open `http://localhost:5173/`.

---

## Verification

```powershell
# Backend
python backend\test_sentence_builder.py
python backend\test_onnx_pipeline.py

# Frontend
cd frontend
npm run lint
npm test
npm run build
```
