# Architecture & Technical Decisions

- **Backend ISL Recognition**: Offline 53-class `ISLNet` (1D-CNN + Bi-GRU + Attention) in PyTorch + MediaPipe Holistic (`backend/`).
- **Frontend Plumbing**: Framework-free ES modules in `app/src/core`; harness at `app/harness.html` instead of `index.html`.
