# Architecture & Technical Decisions

- **Backend ISL Recognition**: Offline 53-class `ISLNet` (1D-CNN + Bi-GRU + Attention) in PyTorch + MediaPipe Holistic (`backend/`).
- **Frontend Root (`frontend/`)**: Approved React 19 + TypeScript + Vite 8 PWA (`frontend/src/pages/`, `components/`, `services/`, `public/sw.js`).
- **Engine Plumbing (`frontend/src/engine/`)**: Framework-free ES modules in `frontend/src/engine/core/` and `frontend/src/engine/ml/`, tested with Vitest + jsdom (`frontend/vitest.config.ts`).
- **Dropped Scaffold & PWA Plugin**: `app/`, `app/harness.html`, and `vite-plugin-pwa` are dropped in favor of `frontend/` with its custom `sanketPrecachePlugin` and `public/sw.js`.
