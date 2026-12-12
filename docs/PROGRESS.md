# PROGRESS (single handoff & source of truth)

## Resume protocol
Read AGENTS.md, CONTEXT.md, docs/PROGRESS.md. Continue from Next action. One task at a time.
After each task: run npm test and npm run build in frontend/, tick PROGRESS.md, update Next
action, commit. If credits/tokens may run out, commit a working stub first.

## Next action
> R4a: precache offline models/WASM in `frontend/public/sw.js` / precache manifest

## Status
| ID | Task | Status | Notes |
|----|------|--------|-------|
| R1 | Docs sync (`PROGRESS.md`, `AGENTS.md`, `CONTEXT.md`) | done | Replaced P0-P8 table; aligned docs with `frontend/` + `engine/` layout |
| R2a | Mic chunker (16 kHz, ~0.975s windows) | done | `engine/ml/audioChunker.js` + 4 tests passing |
| R2b | Stabilizer hookup | done | `engine/ml/soundStabilizer.js` wrapping `core/stabilizer.js` + 2 tests passing |
| R2c | YAMNet model + class mapping | done | `engine/ml/yamnetModel.js` + 4 tests passing (mock fallback when TF.js/model files absent) |
| R2d | Register via `registerSoundClassifier` | done | `engine/ml/soundClassifier.js`, `engine/register.ts`, imported in `main.tsx` + 2 tests passing |
| R3a | Python sign server | done | `backend/server.py` (`/health`, `/ws/sign`), `backend/requirements.txt`, `backend/README.md` |
| R3b | Sign client via `registerSignModelPredictor` | done | `engine/ml/signClient.ts` (`VITE_SIGN_SERVER_URL`, reconnect, `"server not reachable"`) + 2 tests passing |
| R3c | Adapter (gesture-level to `predictSign`) | done | `engine/ml/signPredictor.ts` + registered in `engine/register.ts` (3 tests passing) |
| S1 | Continuous STT with auto-restart | done | `services/speech/speechRecognitionService.ts`: auto-restart, error handling, mic cleanup |
| A1 | Unknown & off-category sound notices + vibration | done | `engine/ml/otherSoundMonitor.ts`, `otherSoundBus.ts`, `soundClassifier.js`, `AlertModePage.tsx` (6 tests passing) |
| ASL1 | ASL training notebook (`asl-signs`) | done | `backend/training_asl/train_asl_kaggle.ipynb`; full-dataset training/accuracy TBD |
| ASL2 | ASL `--model`/`--labels` flags + model note + ISL/ASL setting | done | `run_camera.py`/`recognizer.py` flags (defaults unchanged), `backend/models/README.md`, Settings "Sign Language" (ASL server switching pending) |
| R4a | Precache models/WASM | todo | Include offline model/WASM assets in `public/sw.js` / precache manifest |
| R4b | STT online-only label | todo | Surface online-only constraint for browser `SpeechRecognition` |
| R4c | Airplane-mode test notes | todo | Verify offline PWA behavior and document results |
| R5 | README + demo script | todo | Update root `README.md` and prepare end-to-end demo script |

## Decisions log
- `frontend/` (Payal, TypeScript, `services/*`) is the product; `engine/` (`frontend/src/engine/`) provides parts only.
- `app/`, `harness`, and `vite-plugin-pwa` are dropped (using `frontend/vite.config.ts` `sanketPrecachePlugin` + `public/sw.js`).
- Integration plugs in via `registerSoundClassifier` and `registerSignModelPredictor` without rewriting Payal's `services/*`.

## Open questions / blocked
- Sound model choice (blocks R2c): `@tensorflow/tfjs` and self-hosted YAMNet files (`frontend/public/models/yamnet/model.json`) are not bundled yet; `yamnetModel.js` uses a safe mock behind the same interface until weights are added.
- ASL server switching: the Settings "Sign Language" preference is stored, but `backend/server.py` still loads the default ISL checkpoint; add model selection to the WebSocket server next.
- STT engine: Web Speech (online) vs Vosk (offline)

## Known issues
- None recorded yet.

## Tech debt
- Convert R2 engine JS files to TS (optional)
