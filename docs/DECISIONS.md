# Architecture & Technical Decisions

- **Backend ISL Recognition**: Offline 53-class `ISLNet` (1D-CNN + Bi-GRU + Attention) in PyTorch + MediaPipe Holistic (`backend/`).
- **Frontend Root (`frontend/`)**: Approved React 19 + TypeScript + Vite 8 PWA (`frontend/src/pages/`, `components/`, `services/`, `public/sw.js`).
- **Engine Plumbing (`frontend/src/engine/`)**: Framework-free ES modules in `frontend/src/engine/core/` and `frontend/src/engine/ml/`, tested with Vitest + jsdom (`frontend/vitest.config.ts`).
- **Dropped Scaffold & PWA Plugin**: `app/`, `app/harness.html`, and `vite-plugin-pwa` are dropped in favor of `frontend/` with its custom `sanketPrecachePlugin` and `public/sw.js`.
- **R2 JS Exception**: R2a-R2d engine files (`audioChunker`, `soundStabilizer`, `yamnetModel`, `soundClassifier` + tests) are plain JS by exception; convert to TS later if credits allow. All R3/R4 code must be TypeScript.
