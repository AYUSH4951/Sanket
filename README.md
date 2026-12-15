


<p align="center">
  <img src="frontend/public/sanket-logo.png" alt="Sanket Logo" width="160" />
</p>

<h1 align="center">Sanket</h1>

<p align="center">
  <strong>Offline-First Communication and Environmental Safety Assistant</strong>
</p>

<p align="center">
  An accessible communication platform designed to bridge the gap between deaf and hearing individuals.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/MediaPipe-0097A7?logo=google&logoColor=white" alt="MediaPipe" />
  <img src="https://img.shields.io/badge/ONNX_Runtime-005CED?logo=onnx&logoColor=white" alt="ONNX Runtime" />
  <img src="https://img.shields.io/badge/TensorFlow.js-FF6F00?logo=tensorflow&logoColor=white" alt="TensorFlow.js" />
</p>

---

## Overview

Sanket is an offline-first, two-way communication and environmental safety application designed for deaf and hard-of-hearing individuals.

It combines sign recognition, speech-to-text, text-to-speech, quick communication phrases, and real-time environmental sound detection in one accessible platform.

The application focuses on reducing communication barriers, improving environmental awareness, and providing essential functionality without continuous internet connectivity.

## Key Features

### Talk Mode

Enables communication between deaf and hearing individuals.

| Feature        | Description                                               |
| -------------- | --------------------------------------------------------- |
| Sign-to-Speech | Converts supported ASL signs into text and spoken output. |
| Speech-to-Text | Converts spoken language into text captions.              |
| Type to Speak  | Converts typed messages into voice output.                |
| Type to Reply  | Allows users to communicate through typed messages.       |
| Quick Phrases  | Provides emergency, medical, and everyday phrases.        |
| Custom Phrases | Allows users to save frequently used phrases.             |

**Sign Recognition Pipeline**

1. Captures webcam frames.
2. Extracts body, face, and hand landmarks using MediaPipe Holistic.
3. Processes landmarks through an ONNX-based recognition model.
4. Converts recognized signs into readable sentences.
5. Uses browser text-to-speech to produce voice output.

The current demonstration vocabulary supports 12 everyday words:

`hello`, `thankyou`, `please`, `water`, `sick`, `mom`, `callonphone`, `go`, `home`, `where`, `finish`, `book`.

### Alert Mode

Helps users become aware of important environmental sounds through visual and vibration-based notifications.

**Supported sound categories**

- Doorbell
- Baby Cry
- Vehicle Horn
- Fire Alarm

**Alert capabilities**

- On-device sound classification using TensorFlow\.js and YAMNet.
- RMS-based audio gating.
- Speech and music suppression.
- Multi-hit confirmation to reduce false alerts.
- Visual alert notifications.
- Vibration feedback.
- Flash overlay and Wake Lock support.

### Offline-First Functionality

Sanket is designed to provide essential functionality without continuous internet connectivity.

- Locally stored sound detection model.
- Locally stored sign recognition model and supporting assets.
- Offline quick phrases.
- Service Worker-based application asset caching.
- Local processing for supported recognition features.

Some browser-provided speech recognition capabilities may require internet connectivity and vary by browser and device.

---

## System Architecture

```mermaid
flowchart TD
    A[User Interface - React + TypeScript] --> B{Application Modes}

    B --> C[Talk Mode]
    B --> D[Alert Mode]

    C --> E[Sign Recognition]
    C --> F[Speech Recognition]
    C --> G[Quick Phrases and Text Input]

    E --> H[MediaPipe Holistic]
    H --> I[ONNX Runtime]
    I --> J[Sentence Builder]
    J --> K[Text-to-Speech]

    F --> L[Speech-to-Text]
    G --> K

    D --> M[Microphone Audio]
    M --> N[YAMNet - TensorFlow.js]
    N --> O[Sound Classification]
    O --> P[Alert Processing]
    P --> Q[Visual and Vibration Alerts]

    R[Service Worker and Local Assets] --> A
```

## Technology Stack

| Category                 | Technologies                                 |
| ------------------------ | -------------------------------------------- |
| Frontend                 | React 19, TypeScript, Vite                   |
| Styling                  | CSS                                          |
| Backend                  | Python, FastAPI                              |
| Real-Time Communication  | WebSocket                                    |
| Sign Recognition         | MediaPipe Holistic, ONNX Runtime             |
| Sound Detection          | TensorFlow\.js, YAMNet                       |
| Speech Features          | Web Speech API                               |
| Application Architecture | Progressive Web Application, Service Workers |
| Testing                  | Python Tests, Vitest                         |
| Version Control          | Git, GitHub                                  |

## Project Structure

```text
Sanket/
├── backend/
│   ├── server.py                      # FastAPI + WebSocket server (/health, /api/words, /ws/sign)
│   ├── asl_onnx_recognizer.py         # ONNX Runtime wrapper & 12-word probability normalization
│   ├── landmarks.py                   # MediaPipe Holistic helpers, motion & missing-hand fill
│   ├── sentence_builder.py            # Offline ASL gloss-to-English sentence builder
│   ├── sign_config.py                 # Central thresholds, timers, and demo configuration
│   ├── test_sentence_builder.py       # Sentence construction unit tests
│   ├── test_onnx_pipeline.py          # ONNX & commit rule verification
│   ├── requirements.txt               # Python dependencies
│   ├── README.md
│   └── models/
│       ├── holistic_landmarker.task
│       └── asl_onnx/
│           ├── asl-signs.onnx
│           ├── demo_vocab.json
│           ├── gloss_map.json
│           ├── daily_use_words.json
│           └── sign_to_prediction_index_map.json
├── frontend/
│   ├── public/                        # PWA manifest, Service Worker (sw.js), YAMNet weights
│   └── src/                           # React 19 UI pages, components, services, engine/, tests
├── docs/                              # Progress, interfaces, decisions, roadmap
├── AGENTS.md
├── CONTEXT.md
└── README.md
```

## Getting Started

### Prerequisites

- Python
- Node.js and npm
- Git
- A modern browser with camera and microphone support

### Clone the Repository

```bash
git clone https://github.com/AYUSH4951/Sanket.git
cd Sanket
```

### Backend Setup

Install dependencies:

```powershell
python -m pip install -r backend\requirements.txt
```

Start the FastAPI server:

```powershell
python -m uvicorn server:app --app-dir backend --host 127.0.0.1 --port 8000
```

**Backend endpoints**

| Endpoint     | Purpose                                 |
| ------------ | --------------------------------------- |
| `/health`    | Backend health check                    |
| `/api/words` | Returns supported sign vocabulary       |
| `/ws/sign`   | WebSocket endpoint for sign recognition |

### Frontend Setup

Open a separate terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the application:

```text
http://localhost:5173/
```

The Vite development server proxies backend API and WebSocket requests to the local FastAPI server.

Camera and microphone access generally require HTTPS or localhost.

---

## Testing

### Backend Tests

Run from the repository root:

```powershell
python backend\test_sentence_builder.py
python backend\test_onnx_pipeline.py
```

### Frontend Checks

Run from the `frontend` directory:

```powershell
npm run lint
npm test
npm run build
```

---

## Current Scope and Limitations

- Sign recognition currently supports a limited vocabulary of 12 demonstration words.
- The sign recognition pipeline uses an ASL-based model and is not a complete sign language translator.
- Sound detection currently focuses on four selected environmental sound categories.
- Background sound monitoring after the application is closed is not guaranteed because of browser and operating-system restrictions.
- Recognition accuracy can vary depending on lighting, camera quality, microphone quality, background noise, and device performance.

## Future Scope

- Expand the supported sign vocabulary.
- Add support for additional sign languages.
- Expand environmental sound categories.
- Improve multilingual communication.

## Privacy and Accessibility

Sanket is designed with privacy and accessibility as important considerations.

- Supports local processing for sign and environmental sound recognition.
- Uses locally stored model assets where applicable.
- Provides visual and vibration-based alert feedback.
- Aims to reduce dependence on continuous internet connectivity.

Camera and microphone permissions are required for features that use those devices.

## Model and Asset Attribution

The sign recognition model and associated label mappings are based on the Google Kaggle ASL Signs competition dataset (PopSign ASL).

Review the original dataset and competition terms before redistributing model weights or associated assets.

The environmental sound detection functionality uses YAMNet. Refer to the relevant TensorFlow documentation and model licensing information for attribution and usage requirements.

## Contributing

Contributions, suggestions, and improvements are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Test the changes locally.
5. Submit a pull request with a clear description.

Please review `AGENTS.md`, `CONTEXT.md`, and the documentation in `docs/` before making significant changes.

## License

The source code of Sanket is licensed under the MIT License.

See the [LICENSE](LICENSE) file for details.

Third-party models, datasets, and other assets may be subject to separate licenses and usage restrictions. Refer to their respective attribution and licensing information before using or redistributing them.


---

<p align="center">
  <strong>Sanket - Making communication more accessible and environmental awareness more inclusive</strong><br />
</p>
