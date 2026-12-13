# Sanket ASL Sign-to-Speech — Signing & Demo Instructions

Sanket recognizes **12 ASL demo words** (configured in [`backend/models/asl_onnx/demo_vocab.json`](backend/models/asl_onnx/demo_vocab.json)) and automatically combines them into English sentences and speech.

---

## 1. Active Words (12 Total)

`hello`, `thankyou`, `please`, `water`, `sick`, `mom`, `callonphone`, `go`, `home`, `where`, `finish`, `book`

Every segment is evaluated against only these 12 words, always picking the closest match among them.

---

## 2. Camera Setup & Timing Tips (Read This First)

Follow these exact timings from [`backend/sign_config.py`](backend/sign_config.py) for smooth recognition:

1. **Frame yourself properly:** Sit or stand so your **head, face, shoulders, chest, and both hands** are fully inside the camera view with good front lighting. MediaPipe uses your face and shoulder landmarks alongside your hands.
2. **Pause briefly after each word (`~0.35s – 0.4s`):** Make the sign clearly, then hold still for about **half a second** (or briefly drop your hand). That tells the segmenter (`WS_END_PAUSE_SEC = 0.35`) the sign finished so it commits the word right away.
3. **Chain words within `2.0` seconds:** To build a multi-word sentence, begin signing the next word within **`2.0 seconds`** of the previous word committing.
4. **Hold hands down/resting for `2.0` seconds to complete the sentence:** Once all words of your sentence are shown in **Raw Glosses**, lower your hands out of the signing zone and rest still for **`2.0 seconds`** (`SENTENCE_IDLE_TIMEOUT = 2.0`).
   - The app marks the sentence **`• Complete`**, cleans up grammar, speaks it aloud automatically (when **Auto-Speak On** is enabled), and clears the word buffer for your next sentence.
5. **Start the next sentence cleanly:** Wait for the **`• Complete`** badge before raising your hands for the next sentence.
6. **Avoid look-alike mix-ups:**
   - **`hello` vs `thankyou`:** Start `hello` at your **forehead/temple**; start `thankyou` directly on your **chin**.
   - **`mom` vs `water` vs `home`:** `mom` uses an **open 5-hand** (thumb touching chin); `water` uses a **3-finger "W"** (index touching chin); `home` uses **pinched fingertips** tapping mouth then upper cheek.
   - **`mom` vs `book`:** Keep `mom` clearly up at your **chin** with fingers spread wide; keep `book` at **chest level** with flat palms together opening outward.

---

## 3. How to Sign Each of the 12 Words

| Word | Handshape | Movement |
| :--- | :--- | :--- |
| **`hello`** | Flat open hand (fingers together) | Touch near your **forehead/temple** and wave/salute outward cleanly |
| **`thankyou`** | Flat open hand (fingers together) | Touch fingertips to your **chin** and move your hand straight forward toward the camera |
| **`please`** | Flat open palm | Place palm on the center of your **chest** and rub in 1–2 smooth circles |
| **`water`** | **"W"** hand (index, middle, ring fingers up; thumb + pinky down) | Tap your index finger gently against your **chin** 2 times |
| **`mom`** | Open **"5"** hand (all 5 fingers spread wide) | Tap your **thumb tip** on your **chin** 2 times |
| **`home`** | Pinched fingers (fingertips touching thumb) | Tap near the corner of your **mouth** once, then move back to tap your **upper cheek** near your ear |
| **`sick`** | Open hand with **middle finger bent slightly forward** | Touch middle fingertip to your **forehead** (and optionally the other middle finger near your chest/stomach) |
| **`callonphone`** | **"Y"** / phone hand (thumb + pinky out, middle 3 fingers closed) | Hold thumb near your ear and pinky near your mouth, tilt slightly forward/back |
| **`where`** | Single **index finger** pointing straight up | Hold at shoulder height and **wag left-and-right** smoothly |
| **`go`** | **Both index fingers** pointing forward | Start near chest/shoulders and arc both index fingers forward & slightly down together |
| **`finish`** | Both open **"5"** hands in front of chest, palms facing you | Sharply **flip/twist both wrists outward** so palms face away |
| **`book`** | Both flat palms pressed together ("prayer" hands) at chest | Keep pinky edges touching and **open palms up** like opening a book |

---

## 4. Sentences You Can Construct

| Signed Glosses (in order) | Output Sentence |
| :--- | :--- |
| `hello` + `thankyou` | `Hello, thank you.` |
| `please` + `water` *(or `water` + `please`)* | `Water, please.` |
| `mom` + `sick` | `Mom is sick.` |
| `sick` | `I am sick.` |
| `please` + `callonphone` + `mom` | `Please call mom.` |
| `please` + `callonphone` | `Please call.` |
| `callonphone` + `mom` | `Call mom.` |
| `where` + `go` | `Where are you going?` |
| `mom` + `go` + `home` | `Mom is going home.` |
| `go` + `home` | `I am going home.` |
| `finish` + `book` | `I finished a book.` |
| `finish` | `I am finished.` |
| `hello` | `Hello.` |
| `thankyou` | `Thank you.` |

---

## 5. Quick Start

```powershell
# Terminal 1 — Start backend server
python -m uvicorn server:app --app-dir backend --host 127.0.0.1 --port 8000

# Terminal 2 — Start frontend app
cd frontend
npm run dev
```

Open **`http://localhost:5173/`** -> **Talk Mode** -> **Sign to Speech** -> **Start Camera** -> **Start Recognition**.
