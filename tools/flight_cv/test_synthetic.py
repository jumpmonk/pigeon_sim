#!/usr/bin/env python3
import math
import tempfile
from pathlib import Path
import cv2
import numpy as np

from fbl_dynamics import SimState, q_rotate_vec
from ingest import ingest_video


def render_synthetic_flight_video(video_path, fps=60.0, duration=3.0):
    w, h = 960, 540
    writer = cv2.VideoWriter(str(video_path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (w, h))

    bg = np.full((h * 2, w * 2, 3), (45, 58, 42), dtype=np.uint8)
    rng = np.random.default_rng(42)
    for _ in range(450):
        px = int(rng.integers(0, w * 2))
        py = int(rng.integers(0, h * 2))
        rad = int(rng.integers(6, 26))
        col = (int(rng.integers(30, 95)), int(rng.integers(55, 130)), int(rng.integers(35, 90)))
        cv2.circle(bg, (px, py), rad, col, -1)

    sim = SimState()
    dt = 1.0 / 240.0
    total_frames = int(fps * duration)
    focal = w * 0.95
    up_local = np.array((0.0, 1.0, 0.0), dtype=np.float64)

    for f in range(total_frames):
        t = f / fps
        for _ in range(4):
            sticks = np.array((
                0.35 + 0.25 * math.sin(t * 2.4),
                0.15 * math.cos(t * 1.8),
                0.28 if t < 0.35 else -0.10 * math.sin(t * 2.0),
                0.20 * math.sin(t * 2.2),
            ), dtype=np.float64)
            sim.step(dt, sticks)

        px_w, py_w, pz_w = sim.pos.tolist()
        depth = 22.0 + pz_w
        raw_px = (px_w / depth) * focal
        raw_py = -((py_w - 14.0) / depth) * focal
        cam_pan_x = -raw_px * 0.75
        cam_pan_y = -raw_py * 0.75
        ox = int(max(0, min(w, w * 0.5 - cam_pan_x)))
        oy = int(max(0, min(h, h * 0.5 - cam_pan_y)))
        frame = bg[oy : oy + h, ox : ox + w].copy()

        cx = int(w * 0.5 + raw_px + cam_pan_x)
        cy = int(h * 0.5 + raw_py + cam_pan_y)
        span_px = int((1.59 * focal) / max(8.0, depth))

        mast = q_rotate_vec(sim.q, up_local)
        mx, my, _ = mast.tolist()
        minor_px = max(6, int(span_px * max(0.18, abs(my) + 0.22)))
        angle_deg = math.degrees(math.atan2(-mx, my))

        cv2.ellipse(frame, (cx, cy), (max(8, span_px // 2), max(4, minor_px // 2)), angle_deg, 0, 360, (235, 242, 250), -1)
        cv2.circle(frame, (cx, cy + 4), max(4, span_px // 8), (20, 95, 255), -1)
        frame = cv2.GaussianBlur(frame, (3, 3), 0.8)
        writer.write(frame)

    writer.release()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        vid_path = Path(tmp) / "synthetic_3d.mp4"
        out_json = Path(tmp) / "recovered.json"
        render_synthetic_flight_video(vid_path)
        payload = ingest_video(vid_path, out_json, max_seconds=3.0, source_label="synthetic_test")
        rmse = payload["meta"]["fitRmseMeters"]
        n_steps = len(payload["frames"])
        print(f"Synthetic CV+FBL test passed: {n_steps} frames recovered @ 240 Hz | 3D Fit RMSE = {rmse:.3f} m")
        assert n_steps >= 650, f"Expected >= 650 steps, got {n_steps}"
        assert rmse < 1.25, f"Expected RMSE < 1.25 m, got {rmse}"
