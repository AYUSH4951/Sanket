# Project Context

## Overview
**Sanket** is an offline, two-way communication and safety assistant for deaf and hard-of-hearing people.

## Approved Repository Structure
- `backend/` — Existing offline Python ISL-to-sentence converter (`run_camera.py`, `recognizer.py`, `landmarks.py`, `sentence_builder.py`, `models/`).
- `frontend/` — Approved React 19 + TypeScript + Vite 8 PWA product (`src/pages/`, `components/`, `context/`, `hooks/`, `services/`, `styles/`, `data/`, `types/`, `public/sw.js`).
- `frontend/src/engine/` — Framework-free ES-module parts (`core/bus.js`, `core/storage.js`, `core/stabilizer.js`, `core/permissions.js`, `core/capabilities.js`) and Vitest tests (`tests/*.test.js`). Plugs into `frontend/src/services/*` via `registerSoundClassifier` and `registerSignModelPredictor` without rewriting `services/*`.
- `docs/` — `PROGRESS.md` (single handoff & task tracker), `INTERFACES.md`, `DECISIONS.md`, `DEVELOPMENT_ROADMAP.md`, `FRONTEND_HANDOFF.md`, and planning stubs.
- Dropped: `app/`, `app/harness.html`, and `vite-plugin-pwa` (replaced by `frontend/` with custom `sanketPrecachePlugin` + `public/sw.js`).

## Approved Tools & Stack
- **Backend (`backend/`)**: Python 3.11+ (`.venv/`), `mediapipe>=0.10.14`, `torch>=2.1.0`, `opencv-python>=4.8.0`, `numpy>=1.24.0`.
- **Frontend (`frontend/`)**: React 19, TypeScript, Vite 8 (`sanketPrecachePlugin` + `public/sw.js`), `@tensorflow/tfjs` + self-hosted YAMNet (`public/models/yamnet/`), Oxlint, Vitest + jsdom (`frontend/vitest.config.ts`).
- **Engine (`frontend/src/engine/`)**: Framework-free ES modules (`core/`, `tests/`).
- **Unresolved / TBD** (from `docs/PROGRESS.md`):
  - Sound model choice — **YAMNet TF.js (offline, bundled at `frontend/public/models/yamnet/`)**
  - Sign inference location: server vs. ONNX — **TBD** (currently FastAPI WebSocket `backend/server.py`)
  - STT engine: Web Speech (online) vs. Vosk (offline) — **TBD** (currently browser Web Speech, marked online-only)

## Current Status & Source Documents
- Single handoff & task status: [`docs/PROGRESS.md`](./docs/PROGRESS.md)
- Module contracts: [`docs/INTERFACES.md`](./docs/INTERFACES.md)
- Architecture decisions: [`docs/DECISIONS.md`](./docs/DECISIONS.md)
- Milestones: [`docs/DEVELOPMENT_ROADMAP.md`](./docs/DEVELOPMENT_ROADMAP.md)
