"""Central tunable configuration constants for the live ASL recognition pipeline."""

from __future__ import annotations

import pathlib

# --- Active Recognizer Mode ---
MODE = "asl_onnx"

# --- Paths ---
BACKEND_DIR = pathlib.Path(__file__).resolve().parent
MODELS_DIR = BACKEND_DIR / "models"
HOLISTIC_MODEL_PATH = MODELS_DIR / "holistic_landmarker.task"
ASL_ONNX_DIR = MODELS_DIR / "asl_onnx"
ASL_ONNX_MODEL_PATH = ASL_ONNX_DIR / "asl-signs.onnx"
ASL_ONNX_LABELS_PATH = ASL_ONNX_DIR / "sign_to_prediction_index_map.json"
ASL_DAILY_WORDS_PATH = ASL_ONNX_DIR / "daily_use_words.json"
ASL_DEMO_VOCAB_PATH = ASL_ONNX_DIR / "demo_vocab.json"
GLOSS_MAP_PATH = ASL_ONNX_DIR / "gloss_map.json"
LOG_DIR = BACKEND_DIR / "logs"
WS_LOG_PATH = LOG_DIR / "ws_sign.log"
LANDMARK_LOG_DIR = LOG_DIR / "landmarks"

# --- MediaPipe Holistic Detection / Tracking Settings ---
MP_MIN_FACE_DET_CONF = 0.4
MP_MIN_POSE_DET_CONF = 0.5
MP_MIN_POSE_PRESENCE_CONF = 0.3
MP_MIN_HAND_LANDMARKS_CONF = 0.3

# --- Motion & Segmentation Timing (Real-Time Seconds + ~28-30 FPS Caps) ---
# Motion uses XY-only smoothed velocity (excludes noisy depth z).
MOTION_EMA_ALPHA = 0.5
WS_START_MOTION_THRESH = 0.045
WS_STOP_MOTION_THRESH = 0.032
WS_END_PAUSE_SEC = 0.35
WS_MAX_CAPTURE_SEC = 1.80
WS_MAX_CAPTURE_FRAMES = 75
WS_MIN_CAPTURE_FRAMES = 6
ASL_MIN_CAPTURE_FRAMES = 4
MIN_TRIMMED_FRAMES = 6
ASL_MIN_TRIMMED_FRAMES = 4
ACTIVE_HAND_Y_MAX = 0.70
ASL_ACTIVE_HAND_Y_MAX = 0.92
SENTENCE_IDLE_TIMEOUT = 2.0

# --- ASL ONNX Full-250 Thresholds & Mirroring ---
ASL_MIRROR_INPUT = False
ASL_MIN_COMMIT_CONF = 0.45
ASL_MIN_MARGIN = 0.12
ASL_CONSECUTIVE_MIN_CONF = 0.25
EXTENDED_AUTO_COMMIT = False

# --- Focused 12-Word Demo Mode ---
DEMO_MODE_ENABLED = True  # Restrict predictions strictly to the 12 words in demo_vocab.json
DEMO_MIN_VOCAB_MASS = 0.0  # 0.0 = never reject; always pick the closest word among demo words
DEMO_MIN_CONF = 0.35
DEMO_MIN_MARGIN = 0.10
DEMO_HIGH_CONF_OVERRIDE = 0.50
DEMO_CONSECUTIVE_MIN_CONF = 0.0

# --- Debug Logging & UI Overlay ---
DEBUG_OVERLAY = False
LOG_PER_FRAME = False
LOG_PREDICTIONS_TO_FILE = True
SAVE_LANDMARK_LOG = False
