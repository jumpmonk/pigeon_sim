import { Q } from '../core/math.js';
import { HELI_700 } from './constants.js';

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

    const bandwidth = 36.0 + s * 44.0;

    if (isYaw && stickCentered) {
      const rateGate = Math.exp(-Math.pow(currentRate / 0.28, 2));
      this.yawHoldErr = Math.max(-0.22, Math.min(0.22, this.yawHoldErr + err * rateGate * dt));
      this.yawHoldErr *= Math.exp(-dt * (1 - rateGate) * 28.0);
    } else {
      this.yawHoldErr *= Math.exp(-dt * 28.0);
    }

    const holdTerm = isYaw ? this.yawHoldErr * (bandwidth * 0.45) : 0;
    const opposing = Math.max(0, -err * currentRate);
    const stopBoost = 1.0 + 0.55 * (1.0 - Math.exp(-opposing * 0.35));
    const accel = (err + holdTerm) * bandwidth * stopBoost * Math.min(1.1, auth);

    return currentRate + accel * dt;
  }

  step(heli, cmd, cfg, dt, vBody = null) {
    if (heli.grounded) {
      this.reset();
      heli.wx = 0;
      heli.wy = 0;
      heli.wz = 0;
      const cantMag = Math.hypot(cmd.roll, cmd.pitch);
      if (heli.isHeliModel && cantMag > 0.08 && heli.rpm > 400) {
        const maxCantRad = 0.24; // up to 14 deg forward/side skid-tip pivot
        const targetPitch = -cmd.pitch * maxCantRad;
        const targetRoll = cmd.roll * maxCantRad;
        const fwdLocal = Q.rotateVec(heli.q, Array.of(1, 0, 0));
        const rightLocal = Q.rotateVec(heli.q, Array.of(0, 0, 1));
        const curPitch = Math.asin(Math.max(-1, Math.min(1, fwdLocal[1])));
        const curRoll = Math.asin(Math.max(-1, Math.min(1, -rightLocal[1])));
        const dP = (targetPitch - curPitch) * Math.min(1, dt * 18);
        const dR = (targetRoll - curRoll) * Math.min(1, dt * 18);
        if (Math.abs(dP) > 1e-5) heli.q = Q.norm(Q.mul(heli.q, Q.fromAxisAngle(0, 0, 1, dP)));
        if (Math.abs(dR) > 1e-5) heli.q = Q.norm(Q.mul(heli.q, Q.fromAxisAngle(1, 0, 0, dR)));
        heli.mastWorld = Q.rotateVec(heli.q, Array.of(0, 1, 0));
        heli.upright = heli.mastWorld[1] >= 0;
      }
      return;
    }

    const totalMass = HELI_700.MASS + Math.max(0, Number(heli.payloadMass) || 0);
    const payloadInertiaScale = HELI_700.MASS / totalMass;

    const rpmNorm = Math.max(0.45, Math.min(1.10, heli.rpm / 2250));
    const auth = Math.min(1.15, Math.max(0.10, rpmNorm * rpmNorm)) * (0.35 + 0.65 * payloadInertiaScale);

    const maxCyclicRad = cfg.cyclicRateDeg * DEG_TO_RAD * rpmNorm * (0.3 + 0.7 * payloadInertiaScale);
    const maxYawRad = cfg.yawRateDeg * DEG_TO_RAD * rpmNorm * (0.45 + 0.55 * payloadInertiaScale);

    let weathercockYawRad = 0;
    if (heli.hold && vBody && vBody[0] < -1.2) {
      const tailSpeed = Math.min(18.0, -vBody[0] - 1.2);
      const slipRatio = Math.max(-1.0, Math.min(1.0, vBody[2] / Math.max(2.5, Math.abs(vBody[0]))));
      const lowRpmRelax = 0.65 + 0.55 * Math.max(0, 1.0 - rpmNorm);
      weathercockYawRad = Math.max(-1.25, Math.min(1.25, slipRatio * (tailSpeed / 12.0) * 1.15 * lowRpmRelax));
    }

    const tailLoss = Boolean(heli.tailStrike);
    const yawAuthScale = tailLoss ? 0.06 : 1.0;
    const torqueSpinRad = tailLoss && !heli.hold
      ? (1.6 + Math.abs(cmd.col) * 3.8) * rpmNorm
      : 0;

    const targetWx = cmd.roll * maxCyclicRad;
    const targetWy = cmd.yaw * maxYawRad * yawAuthScale + weathercockYawRad + torqueSpinRad;
    const targetWz = -cmd.pitch * maxCyclicRad;

    const yawCentered = !tailLoss && Math.abs(cmd.yaw) < 0.015 && Math.abs(weathercockYawRad) < 0.02 && Math.hypot(this.wx, this.wz) < 1.8;

    this.wx = this.stepAxis(this.wx, targetWx, cfg.style, auth, dt, false, false);
    this.wy = this.stepAxis(this.wy, targetWy, cfg.style, tailLoss ? Math.min(auth, 0.35) : auth, dt, true, yawCentered);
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
