# Indian Sign Language (ISL) to Sentence Converter

Real-time, offline Indian Sign Language (ISL) to English sentence converter built with **MediaPipe Holistic**, **PyTorch (`ISLNet`: 1D-CNN + Bi-GRU + Attention)**, and **OpenCV**.

Supports **52 everyday ISL words** (trained on the AI4Bharat INCLUDE MediaPipe Holistic corpus) with automatic idle filtering so resting hands are ignored.

---

## Quick Start

From `C:\Users\User\Desktop\ISL`:

```powershell
.\.venv\Scripts\python.exe backend\run_camera.py
```

Or from `C:\Users\User\Desktop\ISL\backend`:

```powershell
..\.venv\Scripts\python.exe run_camera.py
```

*(If you have multiple cameras, pass `--camera 1`. To verify setup without opening a webcam, pass `--check`.)*

### WebSocket Sign Server (for Frontend Integration)

Install dependencies:

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

Start the FastAPI WebSocket server from `backend/`:

```powershell
cd backend
..\.venv\Scripts\python.exe -m uvicorn server:app --host 0.0.0.0 --port 8000
```

- Health check: `GET http://localhost:8000/health`
- WebSocket endpoint: `ws://localhost:8000/ws/sign` (accepts binary JPEG frames and returns `{state: "IDLE" | "SIGNING" | "PROCESSING", word?, confidence?, sentence?}`).

---

## How Hands-Free Mode Works

1. **`HANDS-FREE: IDLE`** — Waiting for your hand(s) to move. Resting or out-of-frame hands are ignored.
2. **`SIGNING`** — Automatically starts capturing as soon as your hand(s) begin signing.
3. **Auto-Word Add** — Pausing briefly (`~0.45s`) or lowering your hand(s) runs `ISLNet` on the gesture, adds the recognized word, and updates the **`Building:`** sentence live.
4. **Auto-Sentence Finish** — Resting for **`2.4s`** after your last word finalizes the full sentence into **`Sentence:`** and resets the active word buffer for the next sentence.

### Keyboard Controls

| Key | Action |
| :--- | :--- |
| `M` | Toggle `AUTO` (hands-free) / `MANUAL` mode |
| `SPACE` | Start / Stop recording a sign (in `MANUAL` mode) |
| `F` | Flip left/right camera input if `L` and `R` labels appear swapped |
| `Backspace` | Undo last detected word |
| `C` | Clear current words and sentence |
| `Q` or `Esc` | Quit |

---

## Supported Vocabulary (52 Words)

In addition to the internal `_idle_` class (for resting/no-sign frames), the model recognizes **52 everyday ISL words**:

### Greetings (8)
`hello`, `howareyou`, `thankyou`, `alright`, `goodmorning`, `goodafternoon`, `goodevening`, `goodnight`

### Pronouns (6)
`i`, `you`, `we`, `he`, `she`, `they`

### People & Helpers (10)
`friend`, `family`, `mother`, `father`, `brother`, `sister`, `child`, `doctor`, `teacher`, `police`

### Places (8)
`house`, `hospital`, `school`, `market`, `bank`, `office`, `restaurant`, `trainstation`

### Feelings & States (8)
`good`, `bad`, `happy`, `sad`, `sick`, `healthy`, `hot`, `cold`

### Time & Everyday Needs (12)
`today`, `tomorrow`, `yesterday`, `morning`, `night`, `time`, `medicine`, `money`, `telephone`, `bag`, `car`, `bus`

---

## Project Structure

```text
ISL/
├── .venv/                       # Python 3.12 virtual environment
└── backend/
    ├── run_camera.py            # Live webcam UI, hands-free gesture segmentation & HUD
    ├── recognizer.py            # ISLNet PyTorch model loader and inference wrapper
    ├── landmarks.py             # MediaPipe landmark normalization & active-frame trimming
    ├── sentence_builder.py      # Role-based offline ISL gloss-to-English sentence builder
    ├── train_isl_kaggle.ipynb   # Kaggle GPU training notebook for ISLNet
    ├── README.md                # Documentation and supported word list
    └── models/
        ├── isl_model.pt               # Trained 53-class PyTorch weights (52 words + _idle_)
        └── holistic_landmarker.task   # MediaPipe Holistic Landmarker model
```

---

## Adding More Words Later

1. Open [train_isl_kaggle.ipynb](train_isl_kaggle.ipynb) in Kaggle Notebooks and attach `swaptr/indian-sign-language-mediapipe-holistic-landmarks`.
2. Add words from the dataset to `TARGET_WORDS`.
3. Enable GPU, run all cells, and replace `models/isl_model.pt` with the newly exported checkpoint.
