# PIGEON SIM — CV & 240 Hz FBL Flight Ingester (`tools/flight_cv/`)

Experimental offline computer-vision and physics-guided trajectory solver for converting RC 3D helicopter videos (or recorded sim flights) into 240 Hz PIGEON SIM telemetry JSONs (`out_flight.json`) with synchronized Picture-in-Picture (PiP) reference video playback.

---

## 1. Setup (Isolated Python Virtual Environment)

Everything in this directory stays isolated inside `tools/flight_cv/.venv`:

```bash
python3 -m venv tools/flight_cv/.venv
tools/flight_cv/.venv/bin/pip install -r tools/flight_cv/requirements.txt
tools/flight_cv/.venv/bin/pip install imageio-ffmpeg
```

Verify the end-to-end synthetic CV + 240 Hz FBL pipeline:

```bash
tools/flight_cv/.venv/bin/python tools/flight_cv/test_synthetic.py
```

---

## 2. Ingesting & Transcribing Videos

### Option A — Local Video File (Recommended, e.g., 120/240 fps Slow-Mo or 60 fps MP4/MOV)
```bash
tools/flight_cv/.venv/bin/python tools/flight_cv/ingest.py \
  --video /path/to/flight.mp4 \
  --start 12 \
  --seconds 10 \
  --out tools/flight_cv/out_flight.json
```

### Option B — YouTube Video ID
```bash
tools/flight_cv/.venv/bin/python tools/flight_cv/ingest.py \
  --id PQ6kYh36hus \
  --start 27 \
  --seconds 10 \
  --out tools/flight_cv/out_flight.json
```

**Outputs produced:**
1. `tools/flight_cv/out_flight.json` — 240 Hz trajectory (`p`, `v`, `w`, `q`, `m`, `colDeg`, `rpm`) and inferred Mode 2 stick commands (`s = [col, yaw, pitch, roll]`).
2. `tools/flight_cv/out_flight.mp4` — Trimmed H.264 clip (`-g 6` dense keyframes) ready for frame-locked PiP comparison in the browser.

*(Note: Full video downloads are cached in `tools/flight_cv/.cache/` so re-slicing different timestamps doesn't re-download from YouTube.)*

---

## 3. Replaying & Comparing in PIGEON SIM

1. Open PIGEON SIM and click **Replay JSON** in the top toolbar to select `tools/flight_cv/out_flight.json`.
2. Use the bottom **Replay Transport Bar** to **Play / Pause**, scrub the timeline slider, or switch playback speed (`1.0x`, `0.5x`, `0.25x`, `0.1x`).
3. Click **Video PiP** in the transport bar and select `tools/flight_cv/out_flight.mp4` to open the top-right reference video synced directly to the video's `currentTime` timecode.

---

## 4. Module Layout & Known Limitations

* `camera_stabilizer.py` — Sparse Lucas-Kanade optical flow + RANSAC affine stabilization to remove cameraman pan/zoom.
* `cv_tracker.py` — Foreground airframe silhouette + HSV canopy-vs-rotor separation to estimate 3D position, rotor-disc tilt, and upright/inverted orientation.
* `fbl_dynamics.py` & `quat_math.py` — Python port of PIGEON SIM's 240 Hz 6-DOF FBL physics solver.
* `inverse_fbl.py` — Coarse-to-fine (`3.5 Hz` → `9.0 Hz` cubic spline knots) `scipy.optimize.least_squares` trajectory & stick optimizer with causal Jacobian sparsity.

**Current Limitations (Experimental):**
* **Frame-Rate Aliasing:** Standard 30–60 fps YouTube footage blurs rapid `500–800 °/s` snaps and tic-tocs; high-framerate (`120/240 fps`) local clips or native PIGEON SIM recordings (`[V]` key) provide much cleaner kinematic vocabulary.
* **Monocular Depth (`Z`):** Single-camera apparent rotor diameter has higher depth noise than lateral `X/Y` image coordinates.
