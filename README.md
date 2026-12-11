# Sanket

**Offline-first, two-way communication and environmental safety assistant for deaf and hard-of-hearing users.**

Sanket combines **real-time Indian Sign Language (ISL) to English sentence translation**, **live speech captions**, **offline quick phrases**, and **on-device environmental sound alerts** into a unified mobile-ready Progressive Web App (PWA) backed by a lightweight Python inference server.

---

## Key Features

### 1. Talk Mode — Two-Way Communication

- **Sign to Speech (ISL → Text → Voice):**
  - Streams webcam frames (~9 FPS) over WebSocket (`/ws/sign`) to the Python backend (`backend/server.py`).
  - Extracts upper-body pose and hand landmarks with **MediaPipe Holistic** (`holistic_landmarker.task`) and classifies gestures using **`ISLNet`** (1D-CNN + 2-layer Bi-GRU + Attention) trained on **52 everyday ISL words** plus an `_idle_` class.
  - Detects sign start/pause automatically, assembles grammatical English sentences via `sentence_builder.py`, finalizes the sentence after a `2.4s` pause, and **auto-speaks** it aloud using browser Text-to-Speech (`window.speechSynthesis`, controlled by **Settings → Voice Output**).
  - Includes an explicit **Demo Mode** fallback (`Hello`, `Thank You`, `Help`, `Water`, `Doctor`) whenever the sign server is offline.
- **Speech to Text (Voice → Live Captions):**
  - Uses the browser **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`) in continuous mode with live interim and finalized captions.
  - Supports **English (India)** (`en-IN`), **Hindi (India)** (`hi-IN`), and **English (US)** (`en-US`).
  - Clearly surfaces its **`Online Only (Web Speech)`** / **`Offline (STT Paused)`** status in the UI.
- **Quick Phrases (100% Offline):**
  - **8 one-tap emergency, medical, and daily phrases** (`Help`, `Doctor`, `Pain`, `Water`, `Medicine`, `Thank You`, `Yes`, `No`) with localized English and Hindi text, large-screen display, tactile feedback, and offline TTS playback.

### 2. Alert Mode — Environmental Sound Safety

- **100% On-Device Offline Audio Classification:**
  - Runs **TensorFlow.js (`@tensorflow/tfjs`)** with a self-hosted **YAMNet** graph model (`frontend/public/models/yamnet/`) entirely in the browser — microphone audio never leaves the device.
  - Monitors **4 critical safety categories** (mapped to verified 0-based `labels_yamnet.txt` indices):
    - **Doorbell** (`Doorbell` `349`, `Ding-dong` `350`)
    - **Baby Cry** (`Baby cry` `20`)
    - **Vehicle Horn** (`Vehicle horn` `302`, `Air horn` `312`, `Train horn` `325`)
    - **Fire Alarm** (`Siren` `390`, `Civil defense siren` `391`, `Smoke detector` `393`, `Fire alarm` `394`)
- **Anti-Misfire Pipeline:**
  - **RMS Energy Gate (`MIN_CHUNK_RMS = 0.008`):** Skips inference in quiet rooms.
  - **Silence & Speech/Music Suppression:** Rejects frames dominated by `Silence` (`494`), `Speech` (`0`), or `Music` (`132`).
  - **Overlapping Confirmation & Cooldown:** Resamples audio to 16 kHz (`15,600`-sample windows, `7,800`-sample 50% hop ≈ `0.49s`) and requires **3 consecutive matches** (`>= 0.65` confidence) with a **`5,000 ms` per-sound cooldown**.
- **Multi-Sensory Alerts & Persistence:**
  - Triggers full-screen color-coded visual flash (`FlashOverlay`), category-specific phone vibration patterns (`navigator.vibrate`), guidance text, and browser/Service Worker notifications.
  - Remembers microphone permission and `autoMonitorAlerts` state to auto-resume when Alert Mode is reopened, while keeping the screen awake via `WakeLock`.

---

## Repository Structure

```text
Sanket/
├── backend/
│   ├── server.py                      # FastAPI + WebSocket server (/health, /ws/sign)
│   ├── run_camera.py                  # Standalone desktop OpenCV ISL converter
│   ├── recognizer.py                  # ISLNet PyTorch model loader & inference wrapper
│   ├── landmarks.py                   # MediaPipe normalization & active-frame trimming
│   ├── sentence_builder.py            # Role-based offline ISL gloss-to-English converter
│   ├── train_isl_kaggle.ipynb         # Kaggle GPU training notebook for ISLNet
│   ├── requirements.txt               # Python backend dependencies
│   ├── README.md                      # Backend-specific usage & controls
│   └── models/
│       ├── isl_model.pt               # Trained 53-class PyTorch weights (52 words + _idle_)
│       └── holistic_landmarker.task   # MediaPipe Holistic Landmarker bundle
├── frontend/
│   ├── public/
│   │   ├── sw.js                      # Custom offline Service Worker (sanket-app-shell-v2)
│   │   ├── manifest.webmanifest       # PWA manifest
│   │   └── models/yamnet/             # Self-hosted TF.js YAMNet model + labels_yamnet.txt
│   ├── src/
│   │   ├── pages/                     # Splash, Home, TalkMode, SignToSpeech, SpeechToText,
│   │   │                              # QuickPhrases, AlertMode, AlertDetected, Settings
│   │   ├── components/                # Reusable UI, navigation, icons, FlashOverlay
│   │   ├── context/ & hooks/          # AppProvider state, WakeLock, install & online status
│   │   ├── services/                  # Camera, TTS, STT, sound alert, offline, permissions
│   │   ├── engine/                    # Framework-free core & ML adapters (core/, ml/, tests/)
│   │   └── types/                     # Shared TypeScript contracts
│   ├── vite.config.ts                 # Vite 8 + custom sanketPrecachePlugin
│   ├── vitest.config.ts               # Vitest + jsdom test configuration
│   └── package.json
├── docs/
│   ├── PROGRESS.md                    # Task handoff & milestone status
│   ├── INTERFACES.md                  # Module & event contracts
│   ├── DECISIONS.md                   # Architecture decisions
│   └── ...                            # Roadmap & planning references
├── CONTEXT.md                         # Single source of truth for project scope & stack
├── AGENTS.md                          # Repository workflow & engineering rules
└── README.md
```

---

## Supported ISL Vocabulary (52 Words)

In addition to `_idle_` (resting/non-signing filter), the backend recognizes **52 everyday ISL words**:

- **Greetings (8):** `hello`, `howareyou`, `thankyou`, `alright`, `goodmorning`, `goodafternoon`, `goodevening`, `goodnight`
- **Pronouns (6):** `i`, `you`, `we`, `he`, `she`, `they`
- **People & Helpers (10):** `friend`, `family`, `mother`, `father`, `brother`, `sister`, `child`, `doctor`, `teacher`, `police`
- **Places (8):** `house`, `hospital`, `school`, `market`, `bank`, `office`, `restaurant`, `trainstation`
- **Feelings & States (8):** `good`, `bad`, `happy`, `sad`, `sick`, `healthy`, `hot`, `cold`
- **Time & Everyday Needs (12):** `today`, `tomorrow`, `yesterday`, `morning`, `night`, `time`, `medicine`, `money`, `telephone`, `bag`, `car`, `bus`

---

## Tech Stack

- **Backend:** Python 3.11 / 3.12, PyTorch (`torch`), MediaPipe (`mediapipe`), OpenCV (`opencv-python`), NumPy, FastAPI, Uvicorn (`uvicorn[standard]`).
- **Frontend:** React 19, TypeScript, Vite 8, TensorFlow.js (`@tensorflow/tfjs`), custom Service Worker (`public/sw.js`).
- **Tooling & Tests:** Vitest + jsdom, Oxlint.

---

## Setup & Running Locally

### 1. Backend Sign Server (`backend/`)

> Python 3.11 or 3.12 is recommended for `mediapipe` and `torch` wheel compatibility.

```powershell
# From the repository root (or inside backend/)
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# Start FastAPI WebSocket server
.\.venv\Scripts\python.exe -m uvicorn backend.server:app --host 0.0.0.0 --port 8000
```

- **Health check:** `GET http://localhost:8000/health` → `{"status":"ok","classes":53}`
- **WebSocket endpoint:** `ws://localhost:8000/ws/sign` (accepts binary or base64 JPEG frames and `{ "type": "reset" }`; emits `{ state, word?, confidence?, sentence?, final? }`).
- **Standalone desktop webcam mode (no frontend needed):**
  ```powershell
  .\.venv\Scripts\python.exe backend\run_camera.py
  ```

### 2. Frontend PWA (`frontend/`)

```powershell
cd frontend
npm install
npm run dev
```

- Optional environment variable: set `VITE_SIGN_SERVER_URL` (e.g., `ws://192.168.1.50:8000/ws/sign` when testing from a phone on the same Wi-Fi network). Defaults to `ws://localhost:8000/ws/sign`.

---

## Quality Checks & Build

Run from `frontend/`:

```powershell
npm run lint     # Oxlint static analysis
npm test         # Vitest unit tests (engine core, ML adapters, client, stabilizer)
npm run build    # TypeScript check (tsc -b) + Vite production build + precache-manifest.json
npm run preview  # Serve production dist/ locally for PWA offline testing
```

---

## Offline PWA & Platform Constraints

- **Offline Caching (`public/sw.js`):** During `npm run build`, `sanketPrecachePlugin` writes `dist/precache-manifest.json` including all app shell files and all `/models/yamnet/*` weights. Load the preview/production build once online so the Service Worker caches assets, then toggle browser DevTools **Offline** — navigation, **Quick Phrases** + TTS, **Settings**, and **Alert Mode** (with offline YAMNet) continue to work offline.
- **Speech-to-Text (`SpeechRecognition`):** Most browsers (Chrome/Edge) send audio to cloud speech servers unless an on-device OS speech pack is installed; requires Chrome or Edge and an active internet connection.
- **Background / Screen-Off Listening:** Web browsers/PWAs suspend `getUserMedia` microphone streams when the phone screen locks or you switch to another app. Alert Mode uses `WakeLock` to keep the screen awake while open and auto-resumes when you return to the app. True 24/7 screen-off background listening requires wrapping `frontend/` in a native shell (e.g., Capacitor Android Foreground Service with `foregroundServiceType="microphone"`).

---

## Further Documentation

- [Project Context (`CONTEXT.md`)](./CONTEXT.md)
- [Agent Workflow (`AGENTS.md`)](./AGENTS.md)
- [Task Progress (`docs/PROGRESS.md`)](./docs/PROGRESS.md)
- [Module Contracts (`docs/INTERFACES.md`)](./docs/INTERFACES.md)
- [Architecture Decisions (`docs/DECISIONS.md`)](./docs/DECISIONS.md)
- [Backend Guide (`backend/README.md`)](./backend/README.md)
