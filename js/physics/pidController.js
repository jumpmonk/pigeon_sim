import { HELI_700 } from './constants.js';

export function shapeStick(rawStick, expoPct = 15) {
  const expo = Math.max(-0.45, Math.min(0.85, expoPct / 100));
  const mag = Math.abs(rawStick);
  const shaped = mag * (1 - expo) + Math.pow(mag, 3) * expo;
  return Math.sign(rawStick) * Math.min(1, Math.max(0, shaped));
}

export class AxisRatePid {
  constructor(inertia, maxTorque) {
    this.inertia = inertia;
    this.maxTorque = maxTorque;
    this.integral = 0;
    this.prevMeasured = 0;
    this.filteredD = 0;
    this.prevTarget = 0;
    this.actuator = 0;
    this.holdAngleErr = 0;
  }

  reset() {
    this.integral = 0;
    this.prevMeasured = 0;
    this.filteredD = 0;
    this.prevTarget = 0;
    this.actuator = 0;
    this.holdAngleErr = 0;
  }

  update(measuredRate, rawStick, maxRateRad, expoPct, style, auth, dt, suppressI = false) {
    if (auth <= 0.01 || dt <= 0) {
      this.reset();
      return 0;
    }

    const s = Math.max(0, Math.min(1, style));
    const shaped = shapeStick(rawStick, expoPct);
    const targetRate = shaped * maxRateRad;
    const isCentered = Math.abs(shaped) < 0.012;

    const bandwidth = 18 + Math.pow(s, 1.15) * 44;
    const kp = this.inertia * bandwidth * 1.45;
    const ki = this.inertia * bandwidth * (isCentered ? (4.5 + s * 9.5) : 1.2);
    const kd = this.inertia * (0.28 + s * 0.48);
    const kff = this.inertia * (0.55 + s * 0.65);

    const err = targetRate - measuredRate;

    if (isCentered && !suppressI) {
      this.holdAngleErr = Math.max(-0.45, Math.min(0.45, this.holdAngleErr + err * dt));
      this.integral += err * dt;
      const maxI = (this.maxTorque * auth * 0.35) / Math.max(1e-3, ki);
      this.integral = Math.max(-maxI, Math.min(maxI, this.integral));
    } else {
      this.holdAngleErr = 0;
      this.integral = 0;
    }

    const rawDeriv = -(measuredRate - this.prevMeasured) / dt;
    this.prevMeasured = measuredRate;
    const dAlpha = Math.min(1, dt * (55 + s * 95));
    this.filteredD += (rawDeriv - this.filteredD) * dAlpha;

    const targetAccel = (targetRate - this.prevTarget) / dt;
    const isStopping = Math.abs(targetRate) < Math.abs(this.prevTarget) && Math.abs(measuredRate) > 0.12;
    const stopBoost = isStopping ? (1.35 + s * 0.85) : 1.0;
    this.prevTarget = targetRate;

    const availTorque = this.maxTorque * auth;
    const kHold = this.inertia * bandwidth * (2.8 + s * 4.2);
    const rawTorque =
      kp * err +
      kHold * this.holdAngleErr +
      ki * this.integral +
      kd * this.filteredD +
      kff * targetAccel * stopBoost;

    const cmdNorm = Math.max(-1.25, Math.min(1.25, rawTorque / Math.max(1, availTorque)));

    const servoFreq = 45 + s * 95;
    this.actuator += (cmdNorm - this.actuator) * Math.min(1, dt * servoFreq);

    return Math.max(-1.25, Math.min(1.25, this.actuator)) * availTorque;
  }
}

export class FblController {
  constructor() {
    this.roll = new AxisRatePid(HELI_700.IXX, HELI_700.MAX_ROLL_TORQUE);
    this.pitch = new AxisRatePid(HELI_700.IZZ, HELI_700.MAX_PITCH_TORQUE);
    this.yaw = new AxisRatePid(HELI_700.IYY, HELI_700.MAX_YAW_TORQUE);
    this.servoCol = 0;
    this.colRate = 0;
  }

  reset() {
    this.roll.reset();
    this.pitch.reset();
    this.yaw.reset();
    this.servoCol = 0;
    this.colRate = 0;
  }

  stepCollectiveServo(shapedCol, style, dt) {
    const s = Math.max(0, Math.min(1, style));
    const prev = this.servoCol;
    const servoFreq = 42 + s * 68;
    this.servoCol += (shapedCol - this.servoCol) * Math.min(1, dt * servoFreq);
    const rawRate = dt > 0 ? (this.servoCol - prev) / dt : 0;
    this.colRate += (rawRate - this.colRate) * Math.min(1, dt * 45);
    return { collectiveNorm: this.servoCol, collectiveRate: this.colRate };
  }
}
