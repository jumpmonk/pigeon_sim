import math
import numpy as np


def q_mul(a, b):
    aw, ax, ay, az = a.tolist()
    bw, bx, by, bz = b.tolist()
    return np.array((
        aw * bw - ax * bx - ay * by - az * bz,
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
    ), dtype=np.float64)


def q_norm(q):
    n = float(np.linalg.norm(q))
    return q / n if n > 1e-12 else np.array((1.0, 0.0, 0.0, 0.0), dtype=np.float64)


def q_from_axis_angle(ax, ay, az, rad):
    h = rad * 0.5
    s = math.sin(h)
    return np.array((math.cos(h), ax * s, ay * s, az * s), dtype=np.float64)


def q_rotate_vec(q, v):
    w, x, y, z = q.tolist()
    vx, vy, vz = v.tolist()
    tx = 2.0 * (y * vz - z * vy)
    ty = 2.0 * (z * vx - x * vz)
    tz = 2.0 * (x * vy - y * vx)
    return np.array((
        vx + w * tx + (y * tz - z * ty),
        vy + w * ty + (z * tx - x * tz),
        vz + w * tz + (x * ty - y * tx),
    ), dtype=np.float64)


def shape_stick(raw_val, expo_pct=0.0):
    expo = max(-0.45, min(0.85, expo_pct / 100.0))
    mag = min(1.0, max(0.0, abs(raw_val)))
    shaped = mag * (1.0 - expo) + (mag ** 3) * expo
    return math.copysign(shaped, raw_val)
