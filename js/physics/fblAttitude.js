import { Q } from '../core/math.js';

const DEG_TO_RAD = Math.PI / 180;

export class FblAttitude {
  constructor() {
    this.reset();
  }

  reset() {
    this.wx = 0;
    this.wy = 0;
    this.wz = 0;
    this.yawHoldErr = 0;
  }

  stepAxis(currentRate, targetRate, style, auth, dt, isYaw = false, stickCentered = false) {
    if (auth <= 0.01 || dt <= 0) return 0;

    const s = Math.max(0, Math.min(1, style));
    const err = targetRate - currentRate;

    // Smooth, continuous critically-damped rate response (zero binary stopMult jerk spikes)
    const bandwidth = 36.0 + s * 44.0;

    if (isYaw && stickCentered && Math.abs(currentRate) < 0.25) {
      this.yawHoldErr = Math.max(-0.22, Math.min(0.22, this.yawHoldErr + err * dt));
    } else {
      this.yawHoldErr *= Math.exp(-dt * 28.0);
    }

    const holdTerm = isYaw ? this.yawHoldErr * (bandwidth * 0.45) : 0;
    const accel = (err + holdTerm) * bandwidth * Math.min(1.1, auth);

    return currentRate + accel * dt;
  }

  step(heli, cmd, cfg, dt) {
    if (heli.grounded) {
      this.reset();
      heli.wx = 0;
      heli.wy = 0;
      heli.wz = 0;
      return;
    }

    const rpmNorm = Math.max(0.45, Math.min(1.10, heli.rpm / 2250));
    const auth = Math.min(1.15, Math.max(0.10, rpmNorm * rpmNorm));

    const maxCyclicRad = cfg.cyclicRateDeg * DEG_TO_RAD * rpmNorm;
    const maxYawRad = cfg.yawRateDeg * DEG_TO_RAD * rpmNorm;

    const targetWx = cmd.roll * maxCyclicRad;
    const targetWy = cmd.yaw * maxYawRad;
    const targetWz = -cmd.pitch * maxCyclicRad;

    const yawCentered = Math.abs(cmd.yaw) < 0.015 && Math.hypot(this.wx, this.wz) < 1.8;

    this.wx = this.stepAxis(this.wx, targetWx, cfg.style, auth, dt, false, false);
    this.wy = this.stepAxis(this.wy, targetWy, cfg.style, auth, dt, true, yawCentered);
    this.wz = this.stepAxis(this.wz, targetWz, cfg.style, auth, dt, false, false);

    heli.wx = this.wx;
    heli.wy = this.wy;
    heli.wz = this.wz;

    const wMag = Math.hypot(this.wx, this.wy, this.wz);
    if (wMag > 1e-6) {
      const invW = 1 / wMag;
      heli.q = Q.norm(Q.mul(heli.q, Q.fromAxisAngle(this.wx * invW, this.wy * invW, this.wz * invW, wMag * dt)));
    }

    heli.mastWorld = Q.rotateVec(heli.q, Array.of(0, 1, 0));
    heli.upright = heli.mastWorld[1] >= 0;
  }
}
