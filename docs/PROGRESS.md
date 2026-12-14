# PROGRESS (single handoff & source of truth)
## HANDOFF (i18n / Hindi)
Branch: ISL-app (work in progress, do NOT merge to main yet)
Progress: about 2 of 5 parts of the multilingual task are done. The exact status is unverified,
so the audit step in the prompt decides it.
Plan, in order: (1) i18n setup + shared components, (2) Splash, Home, TalkMode, Settings,
(3) SignToSpeech, SpeechToText, QuickPhrases, (4) AlertMode, AlertDetected + data files
(soundCategories, phrases) + service error messages, (5) sign-word Hindi mapping, TTS fallback
notice, long-text layout check, Hindi review file.
Done so far: <write the 2 parts you finished, e.g. parts 1 and 2>
Not done: <the other 3 parts>
Build status at handoff: <pass / fail / not checked>
Next action: run the audit step, then finish the remaining parts in order.
Merge to main only after: build + tests pass, every screen checked in Hindi, 360 px width
checked, airplane-mode test, and Hindi text reviewed by a native speaker.


## Resume protocol
Read AGENTS.md, CONTEXT.md, docs/PROGRESS.md. Continue from Next action. One task at a time.
After each task: run npm test and npm run build in frontend/, tick PROGRESS.md, update Next
action, commit. If credits/tokens may run out, commit a working stub first.

## Next action
> Finish Step 2 Group 2: convert service error messages to stable i18n keys (`permissions`, `speechRecognition`, `camera`, `soundAlert`, `tts`, `signRecognition`, `customPhrases`) and add Hindi TTS voice fallback detection.

## Status
| ID | Task | Status | Notes |
|----|------|--------|-------|
| R1 | Docs sync (`PROGRESS.md`, `AGENTS.md`, `CONTEXT.md`) | done | Replaced P0-P8 table; aligned docs with `frontend/` + `engine/` layout |
| R2a | Mic chunker (16 kHz, ~0.975s windows) | done | `engine/ml/audioChunker.js` + 4 tests passing |
| R2b | Stabilizer hookup | done | `engine/ml/soundStabilizer.js` wrapping `core/stabilizer.js` + 2 tests passing |
| R2c | YAMNet model + class mapping | done | `engine/ml/yamnetModel.js` + `@tensorflow/tfjs` + self-hosted `public/models/yamnet/` (verified 0-based indices, RMS gate, speech/music suppression, 6 tests) |
| R2d | Register via `registerSoundClassifier` | done | `engine/ml/soundClassifier.js` (`hopSize=7800`, 3-hit stabilizer), `engine/register.ts`, `AlertModePage.tsx` (auto-resume + notifications) |
| R3a | Python sign server | done | `backend/server.py` (`/health`, `/ws/sign`, path-safe imports, browser FPS tuning), `backend/requirements.txt`, `backend/README.md` |
| R3b | Sign client via `registerSignModelPredictor` | done | `engine/ml/signClient.ts` (`VITE_SIGN_SERVER_URL`, reconnect, `"server not reachable"`) + 2 tests passing |
| R3c | Adapter (gesture-level to `predictSign`) | done | `engine/ml/signPredictor.ts` + `SignToSpeechPage.tsx` (~9 FPS streaming, no fake Hello fallback, status separated from speakable prediction, `waitForConnection` handshake wait) |
| S1 | Continuous STT with auto-restart | done | `services/speech/speechRecognitionService.ts`: auto-restart (`RESTART_DELAY_MS = 250`), loop guard, Alert Mode mic cleanup |
| A1 | Unknown & off-category sound notices + vibration | done | `engine/ml/otherSoundMonitor.ts`, `otherSoundBus.ts`, `soundClassifier.js`, `AlertModePage.tsx` (warning banner + `[200]` vibration) |
| R4a | Precache models/WASM | done | Updated `frontend/public/sw.js` (`sanket-app-shell-v2`) with `/models/` and `.wasm` cache-first support + `precache-manifest.json` |
| R4b | STT online-only label | done | Added explicit `Online Only (Web Speech)` / `Offline (STT Paused)` badge in `SpeechToTextPage.tsx` |
| R4c | Airplane-mode test notes | done | Documented offline PWA verification steps and capabilities in root `README.md` |
| R5 | README + demo script | done | Updated root `README.md` with backend/frontend setup, demo flow, and offline notes |
| R6 | Custom Quick Phrases + Type & Reply | done | `customPhrasesService.ts`, upgraded `QuickPhrasesPage.tsx` (create/pin/delete), and `TypeToTalkPage.tsx` (Type to Speak + Listener Reply) + 3 unit tests |
| SND-FIX | Smoother meter & better sound detection | done | `meterSmoother.ts`, `autoGainControl: false`, `normalizePeak`, TF backend/warmup, `MIN_CONFIDENCE=0.30`, `CONSECUTIVE_WINDOWS=2`, `DEBUG` flag (54 tests passing) |

## Decisions log
- `frontend/` (Payal, TypeScript, `services/*`) is the product; `engine/` (`frontend/src/engine/`) provides parts only.
- `app/`, `harness`, and `vite-plugin-pwa` are dropped (using `frontend/vite.config.ts` `sanketPrecachePlugin` + `public/sw.js`).
- Integration plugs in via `registerSoundClassifier` and `registerSignModelPredictor` without rewriting Payal's `services/*`.
- `register.ts` probes `/models/yamnet/model.json` before registering `soundClassifier` so Alert Mode accurately shows Demo Mode until real YAMNet weights are bundled.

## Open questions / blocked
- Background mic when phone screen is off: Web browsers/PWAs suspend `getUserMedia` when backgrounded or locked; requires a native Capacitor Android Foreground Service if 24/7 screen-off listening is needed.
- Sign inference location: server (`backend/server.py` over WebSocket) vs in-browser ONNX/MediaPipe.
- STT engine: Web Speech (online) vs Vosk (offline).

## Known issues
- None recorded yet.

## Tech debt
- Convert R2 engine JS files to TS (optional)
- Upgrade `audioChunker.js` from `ScriptProcessorNode` to `AudioWorkletNode` (optional)
