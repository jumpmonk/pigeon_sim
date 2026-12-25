import math
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.optimize import least_squares
from scipy.sparse import lil_matrix
from fbl_dynamics import SimState, q_rotate_vec

def _solve_stage(observations, fixed_dt, knot_hz, init_p0, init_v0, seed_knots=None, max_nfev=45):
    t_obs = np.array(tuple(o["t"] for o in observations), dtype=np.float64)
    p_obs = np.array(tuple(o["pos"] for o in observations), dtype=np.float64)
    tilt_obs = np.array(tuple(o.get("tilt_rad", 0.0) for o in observations), dtype=np.float64)
    sign_obs = np.array(tuple(o.get("mast_sign", 1.0) for o in observations), dtype=np.float64)

    t_start, t_end = float(t_obs[0]), float(t_obs[-1])
    duration = max(0.25, t_end - t_start)
    n_knots = max(4, int(round(duration * knot_hz)) + 1)
    t_knots = np.linspace(t_start, t_end, n_knots)
    n_steps = max(10, int(round(duration / fixed_dt)))
    t_grid = np.linspace(t_start, t_end, n_steps)
    obs_indices = np.clip(np.round((t_obs - t_start) / fixed_dt).astype(int), 0, n_steps - 1)
    up_local = np.array((0.0, 1.0, 0.0), dtype=np.float64)

    def rollout(params):
        p0 = init_p0 + params[:3] * 6.0
        v0 = params[3:6] * 25.0
        knots = params[6:].reshape((n_knots, 4))
        splines = tuple(CubicSpline(t_knots, knots[:, c], bc_type="natural") for c in range(4))
        stick_seq = np.column_stack(tuple(np.clip(spl(t_grid), -1.0, 1.0) for spl in splines))

        sim = SimState()
        sim.pos, sim.vel = p0.copy(), v0.copy()
        traj = []
        for i in range(n_steps):
            col_deg = sim.step(fixed_dt, stick_seq[i])
            mast = q_rotate_vec(sim.q, up_local)
            traj.append({
                "t": round(float(t_grid[i]) - t_start, 5),
                "s": tuple(round(float(v), 4) for v in stick_seq[i].tolist()),
                "p": tuple(round(float(v), 3) for v in sim.pos.tolist()),
                "v": tuple(round(float(v), 3) for v in sim.vel.tolist()),
                "w": tuple(round(float(v), 4) for v in sim.omega.tolist()),
                "q": tuple(round(float(v), 5) for v in sim.q.tolist()),
                "m": tuple(round(float(v), 4) for v in mast.tolist()),
                "colDeg": round(float(col_deg), 2),
                "rpm": int(round(sim.rpm)),
                "up": 1 if float(mast[1]) >= 0 else 0,
                "gnd": 0, "hold": 0, "wind": 0,
            })
        return traj, knots, p0, v0

    eval_count = [0]
    def residuals(params):
        eval_count[0] += 1
        if eval_count[0] % 50 == 0:
            print(f"  [{knot_hz:.1f}Hz solver] rollout {eval_count[0]}...", flush=True)
        traj, knots, _, _ = rollout(params)
        sim_pos = np.array(tuple(traj[int(idx)]["p"] for idx in obs_indices.tolist()), dtype=np.float64)
        sim_mast = np.array(tuple(traj[int(idx)]["m"] for idx in obs_indices.tolist()), dtype=np.float64)
        sim_tilt = np.arctan2(-sim_mast[:, 0], np.maximum(0.15, np.abs(sim_mast[:, 1]))) * np.sign(sim_mast[:, 1])

        diff_xyz = sim_pos - p_obs
        diff_xyz[:, 2] *= 0.30
        tilt_err = (sim_tilt - tilt_obs) * 2.2
        sign_err = (sim_mast[:, 1] - sign_obs) * 1.4
        d2 = np.diff(knots, n=2, axis=0).ravel() * (0.35 if knot_hz < 5.0 else 0.14)
        return np.concatenate((diff_xyz.ravel(), tilt_err, sign_err, d2))

    n_params = 6 + n_knots * 4
    n_pos = len(obs_indices) * 3
    n_ang = len(obs_indices) * 2
    n_d2 = max(0, n_knots - 2) * 4
    sparsity = lil_matrix((n_pos + n_ang + n_d2, n_params), dtype=int)
    sparsity[:, :6] = 1
    for k in range(n_knots):
        earliest = float(t_knots[k]) - (duration / max(1, n_knots - 1)) * 1.5
        affected = np.where(t_obs >= earliest)[0]
        cols = slice(6 + k * 4, 6 + (k + 1) * 4)
        for oi in affected.tolist():
            sparsity[oi * 3 : (oi + 1) * 3, cols] = 1
            sparsity[n_pos + oi, cols] = 1
            sparsity[n_pos + len(obs_indices) + oi, cols] = 1
        if n_d2 > 0:
            sparsity[n_pos + n_ang :, cols] = 1

    x0 = np.zeros(n_params, dtype=np.float64)
    x0[3:6] = np.clip(init_v0 / 25.0, -0.9, 0.9)
    if seed_knots is not None:
        t_old = np.linspace(t_start, t_end, seed_knots.shape[0])
        for c in range(4):
            x0[6 + c :: 4] = np.clip(np.interp(t_knots, t_old, seed_knots[:, c]), -0.95, 0.95)
    else:
        vel_obs = np.gradient(p_obs, t_obs, axis=0)
        acc_obs = np.gradient(vel_obs, t_obs, axis=0)
        for k in range(n_knots):
            oi = int(np.argmin(np.abs(t_obs - t_knots[k])))
            ax, ay, az = acc_obs[oi]
            x0[6 + k * 4] = np.clip(0.14 + ay / 18.0, -0.85, 0.85)
            x0[6 + k * 4 + 1] = 0.08 * math.sin(k * 0.9)
            x0[6 + k * 4 + 2] = np.clip(ax / 14.0, -0.75, 0.75)
            x0[6 + k * 4 + 3] = np.clip(-az / 14.0, -0.75, 0.75)

    res = least_squares(
        residuals, x0, bounds=(-1.0, 1.0), jac_sparsity=sparsity.tocsr(),
        diff_step=1e-2, ftol=1e-3, xtol=1e-3, max_nfev=max_nfev, verbose=0
    )
    traj, best_knots, best_p0, best_v0 = rollout(res.x)
    rmse = float(np.sqrt(np.mean(res.fun[:n_pos] ** 2)))
    return traj, best_knots, best_p0, best_v0, rmse

def fit_physics_trajectory(observations, fixed_dt=1.0 / 240.0, knot_hz=9.0):
    if len(observations) < 4:
        raise ValueError("Need at least 4 visual observations to fit 240 Hz trajectory")
    p_obs = np.array(tuple(o["pos"] for o in observations), dtype=np.float64)
    t_obs = np.array(tuple(o["t"] for o in observations), dtype=np.float64)
    span_idx = min(3, len(p_obs) - 1)
    init_v0 = (p_obs[span_idx] - p_obs[0]) / max(0.05, float(t_obs[span_idx] - t_obs[0]))

    # Stage 1: Macro trajectory at 3.5 Hz
    _, coarse_knots, p0, v0, _ = _solve_stage(observations, fixed_dt, 3.5, p_obs[0], init_v0, None, max_nfev=35)
    # Stage 2: High-resolution 9.0 Hz snap & tic-toc refinement
    fine_traj, _, _, _, rmse = _solve_stage(observations, fixed_dt, knot_hz, p0, v0, coarse_knots, max_nfev=30)
    return fine_traj, rmse
