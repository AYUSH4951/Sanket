# Dataset Audit — `isl-dataset-ayesha`

Read-only audit of the external dataset at `..\isl-dataset-ayesha` (upstream
`https://github.com/ayesha-hannure/Indian-Sign-Language-dataset`), checked against the
current 53-class word model (`backend/README.md`, `docs/DECISIONS.md`).

- Audit date: 2026-12-13
- Upstream `main` HEAD: `16f420f` ("Update README.md", 2020-12-14)
- Method: read the two committed ZIPs directly with Python `zipfile` (no extraction into the repo),
  parsed JPEG/PNG headers for dimensions, read CSV headers/rows/label counts. No files were modified.
- Limitation: sample images were not visually inspected (no image input in this session), so
  image *content* statements below rely on the upstream README and file statistics.

## Verdict (TL;DR)

| Question | Answer |
|---|---|
| What is it? | **Static 100×100 colour hand images** of the **26 ISL fingerspelling letters** (`a`–`z`) |
| Classes | **26** (`a`–`z`), balanced |
| Samples | **12,637** images total, **486 per class** (`j` has 487) |
| `hello` / `bye` | **Absent** as word classes. Only the letters `h`,`e`,`l`,`o` and `b`,`y`,`e` exist |
| Overlap with our 53 classes | **0 true word matches**; 1 misleading string collision (`i` = letter *I*, not pronoun "I") |
| Video fps | **N/A — no video at all**; each sample is one static frame |
| Resolution | **100×100** for 12,581 files; 56 outliers (see §6) |
| License | **Apache-2.0** text, but the copyright-holder line is left as a placeholder |
| Words vs alphabet/static? | **Alphabet / static images** — not word signs, not temporal sequences |

**Bottom line:** this dataset cannot train or extend the current 53-class word model. It has no
word classes, no `hello`/`bye`, no `_idle_`, and no landmark/time-series data. Using it would mean
adding a *fingerspelling* capability (image classifier or images → MediaPipe → synthetic sequence),
which is a new product scope and is **not approved** in `CONTEXT.md`.

## 1. File formats

The repository root contains two Git-LFS-tracked ZIPs (the Git blobs are 134-byte LFS pointers;
the working tree has the real data), plus `README.md`, `LICENSE`, `.gitattributes`.

`dataset_ISL.zip` — 12,637 image entries, 120.7 MB:

| Actual format | Size | Count | Notes |
|---|---|---|---|
| JPEG baseline (SOF0) | 100×100, 3-channel | 11,732 | dominant format |
| JPEG progressive (SOF2) | 100×100, 3-channel | 465 | |
| PNG (colour type 6, RGBA) | 100×100 | 384 | **misnamed `.jpg`** (all in `k/` = 186, `l/` = 198) |
| JPEG baseline | 320×378 … 1836×2314 | 53 | resolution outliers |
| JPEG progressive | 579×538 / 579×655 / 729×1296 | 3 | outliers |

- Every entry uses a `.jpg` extension, but **384 are PNGs with a `.jpg` name**.
- No videos, GIFs, archives, depth maps, or landmark files inside the dataset ZIP.
- 13 exact duplicate pairs exist (12,624 unique MD5s of 12,637 files).

`csv_ISL.zip` — 2 CSV files, ~470 MB uncompressed:

- `train_ISL.csv`: 10,114 rows, header `Labels,pixel0…pixel9999`
- `test_ISL.csv`: 2,522 rows, same header
- 10,000 pixel columns ⇒ a flattened **100×100 single-channel** image (values are float-looking
  pixel intensities, e.g. row `Q`: min 23, max 208). This is **not** a direct flattening of the
  current 3-/4-channel 100×100 files, so the CSV appears to derive from a different (greyscale)
  version of the images — exact provenance **TBD**.
- 80/20 split, perfectly balanced: 389 train + 97 test per letter; total 12,636 rows
  (one fewer than the 12,637 images, consistent with the extra `j` file).
- No filename column, so CSV rows cannot be mapped back to specific image files.

## 2. Folder / label structure

```text
dataset_ISL.zip
├── a/A1.jpg … A486.jpg
├── b/B1.jpg … B486.jpg
├── …
├── j/J1.jpg … J487.jpg        # one extra file
└── z/Z1.jpg … Z486.jpg
```

- One flat directory per class, named with the **lowercase** letter (`a`…`z`).
- Filenames use the **uppercase** letter plus a 1-based index (`A1.jpg`).
- Label = parent folder name only. There is no metadata, manifest, or label CSV inside the image ZIP.
- Numbering is contiguous (`1..486`, `j` `1..487`) with no gaps or duplicate numbers.
- No `train/`/`val/` directories; the only split is the CSV pair described above.

## 3. Classes and samples per class

- Classes: **26** — `a, b, c, d, e, f, g, h, i, j, k, l, m, n, o, p, q, r, s, t, u, v, w, x, y, z`.
- Samples: **486 per class**, except `j` = **487**. Total **12,637**.
- The upstream README claims "12,700 strong" and "486 per class"; the real file count is 12,637
  (26 × 486 = 12,636, plus one redundant `j` image).
- README also says the 486 are "processed and augmented"; the directory layout offers no
  original/augmented distinction, so augmentation provenance is **TBD**.

## 4. Does `hello` / `bye` exist?

No.

- No file, folder, or CSV label contains `hello`, `bye`, `hi`, `namaste`, `thank`, etc.
- `hello` would require the whole word as one sign class; only the letters `h`, `e`, `l`, `o` exist.
- `bye` likewise only exists as the letters `b`, `y`, `e`.
- There is also no `_idle_` / rest / no-sign class.

## 5. Overlap with our 53 classes

Our model's classes (`backend/README.md`): 52 everyday ISL **words** + internal `_idle_`.

- **Word-level overlap: 0 / 52.** None of `hello`, `howareyou`, `thankyou`, `alright`,
  `goodmorning`… `bus` appear in this dataset.
- **String collision: 1** — dataset class `i` is the *letter I*; our class `i` is the *pronoun
  "I"* (a dynamic word sign). Same name, different meaning — do **not** merge them.
- Dataset has no `_idle_` equivalent.
- All other 25 letter classes are outside our vocabulary.

## 6. Video fps / resolution

- **FPS: not applicable.** There is no video and no frame sequence; each sample is a single still
  image (`frames/sample = 1`).
- **Resolution:** 12,581 files are **100×100**. 56 files are larger, mostly originals that were
  never resized:

| Resolution | Files |
|---|---|
| 100×100 | 12,581 |
| 320×378 | 10 (`i/`) |
| 729×1296 | 9 (`q/`) |
| 768×1024 | 9 (`r/`) |
| 579×538 | 8 (`t/`) |
| 360×480 | 8 (`u/`) |
| 579×655 | 3 (`m/`) |
| 1825×2314 | 3 (`m/`) |
| 708×617 | 3 (`n/`) |
| 1836×2032 | 3 (`n/`) |

- Colour, not greyscale: sampled pixels are RGB/24bpp (or RGBA/32bpp for the PNGs), with varied
  backgrounds. File sizes are ~6–12 KB per 100×100 image, i.e. small, heavily compressed inputs.

## 7. License

- `LICENSE` is the standard **Apache License 2.0** text (11,357 bytes in Git).
- The appendix still has the placeholder `Copyright [yyyy] [name of copyright owner]` — **no
  copyright holder is named** in the license file itself.
- The README credits Leela Surya Teja Mangamuri and collaborators (Esha Gavali, Shivani Kamtikar,
  Urvi Lendhe) and states the data was largely self-generated.
- Apache-2.0 permits reuse/redistribution with attribution + license/notice retention, but given
  the unnamed copyright holder, confirm attribution wording with the project owner before shipping
  any derived model or dataset snapshot. **TBD: exact attribution/notice text.**
- `.gitattributes` is a copy-pasted Unity + Git-LFS template; it LFS-tracks `*.jpg`, `*.png`,
  `*.mp4`, `*.zip`, etc.

## 8. Words or alphabet / static?

**Alphabet, static.** It is a *fingerspelling image-classification* dataset: 26 single letters,
one still image per sample, no motion, no temporal ordering, no pose/hand landmarks. It is not a
word-level or continuous-sign dataset, and it does not resemble our 24-frame × 173-D
MediaPipe Holistic sequence pipeline (`backend/landmarks.py`, `backend/train_isl_kaggle.ipynb`).

## 9. Suitability for Sanket (implications)

- **Cannot** be dropped into `TARGET_WORDS` in `backend/train_isl_kaggle.ipynb`: the notebook
  expects Parquet landmark sequences (`keypoints/<word>/*.parquet`), not images.
- **Cannot** supply `hello`/`bye` or any of the 52 word classes.
- To use it at all you would need one of (both are new scope, not approved):
  1. an image classifier for A–Z fingerspelling, or
  2. an images → MediaPipe Holistic → landmark-sequence conversion, with each static letter
     repeated/interpolated to 24 frames. Static repeats carry no velocity signal, which is exactly
     what distinguishes our dynamic words, so letter signs would be weak/ambiguous inputs.
- If the product later needs fingerspelling (e.g. spelling `hello`/`bye` letter by letter), this
  dataset is a reasonable starting point at 100×100 — but source images are small/low-detail and
  need cleaning (§10).

## 10. Data quality issues found

1. 384 PNG files are stored with a `.jpg` extension.
2. 56 images are not 100×100 (unresized originals).
3. Mixed JPEG baseline/progressive and colour types (24bpp RGB vs 32bpp RGBA).
4. 13 exact duplicate image pairs.
5. Upstream README image count (12,700) and "486 per class" do not match reality (12,637; `j`=487).
6. CSV has 12,636 rows (one fewer than images), no filename/key column, and a 10,000-pixel
   (single-channel) shape that does not match the current 3-/4-channel files.
7. No explicit train/val manifest for the images, and no `_idle_`/background class.
8. Apache-2.0 copyright holder left blank.
9. Folder names lowercase, filenames uppercase — case-insensitive on Windows, a portability trap
   on Linux tooling.

## 11. Open questions (TBD)

- Provenance of the CSV pixel data vs the current image files (greyscale conversion? older snapshot?).
- Which files are originals vs augmented, and what augmentation was applied.
- Whether the unnamed Apache-2.0 copyright holder intends a specific attribution notice.
- Whether fingerspelling (A–Z) is in product scope — **not approved**; if it is, a separate
  decision record in `docs/DECISIONS.md` is required.

## Appendix — how this was measured

Pure-Python, read-only checks against the ZIPs:

- entry listing / counts / extensions via `zipfile.ZipFile.namelist()`;
- duplicate detection via MD5 of every entry;
- format + dimensions via PNG `IHDR` and JPEG SOF marker parsing (SOF0/SOF2);
- CSV shape/labels via streaming `csv.reader` over `train_ISL.csv` / `test_ISL.csv`;
- Git provenance via `git log`, `git ls-tree`, `git remote -v` in the dataset repo.
