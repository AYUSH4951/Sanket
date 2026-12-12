# Models

This folder holds the MediaPipe landmarker and the trained sign-recognition
checkpoints used by `backend/run_camera.py`, `backend/recognizer.py` and
`backend/server.py`.

| File | Purpose |
| :--- | :--- |
| `holistic_landmarker.task` | MediaPipe Holistic Landmarker (face + pose + both hands). Not a sign classifier. |
| `isl_model.pt` | Shipped Indian Sign Language (ISL) classifier. Default for all scripts. |
| `isl_model_asl.pt` | American Sign Language (ASL) classifier produced by `backend/training_asl/train_asl_kaggle.ipynb`. |
| `labels_asl.json` | ASL label metadata that accompanies `isl_model_asl.pt` (class order, mappings, metrics). |

## Shared feature contract

Both sign checkpoints use the same pipeline as `backend/landmarks.py`:

- 173-D normalized Holistic frame (`normalize_frame`).
- 96 safe indices selected from the 173-D frame (`SEQUENCE_LEN = 24`).
- 96 selected features + 96 first-order deltas = **192-D model input**.
- `ISLNet` (1D-CNN + Bi-GRU + attention) architecture in `backend/recognizer.py`.

## ISL model (`isl_model.pt`)

- **53 classes**: internal `_idle_` + 52 everyday ISL words.
- Trained on the AI4Bharat INCLUDE MediaPipe Holistic corpus.
- `_idle_` lets the hands-free loop ignore resting hands.
- Default checkpoint, so `python run_camera.py`, `python recognizer.py` and the
  WebSocket server keep using ISL without extra flags.

## ASL model (`isl_model_asl.pt`)

- **250 classes** from Google's `asl-signs` dataset (`dataset = google-asl-signs`).
- **No `_idle_` class**; the hands-free `_idle_` filtering is simply inactive.
- Feature layout (`173 -> 96 -> 192`) and `SEQUENCE_LEN = 24` match the ISL model.
- Regenerate the checkpoint and labels by running
  `backend/training_asl/train_asl_kaggle.ipynb` on Kaggle, then copy
  `isl_model_asl.pt` and `labels_asl.json` here.
- Accuracy on the full dataset is **TBD** until the notebook is trained on the
  real `asl-signs` data rather than a smoke-test subset.

## Selecting a model

Defaults are unchanged; pass the flags only when you want ASL:

```powershell
# Live camera with the ASL model
python run_camera.py --model models/isl_model_asl.pt --labels models/labels_asl.json

# Inspect the ASL checkpoint
python recognizer.py --model models/isl_model_asl.pt --labels models/labels_asl.json --info
```

`--labels` is optional. When omitted, class names are read from the checkpoint.
When provided, the JSON must contain a non-empty `classes` list whose length
matches the checkpoint's output layer.

## Notes

- `backend/sentence_builder.py` is tuned for ISL gloss/word order. ASL words will
  be recognized but may not read naturally as sentences (TBD).
- Inference uses MediaPipe `>= 0.10` while the ASL notebook was trained with
  MediaPipe `0.9.0.1`; landmark coordinate drift is unmeasured (TBD).
