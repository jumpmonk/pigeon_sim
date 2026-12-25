import math
import cv2
import numpy as np
from camera_stabilizer import CameraStabilizer

def _detect_airframe(diff_gray, frame_bgr, pred_x, pred_y, initialized):
    h, w = diff_gray.shape
    blur = cv2.GaussianBlur(diff_gray, (5, 5), 0)
    _, mask = cv2.threshold(blur, 20, 255, cv2.THRESH_BINARY)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    best_obs = None
    best_score = -1e9
    for cnt in contours:
        area = cv2.contourArea(cnt)
        if area < 30 or area > (w * h * 0.25):
            continue
        bx, by, bw, bh = cv2.boundingRect(cnt)
        cx, cy = bx + bw * 0.5, by + bh * 0.5
        pen = math.hypot(cx - pred_x, cy - pred_y) if initialized else 0.0
        score = area - pen * 3.0
        if score > best_score:
            best_score = score
            major_px = float(max(bw, bh))
            tilt_rad = 0.0
            if len(cnt) >= 5:
                _, (ma, major_axis), angle_deg = cv2.fitEllipse(cnt)
                major_px = float(max(ma, major_axis))
                tilt_rad = math.radians(angle_deg - 90.0)

            # Separate high-saturation canopy from bright rotor disc to infer upright (+1) vs inverted (-1)
            pad = 6
            x0, y0 = max(0, bx - pad), max(0, by - pad)
            x1, y1 = min(w, bx + bw + pad), min(h, by + bh + pad)
            crop_hsv = cv2.cvtColor(frame_bgr[y0:y1, x0:x1], cv2.COLOR_BGR2HSV)
            sat = crop_hsv[:, :, 1].astype(np.float32)
            val = crop_hsv[:, :, 2].astype(np.float32)
            mast_sign = 1.0
            if sat.size > 0 and float(sat.max()) > 70.0:
                yy, xx = np.mgrid[0:sat.shape[0], 0:sat.shape[1]]
                canopy_w = np.maximum(0.0, sat - 65.0)
                disc_w = np.maximum(0.0, val - 175.0) * (1.0 - np.minimum(1.0, sat / 180.0))
                if float(canopy_w.sum()) > 10.0 and float(disc_w.sum()) > 10.0:
                    cy_canopy = float((yy * canopy_w).sum() / canopy_w.sum())
                    cy_disc = float((yy * disc_w).sum() / disc_w.sum())
                    # In image coords (+Y down), disc above canopy (cy_disc < cy_canopy) = upright (+1)
                    mast_sign = 1.0 if (cy_disc - cy_canopy) <= 0.0 else -1.0

            best_obs = (cx, cy, major_px, tilt_rad, mast_sign)
    return best_obs

def extract_visual_observations(video_path, max_seconds=12.0, start_seconds=0.0):
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise RuntimeError(f"Could not open video: {video_path}")

    fps = cap.get(cv2.CAP_PROP_FPS) or 60.0
    if start_seconds > 0:
        cap.set(cv2.CAP_PROP_POS_MSEC, start_seconds * 1000.0)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    stab = CameraStabilizer(width, height)

    last_cx, last_cy = width * 0.5, height * 0.5
    vx_px, vy_px = 0.0, 0.0
    smooth_span = 0.0
    smooth_mast_sign = 1.0
    initialized = False
    observations = []

    for frame_idx in range(int(fps * max_seconds)):
        ret, frame_bgr = cap.read()
        if not ret:
            break
        gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY)
        prev_stab = stab.step(gray)
        if frame_idx == 0:
            continue

        obs = _detect_airframe(
            cv2.absdiff(gray, prev_stab), frame_bgr,
            last_cx + vx_px, last_cy + vy_px, initialized
        )
        if obs is not None:
            cx, cy, major_px, tilt_rad, mast_sign = obs
            if initialized:
                vx_px = 0.6 * vx_px + 0.4 * (cx - last_cx)
                vy_px = 0.6 * vy_px + 0.4 * (cy - last_cy)
                smooth_span = 0.85 * smooth_span + 0.15 * major_px
                smooth_mast_sign = 0.72 * smooth_mast_sign + 0.28 * mast_sign
            else:
                smooth_span = major_px
                smooth_mast_sign = mast_sign
            last_cx, last_cy = cx, cy
            initialized = True

            focal_px = width * 0.95 * stab.cam_scale
            depth_m = max(6.0, min(95.0, (1.59 * focal_px) / max(12.0, smooth_span - 4.0)))
            wx = ((cx - stab.cam_tx - width * 0.5) / focal_px) * depth_m
            wy = 14.0 + (-(cy - stab.cam_ty - height * 0.5) / focal_px) * depth_m
            wz = depth_m - 22.0
            observations.append({
                "t": frame_idx / fps,
                "pos": np.array((wx, wy, wz), dtype=np.float64),
                "tilt_rad": tilt_rad,
                "mast_sign": 1.0 if smooth_mast_sign >= 0 else -1.0,
            })

    cap.release()
    return {"fps": fps, "observations": observations}
