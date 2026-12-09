# Sanket — Communication & Safety Assistant PWA

**Sanket** is an offline-first, mobile-first Progressive Web Application (PWA) designed to support everyday communication and improve environmental safety for deaf and hard-of-hearing individuals, with a primary focus on **Indian Sign Language (ISL)** accessibility.

> **Current Project Stage:** Complete frontend PWA shell, navigation, accessibility UI, browser hardware integrations, and ML integration contracts are implemented. On-device Indian Sign Language (ISL) and environmental sound classification ML models are **pending integration** and currently run with clearly labelled **Demo Mode** controls.

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Core Features & App Modes](#core-features--app-modes)
3. [Application Flow](#application-flow)
4. [Actual Project Structure](#actual-project-structure)
5. [Technology Stack](#technology-stack)
6. [Design System & Branding](#design-system--branding)
7. [Feature Architecture](#feature-architecture)
8. [Machine Learning Integration](#machine-learning-integration)
9. [PWA & Offline-First Approach](#pwa--offline-first-approach)
10. [Privacy & Security](#privacy--security)
11. [Installation & Local Development](#installation--local-development)
12. [Mobile Testing](#mobile-testing)
13. [Implementation Status](#implementation-status)
14. [Known Limitations](#known-limitations)
15. [Future Scope](#future-scope)
16. [Development Roadmap & Team Collaboration](#development-roadmap--team-collaboration)
17. [Troubleshooting](#troubleshooting)
18. [Tooling & Linter Notes](#tooling--linter-notes)

---

## Project Overview

Deaf and hard-of-hearing individuals frequently face communication barriers in clinics, public transport, workplaces, and everyday interactions, as well as safety risks when critical environmental sounds (such as doorbells, crying infants, fire alarms, or vehicle horns) go unnoticed.

**Sanket** addresses both challenges inside one lightweight, smartphone-first web app:

- **Two-way communication (Talk Mode):** Helps users express themselves via Indian Sign Language translation (once the ML model is connected), spoken Quick Phrases, or live Speech-to-Text captions from people around them.
- **Environmental awareness (Alert Mode):** Monitors local ambient sound and notifies users through high-contrast visual alerts, safe pulsing screen flashes, and device vibration where supported.
- **Offline-first & privacy-conscious:** The core application shell, Quick Phrases, settings, and local camera/audio capture work without relying on cloud servers, and raw camera/microphone streams stay on-device.

---

## Core Features & App Modes

### A. Talk Mode

Talk Mode groups three communication tools accessible from `src/pages/TalkMode/TalkModePage.tsx`:

1. **Sign to Speech (`src/pages/SignToSpeech/SignToSpeechPage.tsx`)**
   - **Implemented:** Camera permission handling (`getUserMedia`), live `<video>` preview, front/rear camera switching, local `<canvas>` frame extraction (`captureVideoFrame`), large predicted-text display, and Text-to-Speech (`window.speechSynthesis`) output.
   - **Demo / Pending ML:** Connects to `predictSign(frame)` in `src/services/signRecognition/signRecognitionService.ts`. Until the teammates' ISL hand-landmark/classification model is registered via `registerSignModelPredictor()`, live recognition is not fabricated; users can test the UI and TTS pipeline using labelled **Demo Mode** sample chips (`Hello`, `Thank You`, `Help`, `Water`, `Doctor`).
   - **Target ML Design:** Designed initially for a focused, reliable vocabulary of ISL signs using hand landmarks before expanding to broader sign sets.

2. **Speech to Text (`src/pages/SpeechToText/SpeechToTextPage.tsx`)**
   - **Implemented:** Microphone permission check, large Start/Stop Listening control, real-time interim and final captions in large high-contrast typography, Clear Captions action, and explicit error/status notices when the browser API is unsupported or offline.
   - **Platform Dependency:** Uses the browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`), which typically requires an active internet connection in Chrome/Edge unless an on-device language pack is available.

3. **Quick Phrases (`src/pages/QuickPhrases/QuickPhrasesPage.tsx`)**
   - **Implemented:** Data-driven grid (`src/data/phrases.ts`) of large accessible buttons for **Help**, **Doctor**, **Pain**, **Water**, **Medicine**, **Thank You**, **Yes**, and **No**.
   - Selecting any phrase displays it prominently on-screen (so it can be shown directly to someone nearby), speaks it using Text-to-Speech (when Voice Output is enabled in Settings) in the selected language (`en-IN`, `hi-IN`, or `en-US`), and provides light haptic feedback where vibration is enabled and supported.

### B. Alert Mode

Alert Mode (`src/pages/AlertMode/AlertModePage.tsx` and `src/pages/AlertDetected/AlertDetectedPage.tsx`) monitors surrounding audio for urgent cues.

- **Target Sound Categories (`src/data/soundCategories.ts`):**
  - **Doorbell** (`info` severity)
  - **Baby Cry** (`warning` severity)
  - **Vehicle Horn** (`warning` severity)
  - **Fire Alarm** (`emergency` severity)
- **Intended Workflow:**
  `Microphone input → sound detection/classification → confidence filtering → visual and vibration notification`
- **Implemented Today:**
  - Microphone permission check and local audio capture (`getUserMedia`) feeding a Web Audio `AudioContext` + `AnalyserNode` for a real-time ambient volume meter.
  - Per-sound category toggle switches persisted in `localStorage`.
  - Screen Wake Lock (`useWakeLock`) to keep the display awake while monitoring is active (where supported) plus clear guidance to keep the app open.
  - `AlertDetectedPage` with sound-specific icons, uppercase titles (e.g., `DOORBELL DETECTED`), severity badges and guidance text, emergency styling, pulsing visual flash (`FlashOverlay`), and pattern-based `navigator.vibrate` alerts.
  - **Demo Mode** test buttons (`Test Doorbell`, `Test Baby Cry`, `Test Fire Alarm`, `Test Vehicle Horn`) that invoke the `onDetect` callback so alert UI, flash, and vibration can be tested end-to-end.
- **Pending:** Automatic ML sound classification via `registerSoundClassifier()`. Background monitoring when the browser tab/PWA is closed or suspended is not supported by standard web APIs.

### C. Settings (`src/pages/Settings/SettingsPage.tsx`)

The implemented Settings screen includes only verified, working controls:

- **Communication & Alerts:**
  - **Language Preference:** `English (IN)` (`en-IN`), `हिन्दी` (`hi-IN`), `English (US)` (`en-US`) — used by Speech-to-Text and spoken Quick Phrases / Sign-to-Speech output.
  - **Voice Output** toggle — enables or mutes Speech Synthesis playback.
  - **Vibration Alerts** toggle — enables or disables `navigator.vibrate` feedback (with unsupported-browser notice when unavailable).
  - **Flash Screen Alerts** toggle — enables or disables the pulsing `FlashOverlay` on the Alert Detected screen.
- **Permissions:**
  - **Camera Access** status (`granted` / `denied` / `prompt` / `unsupported` / `unknown`) + **Check** button.
  - **Microphone Access** status + **Check** button.
- **Offline & Storage:**
  - Connection status badge (`Online` / `Offline`), cached file count from Cache Storage, **Install Sanket App** button (when `beforeinstallprompt` is available), and **Clear Cached Data & Reset Preferences** action.
- **About Sanket:**
  - App version (`1.0.0`), live connection status of the ISL Sign Model and Sound Alert Model (`Connected` vs `Demo Mode ready`), and on-device privacy statement.

---

## Application Flow

All nine screens are wired in `src/App.tsx` via `AppContext` (`src/context/AppContext.tsx`), which synchronizes screen state with URL hash routes (`#/splash`, `#/home`, etc.) and `hashchange` / browser history so mobile hardware/gesture Back navigation works within the app:

```text
1. Splash (#/splash)
   │  Auto-advances after 1.5s or via "Continue to Home"
   ▼
2. Home (#/home) ──────────────────────────────► 9. Settings (#/settings)
   ├──► 3. Talk Mode Hub (#/talk-mode)
   │       ├──► 4. Sign to Speech (#/sign-to-speech)
   │       ├──► 5. Speech to Text (#/speech-to-text)
   │       └──► 6. Quick Phrases (#/quick-phrases)
   │
   └──► 7. Alert Mode (#/alert-mode)
           │  On ML detection or Demo Mode trigger
           ▼
        8. Alert Detected (#/alert-detected)
           │  "Dismiss Alert" stops vibration & returns
           └──► Alert Mode (#/alert-mode)
```

| # | Screen | Hash Route | Purpose |
|---|--------|------------|---------|
| 1 | **Splash** | `#/splash` | Brand emblem, tagline *"Communication without barriers."*, loader, transition to Home |
| 2 | **Home** | `#/home` | Primary hub with Talk Mode card, Alert Mode card, Settings button, online/PWA badges |
| 3 | **Talk Mode** | `#/talk-mode` | Hub linking Sign to Speech, Speech to Text, and Quick Phrases |
| 4 | **Sign to Speech** | `#/sign-to-speech` | Camera preview, ISL sign prediction display, demo samples, and TTS speech output |
| 5 | **Speech to Text** | `#/speech-to-text` | Live microphone captions with large readable text and clear/permission controls |
| 6 | **Quick Phrases** | `#/quick-phrases` | 8 one-tap emergency/medical/daily phrases with screen banner and TTS output |
| 7 | **Alert Mode** | `#/alert-mode` | Live local mic level meter, Wake Lock, sound category toggles, and Demo Mode triggers |
| 8 | **Alert Detected** | `#/alert-detected` | High-visibility alert dialog with icon, uppercase title, flash overlay, vibration, and Dismiss |
| 9 | **Settings** | `#/settings` | Language, voice/vibration/flash toggles, permission checks, cache reset, About Sanket |

> **Media Safety:** Leaving `SignToSpeechPage`, `SpeechToTextPage`, or `AlertModePage` runs effect cleanup to stop camera tracks, speech recognition sessions, TTS utterances, and microphone/Web Audio streams immediately. Navigating directly to `#/alert-detected` without an active alert payload redirects safely back to `alert-mode`.

---

## Actual Project Structure

```text
sanket-frontend/
├── public/
│   ├── icons/
│   │   ├── apple-touch-icon.png           # 180x180 iOS home-screen icon
│   │   ├── icon-192.png                   # 192x192 PWA manifest icon
│   │   ├── icon-512.png                   # 512x512 PWA manifest icon
│   │   └── icon-maskable-512.png          # 512x512 maskable Android icon
│   ├── favicon.svg                        # Sanket SVG browser icon
│   ├── icons.svg                          # Template sprite asset from initial setup
│   ├── manifest.webmanifest               # PWA manifest (standalone, portrait, #124C50 theme)
│   └── sw.js                              # Service worker for app shell & runtime caching
├── src/
│   ├── assets/
│   │   ├── hero.png                       # Template asset from initial Vite setup
│   │   ├── react.svg                      # Template asset from initial Vite setup
│   │   └── vite.svg                       # Template asset from initial Vite setup
│   ├── components/
│   │   ├── alerts/
│   │   │   └── FlashOverlay.tsx           # Pulsing full-screen alert flash overlay
│   │   ├── buttons/
│   │   │   └── ActionButton.tsx           # Accessible >=48px button variants
│   │   ├── cards/
│   │   │   └── ModeCard.tsx               # Large touch-friendly navigation cards
│   │   ├── common/
│   │   │   ├── BrandLogo.tsx              # Sanket SVG emblem and wordmark
│   │   │   ├── Icon.tsx                   # Custom inline SVG icon set
│   │   │   ├── StatusBadge.tsx            # Semantic status pill with indicator dot
│   │   │   └── ToggleSwitch.tsx           # Accessible role="switch" control
│   │   ├── layout/
│   │   │   └── AppShell.tsx               # Safe-area container and offline status banner
│   │   └── navigation/
│   │       └── TopBar.tsx                 # Header with back button, title, and action slot
│   ├── context/
│   │   ├── appContextDef.ts               # React Context definition and value interface
│   │   └── AppContext.tsx                 # Hash routing, settings persistence, and alert state
│   ├── data/
│   │   ├── languages.ts                   # Supported locale definitions (en-IN, hi-IN, en-US)
│   │   ├── phrases.ts                     # Quick Phrases data and localized spoken strings
│   │   └── soundCategories.ts             # Sound alert definitions, severities, vibration patterns
│   ├── hooks/
│   │   ├── useApp.ts                      # Typed hook to consume AppContext
│   │   ├── useInstallPrompt.ts            # Handles beforeinstallprompt & standalone detection
│   │   ├── useOnlineStatus.ts             # Tracks navigator.onLine online/offline events
│   │   └── useWakeLock.ts                 # Manages Screen Wake Lock API during monitoring
│   ├── pages/
│   │   ├── AlertDetected/AlertDetectedPage.tsx
│   │   ├── AlertMode/AlertModePage.tsx
│   │   ├── Home/HomePage.tsx
│   │   ├── QuickPhrases/QuickPhrasesPage.tsx
│   │   ├── Settings/SettingsPage.tsx
│   │   ├── SignToSpeech/SignToSpeechPage.tsx
│   │   ├── SpeechToText/SpeechToTextPage.tsx
│   │   ├── Splash/SplashPage.tsx
│   │   └── TalkMode/TalkModePage.tsx
│   ├── services/
│   │   ├── camera/cameraService.ts        # getUserMedia video capture & ImageData extraction
│   │   ├── notifications/alertFeedbackService.ts # Vibration API wrappers
│   │   ├── offline/offlineService.ts      # localStorage settings, Cache API, SW registration
│   │   ├── permissions/permissionsService.ts # Permissions API queries & friendly error mapping
│   │   ├── signRecognition/signRecognitionService.ts # predictSign() contract & demo samples
│   │   ├── sound/soundAlertService.ts     # startListening/stopListening & Web Audio meter
│   │   ├── speech/speechRecognitionService.ts # Web Speech API recognition session wrapper
│   │   └── textToSpeech/ttsService.ts     # window.speechSynthesis wrapper & voice matching
│   ├── styles/
│   │   ├── tokens.css                     # Official palette, typography, spacing, safe-area vars
│   │   ├── global.css                     # Base reset, reduced-motion, animations, overflow guard
│   │   └── components.css                 # Component and screen-specific responsive styles
│   ├── types/
│   │   └── index.ts                       # Shared TypeScript interfaces and union types
│   ├── App.tsx                            # Root ScreenRouter wrapped in AppProvider
│   └── main.tsx                           # Entry point, CSS imports, and production SW register
├── .gitignore
├── .oxlintrc.json                         # Oxlint configuration (react, typescript, oxc)
├── index.html                             # HTML shell with viewport-fit=cover and manifest link
├── package.json                           # Scripts and React/Vite/TypeScript dependencies
├── package-lock.json
├── README.md                              # Project documentation
├── tsconfig.json                          # TypeScript project references
├── tsconfig.app.json                      # App TypeScript compiler options
├── tsconfig.node.json                     # Vite config TypeScript options
└── vite.config.ts                         # Vite React plugin & precache-manifest.json generator
```

---

## Technology Stack

### Current Dependencies (from `package.json`)

| Package | Version | Purpose |
|---------|---------|---------|
| `react` | `^19.3.1` | UI component framework |
| `react-dom` | `^19.3.1` | DOM rendering |
| `vite` | `^8.4.0` | Dev server and production bundler |
| `@vitejs/plugin-react` | `^6.3.0` | React Fast Refresh / Oxc transform |
| `typescript` | `~7.0.2` | Static type checking (`erasableSyntaxOnly`, `verbatimModuleSyntax`) |
| `oxlint` | `^1.94.0` | Fast linting with React, TypeScript, and Oxc rules |
| `@types/node`, `@types/react`, `@types/react-dom` | `^26.6.6`, `^19.3.0`, `^19.3.0` | Type definitions |

### Browser APIs & Styling Used Currently

- **Styling:** Plain modular CSS (`tokens.css`, `global.css`, `components.css`) using CSS custom properties (no Tailwind CSS or external UI component libraries).
- **Storage:** Browser `localStorage` (`sanket.settings.v1`) for user preferences and Cache Storage (`sanket-app-shell-v1`) for offline assets.
- **Media & Sensors:** `navigator.mediaDevices.getUserMedia`, `navigator.permissions.query`, Web Audio API (`AudioContext`, `AnalyserNode`), Screen Wake Lock API (`navigator.wakeLock`), and Vibration API (`navigator.vibrate`).
- **Speech APIs:** Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition` and `window.speechSynthesis`).

### Planned Future Integrations (Not Yet Installed)

- On-device ML inference runtime (e.g., MediaPipe Hands / TensorFlow.js / ONNX Runtime Web) for Indian Sign Language landmark extraction and classification.
- On-device environmental audio classification model for Alert Mode.

---

## Design System & Branding

All design tokens live in `src/styles/tokens.css`.

### Colour Palette

| Token | Hex | Usage |
|-------|-----|-------|
| Deep Teal (`--color-deep-teal`) | `#124C50` | Primary headers, primary buttons, brand gradient, high-contrast text |
| Teal (`--color-teal`) | `#168C88` | Secondary actions, borders, active switches, brand gradient |
| Coral (`--color-coral`) | `#FF806B` | Selective highlights, Speak CTA, Demo Mode badges, info alert accents |
| Background (`--color-bg`) | `#F4F8F7` | Soft low-glare app surface |
| Primary Text (`--color-text`) | `#243638` | Body copy |
| White (`--color-white`) | `#FFFFFF` | Card surfaces and text on dark teal controls |

**Semantic Colours:**
- Success (`--color-success`): `#21845A`
- Warning (`--color-warning`): `#E9A23B`
- Emergency (`--color-emergency`): `#C93636`

### Accessibility Principles Applied

- **Large touch targets:** Minimum `--touch-min: 48px` on buttons, header icon buttons, chips, selects, and switches; 92px+ height on Quick Phrase and Mode cards.
- **Mobile-first & safe-area ready:** Tested layout target from `360px` to `430px` portrait smartphones up to desktop (`--app-max-width: 560px`), `overflow-x: hidden`, and `env(safe-area-inset-*)` padding.
- **Readable typography & high contrast:** Responsive `clamp()` headings, `aria-live="polite"` caption and prediction regions, and visible `:focus-visible` Coral outlines.
- **Never colour alone:** Alerts combine large sound-specific icons, uppercase labels (`EMERGENCY ALERT`, `DOORBELL DETECTED`), descriptive guidance text, pulsing visual flashes, and vibration patterns.
- **Motion sensitivity:** Global `@media (prefers-reduced-motion: reduce)` support in `src/styles/global.css` and a low-frequency (`1.2s` cycle) flash animation.

---

## Feature Architecture

| Block | Intended End-to-End Pipeline | Status in Current Codebase |
|-------|------------------------------|----------------------------|
| **A — Sign Recognition** | Camera → Frame Processing → Hand Landmark Detection → Classification → Confidence Filtering → Text Output → Speech Output | Camera stream, `<canvas>` `ImageData` capture, `predictSign(frame)` interface, prediction UI, Demo samples, and TTS output are **implemented**. Hand landmark detection and ISL classification model are **pending**. |
| **B — Speech to Text** | Microphone → Speech Recognition → Text Processing → Large Caption Display | **Implemented** using browser `SpeechRecognition` / `webkitSpeechRecognition` with interim/final text handling, permission checks, and offline/unsupported notices. |
| **C — Sound Detection** | Microphone → Audio Processing → Sound Classification → Confidence Threshold → Alert Trigger → Visual/Vibration Feedback | Mic capture, `AnalyserNode` level meter, `startListening`/`stopListening` interface, Wake Lock, Demo triggers, `AlertDetectedPage`, `FlashOverlay`, and vibration feedback are **implemented**. ML sound classifier & confidence windowing are **pending**. |
| **D — Application Shell** | React UI → Navigation → PWA Installation → Offline Caching → Settings → Permissions | **Implemented** across `AppContext`, `AppShell`, `SettingsPage`, `offlineService.ts`, `manifest.webmanifest`, `sw.js`, and `vite.config.ts`. |

---

## Machine Learning Integration

The frontend isolates ML integration inside two service modules so ML teammates can plug in models without rewriting UI screens.

### 1. Sign Recognition Contract (`src/services/signRecognition/signRecognitionService.ts`)

```ts
export interface SignFrameInput {
  imageData?: ImageData;
  width: number;
  height: number;
  timestamp: number;
  demoLabel?: string;
}

export interface SignPrediction {
  label: string;
  confidence: number;
}

predictSign(frame: SignFrameInput): Promise<SignPrediction>
registerSignModelPredictor(predictor: SignModelPredictor | null): void
```

### 2. Sound Detection Contract (`src/services/sound/soundAlertService.ts`)

```ts
startListening(
  selectedSounds: SoundCategoryId[],
  onDetect: (event: SoundDetectionEvent) => void,
): Promise<void>

stopListening(): void

registerSoundClassifier(
  classifier: (
    analyser: AnalyserNode,
    sampleRate: number,
    selectedSounds: SoundCategoryId[],
    onDetect: SoundDetectionCallback,
  ) => () => void,
): void
```

### 3. Alert Trigger (`src/context/AppContext.tsx`)

The app context exposes `triggerAlert(alert: DetectedAlert)` (which stores metadata such as `soundId`, `alertTitle`, `severity`, `confidence`, `detectedAt`, `source`, and `guidance` before navigating to `#/alert-detected`), rather than a bare `triggerAlert(soundLabel)` string helper.

### ML Design Guidelines for Integration

- **Hand landmarks over raw pixels:** Prefer extracting hand keypoints (e.g., 21 landmarks per hand) before classification to improve robustness against lighting and background clutter.
- **Focused initial vocabulary:** Start with high-utility ISL signs (`Hello`, `Thank You`, `Help`, `Water`, `Doctor`, etc.) with high recall before expanding.
- **Confidence thresholds & smoothing:** Filter low-confidence predictions and smooth across consecutive frames to prevent flickering text or repeated TTS triggers.
- **Dataset diversity:** Train and validate across varied signers, skin tones, lighting conditions, and camera angles; two-handed and motion-based signs may require temporal/sequence models.
- **Sound windowing:** Apply confidence thresholds and multi-window confirmation before firing `onDetect` to minimize false alarms from brief ambient spikes.

---

## PWA & Offline-First Approach

- **Web App Manifest (`public/manifest.webmanifest`):** Configured with `display: "standalone"`, `orientation: "portrait"`, Deep Teal `#124C50` theme colour, `#F4F8F7` background colour, and generated PNG icons (`192x192`, `512x512`, and `512x512` maskable) in `public/icons/`.
- **Build-Time Precache Manifest (`vite.config.ts`):** A custom Vite plugin (`sanket-precache-manifest`) generates `dist/precache-manifest.json` on `npm run build` listing all emitted HTML, JS, CSS, SVG, and PNG files.
- **Service Worker (`public/sw.js`):** Registered in production builds (`import.meta.env.PROD` in `src/main.tsx`). Precaches the application shell and hashed assets, serves cached `index.html` for offline navigation requests, and caches same-origin static assets.
- **Online/Offline Awareness:** `useOnlineStatus` displays a live status badge on Home/Settings and an offline banner inside `AppShell`.

**Platform Constraints:**
- Browser `SpeechRecognition` typically requires an active internet connection.
- Camera and microphone APIs require a secure context (`https://` or `http://localhost`).
- Browsers suspend web audio/microphone capture when the app is closed or backgrounded; Alert Mode requires keeping Sanket open.

---

## Privacy & Security

- **Local-only media streams:** Camera frames (`captureVideoFrame`) and microphone audio (`AudioContext` + `AnalyserNode`) are processed in-browser and are never transmitted to any backend server by Sanket.
- **On-demand permissions:** Camera and microphone permissions are requested only when the user explicitly starts Camera, Listening, Monitoring, or runs a permission check in Settings.
- **Strict stream teardown:** All `MediaStreamTrack`s, `AudioContext`s, `SpeechRecognition` sessions, and Wake Locks are released on Stop or when leaving a mode.
- **No secrets in repository:** No API keys, tokens, or credentials exist in the project.

---

## Installation & Local Development

### Prerequisites

- **Node.js** (LTS recommended, compatible with Vite 8)
- **npm**

### Setup & Commands (verified against `package.json`)

```bash
# 1. Clone the repository and enter the project folder
git clone <your-repo-url>
cd sanket-frontend

# 2. Install dependencies
npm install

# 3. Start the Vite development server
npm run dev

# 4. Run Oxlint
npm run lint

# 5. Type-check and build for production
npm run build

# 6. Preview the production build locally (required to test Service Worker)
npm run preview
```

### Accessing on Another Device on the Same Wi-Fi Network

To expose the dev or preview server on your local network:

```bash
npx vite --host
# or for production preview:
npx vite preview --host
```

> **Note:** On phones accessing via a LAN IP (`http://192.168.x.x:5173`), browsers treat plain HTTP non-localhost origins as **insecure contexts**, which disables camera, microphone, and Service Worker registration. Use HTTPS (e.g., a local HTTPS tunnel/reverse proxy) or USB debugging port forwarding (`adb reverse`) when testing hardware APIs on Android.

---

## Mobile Testing

- **Responsive viewports:** Test in Chrome DevTools Device Mode at `360px`, `375px`, `390px`, `430px`, tablet, and desktop widths to confirm zero horizontal scrolling and accessible `>= 48px` tap targets.
- **PWA installation & offline testing:**
  1. Run `npm run build` followed by `npm run preview`.
  2. Open in Chrome/Edge on `http://localhost:4173` (or HTTPS on mobile).
  3. Verify `manifest.webmanifest` and `sw.js` in **DevTools → Application**.
  4. Toggle **Offline** in DevTools Network/Application and reload to verify cached shell navigation, Quick Phrases, and Settings.
  5. Test the **Install App** button on Home/Settings or the browser install prompt.
- **Hardware & platform differences:**
  - **Android Chrome:** Supports `getUserMedia`, `SpeechRecognition`, `speechSynthesis`, `navigator.vibrate`, Wake Lock, and PWA install prompts.
  - **iOS Safari:** `navigator.vibrate` is not supported; `SpeechRecognition` and Wake Lock support vary by iOS version; Alert Detected relies on visual flash and high-contrast alerts when vibration is unavailable.

---

## Implementation Status

| Feature / Area | Status | Notes |
|----------------|--------|-------|
| 9-screen React UI & hash routing | **Implemented** | All 9 screens (`Splash` through `Settings`) and Back navigation |
| Responsive Deep Teal & Coral design system | **Implemented** | `tokens.css`, `global.css`, `components.css`, safe-area handling |
| PWA manifest, PNG icons & Service Worker | **Implemented** | `manifest.webmanifest`, `sw.js`, `precache-manifest.json` |
| Settings persistence & cache clearing | **Implemented** | `localStorage` + Cache Storage management |
| Quick Phrases & Text-to-Speech | **Implemented** | 8 phrases, 3 language options (`en-IN`, `hi-IN`, `en-US`), `speechSynthesis` |
| Speech to Text | **Implemented** | Web Speech API captions + permission & offline/unsupported handling |
| Camera preview & local frame capture | **Implemented** | `getUserMedia` video + `ImageData` capture + automatic cleanup |
| Alert Mode mic meter, Wake Lock & Alert Detected UI | **Implemented** | Local `AnalyserNode` meter, `FlashOverlay`, `navigator.vibrate` |
| Sign to Speech ML inference | **UI/Demo Only** | `predictSign(frame)` contract ready; Demo Mode sample chips active |
| Environmental sound ML classification | **UI/Demo Only** | `startListening`/`stopListening` contract ready; Demo Mode alert buttons active |
| Trained ISL & Audio ML model weights | **Pending** | To be connected via `registerSignModelPredictor` & `registerSoundClassifier` |
| Expanded ISL, multi-language & native background alerts | **Planned for Future** | See Future Scope below |

---

## Known Limitations

- **No trained ML models bundled yet:** Sign recognition and sound classification currently operate in Demo Mode until ML models are registered.
- **Limited initial sign & sound scope:** Initial target vocabulary is small (5 demo ISL signs; 4 alert sound categories), and accurate real-world inference will require diverse training data.
- **Browser-dependent Speech-to-Text:** Relies on `SpeechRecognition` / `webkitSpeechRecognition`, which is unavailable in some browsers (e.g., Firefox) and usually requires internet access.
- **iOS vibration & background constraints:** Safari/iOS does not support `navigator.vibrate`, and web apps cannot reliably keep microphone monitoring active when closed or backgrounded.
- **Offline AI availability:** True offline Speech-to-Text and sign/sound inference depend on future client-side ML bundles and device capability.

---

## Future Scope

*The items below are future possibilities and are not yet implemented:*

- Expanded Indian Sign Language (ISL) vocabulary and sentence-level recognition.
- Improved recognition for two-handed and continuous motion-based signs.
- Deeper Hindi and regional Indian language UI and speech support.
- Additional environmental sound categories (e.g., knock, timer, siren, crying).
- Companion native Android wrapper/app for persistent background sound monitoring.
- Enhanced personalization (font-size presets, custom quick phrases, alert history).
- Smartwatch haptic/vibration alert forwarding.

---

## Development Roadmap & Team Collaboration

1. **Project foundation & application shell** — Vite + React + TypeScript setup, routing, design tokens, PWA manifest & Service Worker *(Complete)*.
2. **Talk Mode implementation** — Sign to Speech UI, Speech to Text captions, Quick Phrases, TTS *(Frontend complete; ML pending)*.
3. **Sign recognition integration** — Connect teammates' hand-landmark + ISL classifier model to `predictSign(frame)` via `registerSignModelPredictor()`.
4. **Sound detection & Alert Mode** — Connect teammates' audio classifier to `startListening(selectedSounds, onDetect)` via `registerSoundClassifier()`.
5. **Integration & testing** — End-to-end testing on Android devices over HTTPS for permissions, confidence thresholds, and false-alert tuning.
6. **Accessibility & performance improvements** — Screen-reader polish, latency optimization, and model quantization/caching.
7. **Final demonstration & documentation** — Final evaluation walkthrough and deployment.

---

## Troubleshooting

- **Dependency installation fails:** Ensure Node.js LTS and npm are installed, delete `node_modules` if corrupted, and re-run `npm install`.
- **Dev server not reachable from phone:** Run `npx vite --host`, ensure both devices are on the same Wi-Fi network, and allow the port through your OS firewall.
- **Camera or microphone blocked on LAN IP:** Browsers block `getUserMedia` on non-localhost HTTP origins. Use `http://localhost` via `adb reverse` (Android USB debugging) or serve over HTTPS.
- **Permission denied after clicking Block:** Open browser Site Settings (lock/tune icon in address bar), reset Camera/Microphone permissions to **Allow**, and reload.
- **PWA install prompt does not appear:** Ensure you are running a production build (`npm run build && npm run preview`) over `localhost` or HTTPS and that the app is not already installed.
- **Stale offline cache during testing:** Use **Settings → Clear Cached Data & Reset Preferences** or unregister the Service Worker in **DevTools → Application → Service Workers**.

---

## Tooling & Linter Notes

This project uses `@vitejs/plugin-react` (powered by [Oxc](https://oxc.rs)) and [Oxlint](https://oxc.rs/docs/guide/usage/linter/rules) configured in `.oxlintrc.json`.

### React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performance. To add it, see the [React Compiler installation documentation](https://react.dev/learn/react-compiler/installation).

### Expanding the Oxlint Configuration

To enable type-aware lint rules for stricter static analysis, install `tsrs` and update `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```
