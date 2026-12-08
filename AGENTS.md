# Agent Instructions

> Start here. This file defines **how an AI agent must work** in this repository.
> The project facts and current state live in [`CONTEXT.md`](./CONTEXT.md).

## Required reading

1. Read [`CONTEXT.md`](./CONTEXT.md) before planning or changing anything.
2. Open only the supporting files in [`docs/`](./docs/) that are relevant to the task.
3. If instructions here and project facts in `CONTEXT.md` appear inconsistent, preserve this file's workflow rules and flag the factual conflict rather than guessing.

## Working rules

- Treat `CONTEXT.md` as the single source of truth for project scope, constraints, status and agreed technical direction.
- Do not duplicate long project descriptions, architecture explanations or decisions in this file.
- Before editing, inspect the existing repository and identify the smallest relevant change.
- Do not create `frontend/`, `backend/`, `client/`, `server/` or other implementation directories until the project owner explicitly starts implementation and approves the structure.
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

This is a documentation-first bootstrap repository. No application code or frontend/backend implementation exists yet.
