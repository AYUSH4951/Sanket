# Project Context

## Overview
**Sanket** is an offline, two-way communication and safety assistant for deaf and hard-of-hearing people.

## Approved Repository Structure
- `backend/` — Existing offline Python ISL-to-sentence converter (`run_camera.py`, `recognizer.py`, `landmarks.py`, `sentence_builder.py`, `models/`).
- `frontend/` — Approved React + TypeScript + Vite PWA (`frontend/src/pages/`, `components/`, `services/`, `public/sw.js`).
- `frontend/src/engine/` — Framework-free ES-module engine (`core/`, `ml/`, `tests/`).
- `docs/` — Specifications, module contracts (`INTERFACES.md`), decisions (`DECISIONS.md`), roadmap (`DEVELOPMENT_ROADMAP.md`), and task tracking (`PROGRESS.md`).
- Dropped: `app/`, `app/harness.html`, and `vite-plugin-pwa` (replaced by `frontend/` with custom `sanketPrecachePlugin` + `public/sw.js`).

## Approved Tools & Stack
- **Backend (`backend/`)**: Python 3.11+ (`.venv/`), `mediapipe>=0.10.14`, `torch>=2.1.0`, `opencv-python>=4.8.0`, `numpy>=1.24.0`.
- **Frontend (`frontend/`)**: React 19, TypeScript, Vite 8 (`sanketPrecachePlugin` + `public/sw.js`), Oxlint, Vitest + jsdom (`frontend/vitest.config.ts`).
- **Engine (`frontend/src/engine/`)**: Framework-free ES modules (`core/`, `ml/`, `tests/`).
- **Unresolved / TBD** (from `docs/PROGRESS.md`):
  - Sound detection model choice (blocks P5) — **TBD**
  - Sign inference integration: server bridge vs. ONNX export (blocks P7) — **TBD**
  - STT engine: Web Speech (online) vs. Vosk (offline) — **TBD**

## Current Status & Source Documents
- Current phase & tasks: [`docs/PROGRESS.md`](./docs/PROGRESS.md)
- Module contracts: [`docs/INTERFACES.md`](./docs/INTERFACES.md)
- Architecture decisions: [`docs/DECISIONS.md`](./docs/DECISIONS.md)
- Milestones: [`docs/DEVELOPMENT_ROADMAP.md`](./docs/DEVELOPMENT_ROADMAP.md)
