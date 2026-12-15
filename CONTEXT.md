# Project Context

## Overview
**Sanket** is an offline, two-way communication and environmental safety assistant for deaf and hard-of-hearing users.

## Approved Repository Structure
- `backend/` — Real-time FastAPI WebSocket ASL-to-sentence server (`server.py`, `asl_onnx_recognizer.py`, `landmarks.py`, `sentence_builder.py`, `sign_config.py`, `models/asl_onnx/`, `models/holistic_landmarker.task`).
- `frontend/` — React 19 + TypeScript + Vite 8 PWA (`src/pages/`, `components/`, `context/`, `hooks/`, `services/`, `styles/`, `data/`, `types/`, `public/sw.js`).
- `app/` — Standalone offline Capacitor Android app (`src/engine/ml/localOnnxSignPredictor.ts`, `aslSentenceBuilder.ts`, bundled ONNX/MediaPipe/YAMNet assets in `public/`, `android/` project, built via `.github/workflows/build-apk.yml`).
- `frontend/src/engine/` — Framework-free core & ML adapters (`core/`, `ml/`, `tests/`), plugged into `frontend/src/services/*` via `registerSoundClassifier` and `registerSignModelPredictor`.
- `docs/` — `PROGRESS.md`, `INTERFACES.md`, `DECISIONS.md`, `DEVELOPMENT_ROADMAP.md`, and `FRONTEND_HANDOFF.md`.

## Approved Tools & Stack
- **Backend (`backend/`)**: Python 3.11+, FastAPI + Uvicorn, `mediapipe>=0.10.14`, `onnxruntime>=1.18.0`, `opencv-python>=4.8.0`, `numpy>=1.24.0`.
- **Frontend (`frontend/`)**: React 19, TypeScript, Vite 8 (`sanketPrecachePlugin` + `public/sw.js`), `@tensorflow/tfjs` + self-hosted YAMNet (`public/models/yamnet/`), Oxlint, Vitest + jsdom (`frontend/vitest.config.ts`).
- **Unresolved / TBD**:
  - Sound model choice — **YAMNet TF.js (offline, bundled at `frontend/public/models/yamnet/`)**
  - Sign inference location: backend WebSocket (`backend/server.py`) vs browser-only ONNX
  - STT engine: Web Speech (online) vs Vosk (offline)

## Source Documents
- Single handoff & task status: [`docs/PROGRESS.md`](./docs/PROGRESS.md)
- Module contracts: [`docs/INTERFACES.md`](./docs/INTERFACES.md)
- Architecture decisions: [`docs/DECISIONS.md`](./docs/DECISIONS.md)
- Milestones: [`docs/DEVELOPMENT_ROADMAP.md`](./docs/DEVELOPMENT_ROADMAP.md)
