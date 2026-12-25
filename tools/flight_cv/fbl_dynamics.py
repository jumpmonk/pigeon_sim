import math
import numpy as np
from quat_math import q_mul, q_norm, q_from_axis_angle, q_rotate_vec, shape_stick

G = 9.80665
RHO = 1.225
DEG_TO_RAD = math.pi / 180.0
RAD_TO_DEG = 180.0 / math.pi
MASS = 5.20
ROTOR_RADIUS = 0.795
BLADE_CHORD = 0.062
CL_ALPHA = 5.73
CD0 = 0.011
DISK_AREA = math.pi * ROTOR_RADIUS * ROTOR_RADIUS
SOLIDITY = (2.0 * BLADE_CHORD) / (math.pi * ROTOR_RADIUS)


class SimState:
    def __init__(self, rpm=2300.0, style=0.85, max_col_deg=14.0):
        self.rpm = float(rpm)
        self.style = float(style)
        self.max_col_deg = float(max_col_deg)
        self.pos = np.array((0.0, 18.0, 0.0), dtype=np.float64)
        self.vel = np.zeros(3, dtype=np.float64)
        self.omega = np.zeros(3, dtype=np.float64)
        self.q = np.array((1.0, 0.0, 0.0, 0.0), dtype=np.float64)
        self.servo_col = 0.0
        self.col_rate = 0.0
        self.induced_vel = 0.0

    def step(self, dt, sticks):
        s_col, s_yaw, s_pitch, s_roll = sticks.tolist()
        c_col = shape_stick(s_col, -8.0)
        c_yaw = shape_stick(s_yaw, 25.0)
        c_pitch = shape_stick(s_pitch, 32.0)
        c_roll = shape_stick(s_roll, 32.0)

        rpm_norm = max(0.45, min(1.10, self.rpm / 2250.0))
        auth = min(1.15, max(0.10, rpm_norm * rpm_norm))
        max_cyc = 490.0 * DEG_TO_RAD * rpm_norm
        max_yaw = 765.0 * DEG_TO_RAD * rpm_norm

        target_w = np.array((c_roll * max_cyc, c_yaw * max_yaw, -c_pitch * max_cyc))
        self.omega += (target_w - self.omega) * (36.0 + self.style * 44.0) * min(1.1, auth) * dt

        w_mag = float(np.linalg.norm(self.omega))
        if w_mag > 1e-6:
            ax = self.omega / w_mag
            self.q = q_norm(q_mul(self.q, q_from_axis_angle(ax.item(0), ax.item(1), ax.item(2), w_mag * dt)))

        prev_col = self.servo_col
        self.servo_col += (c_col - self.servo_col) * min(1.0, dt * (68.0 + self.style * 72.0))
        raw_rate = (self.servo_col - prev_col) / dt if dt > 0 else 0.0
        self.col_rate += (raw_rate - self.col_rate) * min(1.0, dt * 42.0)
        col_deg = self.servo_col * self.max_col_deg

        qw, qx, qy, qz = self.q.tolist()
        v_body = q_rotate_vec(np.array((qw, -qx, -qy, -qz)), self.vel)
        vx_b, vy_b, vz_b = v_body.tolist()
        edge_spd = math.hypot(vx_b, vz_b)
        airspeed = float(np.linalg.norm(self.vel))

        v_tip = max(6.0, ((self.rpm * 2.0 * math.pi) / 60.0) * ROTOR_RADIUS)
        rpm_ratio = self.rpm / 2200.0
        pitch_rad = col_deg * DEG_TO_RAD
        target_vi = (3.2 * rpm_ratio * math.sin(pitch_rad) * 2.2) / (1.0 + edge_spd / 12.0)
        self.induced_vel += (target_vi - self.induced_vel) * min(1.0, dt * 65.0)

        alpha = pitch_rad + math.atan2(-vy_b * 1.15 - self.induced_vel, v_tip * 0.75)
        stall_ex = max(0.0, abs(alpha * RAD_TO_DEG) - 16.5)
        eff_alpha = alpha if stall_ex <= 0 else math.copysign(16.5 * (1.0 - min(0.60, stall_ex * 0.042)) * DEG_TO_RAD, alpha)

        ct = (SOLIDITY * CL_ALPHA * eff_alpha) / 6.0
        trans_lift = 1.0 + 0.30 * (1.0 - math.exp(-edge_spd / 7.5))
        steady_t = 0.5 * RHO * DISK_AREA * (v_tip * v_tip) * (ct * 0.84) * trans_lift
        ff_cap = 11.0 + self.style * 18.0
        ff_t = (rpm_ratio * rpm_ratio) * max(-ff_cap, min(ff_cap, self.col_rate * (6.0 + self.style * 11.0)))

        h_phys = 0.25 * RHO * DISK_AREA * v_tip * SOLIDITY * CD0
        h_hover = 4.2 * (0.6 + self.style * 0.6) * rpm_ratio * math.exp(-airspeed / 4.5)
        h_coeff = h_phys + h_hover
        q_dyn = 0.5 * RHO * airspeed

        f_body = np.array((
            -vx_b * h_coeff - q_dyn * 0.020 * vx_b,
            (steady_t + ff_t) - q_dyn * 0.105 * vy_b,
            -vz_b * h_coeff - q_dyn * 0.055 * vz_b,
        ))
        self.vel += (q_rotate_vec(self.q, f_body) / MASS - np.array((0.0, G, 0.0))) * dt
        self.pos += self.vel * dt
        return col_deg
