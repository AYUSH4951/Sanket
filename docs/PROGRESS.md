# PROGRESS (source of truth, update after every task)

## Next action
> P2-01: write `frontend/src/engine/core/alerts.js` and its tests

## Status
| ID | Task | Status | Notes |
|----|------|--------|-------|
| P0-01 | `docs/INTERFACES.md` | done | Contracts for bus, alerts, speech, soundDetector, signSession, storage |
| P0-02 | Update `AGENTS.md` / `CONTEXT.md` | done | Added `DECISIONS.md` and `DEVELOPMENT_ROADMAP.md` |
| P1-01 | Minimal `app/` scaffold | done | `package.json`, `vite.config.js`, `vitest.config.js`, `.gitignore`, `harness.html`, `tools/harness/main.js` |
| P1-02 | `src/core/bus.js` + tests | done | `on(event, fn)` returns unsubscribe, `emit`, `off` (4 tests passing) |
| P1-03 | `src/core/storage.js` + tests | done | Versioned `localStorage` (`schemaVersion`, defaults, fallback, 4 tests passing) |
| P1-04 | `src/core/stabilizer.js` + tests | done | `createStabilizer` with injected clock (4 tests passing) |
| P1-05 | `src/core/permissions.js` + tests | done | `checkPermission` / `requestPermission` + `perm:change` (5 tests passing) |
| P1-06 | `src/core/capabilities.js` + tests | done | Browser API & secure-context detection (3 tests passing) |
| P1-07 | Harness page | done | Displays capabilities, settings, and camera/mic permission controls; `vite build` & 20 tests passing |
| P1-08 | `docs/FRONTEND_HANDOFF.md` | done | Teammate ownership, React setup, core imports, `INTERFACES.md` |
| P2-01 | `core/alerts.js` | todo | `triggerAlert`, `clearAlert` |
| P3-01 | `core/speech.js` | todo | `speak`, `stopSpeaking`, `getVoices`, `startCaptions`, `sttCapabilities` |
| P5-01 | `ml/soundDetector.js` | blocked | Sound model choice (**TBD**) |
| P7-01 | `ml/signSession.js` | blocked | Sign inference: server bridge vs ONNX export (**TBD**) |
| P8-01 | End-to-end integration & verification | todo | **TBD** |

## Decisions log
- (Integration) Engine plumbing moved to `frontend/src/engine/core` (`app/`, `harness.html`, and `vite-plugin-pwa` dropped)

## Open questions / blocked
- Sound model choice (blocks P5)
- Sign inference: server bridge vs ONNX export (blocks P7)
- STT: Web Speech (online) vs Vosk (offline)

## Known issues
- None recorded yet.
