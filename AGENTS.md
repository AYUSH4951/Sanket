# Agent Instructions

> Start here. This file defines **how an AI agent must work** in this repository.
> The project facts and current state live in [`CONTEXT.md`](./CONTEXT.md).

## Required reading

1. Read [`CONTEXT.md`](./CONTEXT.md) before planning or changing anything.
2. Read [`docs/PROGRESS.md`](./docs/PROGRESS.md) and [`docs/INTERFACES.md`](./docs/INTERFACES.md) for current task status, open questions, and module contracts.
3. Open other supporting files in [`docs/`](./docs/) only when relevant to the task.
4. If instructions here and project facts in `CONTEXT.md` appear inconsistent, preserve this file's workflow rules and flag the factual conflict rather than guessing.

## Working rules

- Treat `CONTEXT.md` as the single source of truth for project scope, constraints, status and agreed technical direction.
- Do not duplicate long project descriptions, architecture explanations or decisions in this file.
- Before editing, inspect the existing repository and identify the smallest relevant change.
- Do not create new top-level implementation directories (`frontend/`, `client/`, `server/`, `app/`, etc.) beyond the approved structure recorded in `CONTEXT.md` until the project owner explicitly approves them.
- Do not add dependencies, frameworks, services, infrastructure or features without a clear requirement.
- Do not invent requirements, APIs, data, performance claims or completed work. Mark unresolved items as **TBD**.
- Keep changes modular, readable, secure and testable. Prefer simple solutions over premature abstraction.
- Never commit secrets. Use `.env.example` for variable names and safe placeholders only.
- Update the relevant documentation whenever an approved requirement, architecture decision, milestone or project status changes.
- Keep documentation concise. Link to the source document instead of copying its contents.

## Task completion

For each task:
1. State the intended scope briefly.
2. Inspect relevant files before editing.
3. Make only the requested changes.
4. Run applicable checks; if none exist yet, say so.
5. Summarize files changed, checks performed and any remaining risks.

## Context maintenance

- Update [`CONTEXT.md`](./CONTEXT.md) when the project's current state or agreed facts change.
- Record significant, approved technical choices in [`docs/DECISIONS.md`](./docs/DECISIONS.md).
- Update [`docs/DEVELOPMENT_ROADMAP.md`](./docs/DEVELOPMENT_ROADMAP.md) when milestones change.
- Keep this file as the agent entry point; keep project knowledge in `CONTEXT.md` and `docs/`.

## Repository state

- `backend/` runs the offline FastAPI WebSocket sign-to-sentence server (MediaPipe Holistic Tasks, `asl-signs.onnx` via ONNX Runtime, OpenCV, rule-based `sentence_builder.py`).
- `frontend/` is the React + TypeScript PWA product (`pages/`, `components/`, `context/`, `hooks/`, `services/`, `styles/`, `public/sw.js`).
- `app/` is the approved standalone offline Capacitor Android copy of the UI bundling `asl-signs.onnx`, MediaPipe `.task`/WASM models, YAMNet TF.js, native TTS, and `android/` Gradle setup (`.github/workflows/build-apk.yml`).
- `docs/` contains `PROGRESS.md`, `INTERFACES.md`, `DECISIONS.md`, `DEVELOPMENT_ROADMAP.md`, and `FRONTEND_HANDOFF.md`.
