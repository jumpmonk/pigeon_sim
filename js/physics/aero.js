import { getWindShearFactor } from '../core/math.js';

export const NOMINAL_RPM = 2150;
export const MAX_COLLECTIVE_DEG = 15.0;
const ROTOR_RADIUS_M = 0.79;

export function shapeStick(rawStick, expoPct = 15) {
  const expo = Math.max(-0.45, Math.min(0.85, expoPct / 100));
  const mag = Math.abs(rawStick);
  const shaped = mag * (1 - expo) + Math.pow(mag, 3) * expo;
  return Math.sign(rawStick) * Math.min(1, Math.max(0, shaped));
}

export function stepFblRate(currentRate, rawStick, maxRateRad, expoPct, style, dt) {
  const s = Math.max(0, Math.min(1, style));
  const shaped = shapeStick(rawStick, expoPct);
  const targetRate = shaped * maxRateRad;
  if (s >= 0.88) return targetRate;
  if (shaped === 0) {
    const next = currentRate * Math.max(0, 1 - dt * (42.0 + s * 190.0));
    return Math.abs(next) < 0.05 ? 0 : next;
  }
  return currentRate + (targetRate - currentRate) * Math.min(1, dt * (38.0 + s * 170.0));
}

export function computeRotorAero(heli, sticks, colRate, windMph, slope) {
  const s = Math.max(0, Math.min(1, heli.style));
  const popScale = heli.collectivePop ?? 1.0;
  const auto = heli.autoParams;

  const pitchRad = (heli.collectiveDeg * Math.PI) / 180;
  const shearFactor = getWindShearFactor(heli.agl);
  const localWindMph = windMph * shearFactor;

  const windVx = -localWindMph * 0.44704;
  const contourHug = Math.exp(-heli.agl / 26);
  const ridgeUpdraft = -windVx * slope * contourHug * 0.95;

  const relVx = heli.vx - windVx;
  const relVy = heli.vy - ridgeUpdraft;
  const relVz = heli.vz;
  const airspeed = Math.hypot(relVx, relVy, relVz);

  const mast = heli.mastWorld;
  const diskAxialVel = -(relVx * mast[0] + relVy * mast[1] + relVz * mast[2]);
  const edgewiseSpeed = Math.sqrt(Math.max(0, airspeed * airspeed - diskAxialVel * diskAxialVel));
  const translationalLift = 1 + Math.min(0.34, edgewiseSpeed * 0.015);

  const omega = (heli.rpm * 2 * Math.PI) / 60;
  const vBlade75 = Math.max(8, omega * ROTOR_RADIUS_M * 0.75);
  const rpmRatio = heli.rpm / NOMINAL_RPM;
  const rpmSq = rpmRatio * rpmRatio;
  const groundEffect = heli.agl < 3.2 ? 1 + (1 - heli.agl / 3.2) * 0.32 : 1.0;

  const inflowAngle = Math.atan2(diskAxialVel, vBlade75);
  const alpha = pitchRad + inflowAngle;
  const alphaDeg = (alpha * 180) / Math.PI;
  const absAlphaDeg = Math.abs(alphaDeg);

  const stallLimitDeg = alphaDeg >= 0 ? 15.8 : 14.5;
  const effAlphaRad = absAlphaDeg <= stallLimitDeg
    ? alpha
    : Math.sign(alpha) * ((stallLimitDeg - (absAlphaDeg - stallLimitDeg) * 0.5) * Math.PI) / 180;

  const sinkSpeed = Math.max(0, -relVy);
  let vrsEfficiency = 1.0;
  let vrsDragBoost = 0;
  if (sinkSpeed > 2.2 && sinkSpeed < 8.5 && edgewiseSpeed < 6.5 && heli.collectiveDeg > -1.0) {
    const sinkBell = Math.sin(((sinkSpeed - 2.2) / 6.3) * Math.PI);
    const speedWashout = 1 - edgewiseSpeed / 6.5;
    const vrsSeverity = Math.max(0, sinkBell * speedWashout * auto.vrsPenalty);
    vrsEfficiency = Math.max(0.65, 1 - vrsSeverity * 0.3);
    vrsDragBoost = vrsSeverity * 220 * rpmSq;
  }

  const upwardInflow = Math.max(0, diskAxialVel);
  const axialInflowMag = Math.abs(diskAxialVel);
  const flareInflowRatio = axialInflowMag / vBlade75;
  const flareThrustBoost = Math.sign(diskAxialVel) * flareInflowRatio * (1.55 * auto.flareGain) * (1 + edgewiseSpeed * 0.03);
  const steadyThrust = rpmSq
    * (Math.sin(pitchRad) + flareThrustBoost)
    * 310.0
    * groundEffect
    * translationalLift
    * vrsEfficiency;

  const ffGain = (12.0 + s * 28.0) * popScale;
  const ffCap = (130 + s * 170) * popScale;
  const ffAccel = (heli.hold || heli.grounded) ? 0 : rpmSq * Math.max(-ffCap, Math.min(ffCap, colRate * ffGain));

  const negativePitchBonus = heli.collectiveDeg < 0
    ? Math.max(0.4, 1.35 - Math.abs(heli.collectiveDeg + 4.0) * 0.14)
    : Math.max(0.15, 1.0 - heli.collectiveDeg * 0.12);

  const positiveDrive = inflowAngle > 0 && effAlphaRad > 0
    ? Math.sin(inflowAngle) * Math.sin(effAlphaRad) * 6800 * negativePitchBonus * auto.windmillGain * rpmSq
    : 0;

  const flareRpmSurge = upwardInflow > 0 && edgewiseSpeed > 3.0
    ? Math.min(650, upwardInflow * edgewiseSpeed * 9.5 * auto.flareGain * rpmSq)
    : 0;

  const topInflowBrake = inflowAngle < 0
    ? Math.abs(Math.sin(inflowAngle)) * 2200 * rpmSq
    : 0;

  const profileDrag = 225 * auto.dragScale * rpmSq;
  const inducedDrag = (Math.sin(pitchRad) ** 2) * (8400 / translationalLift) * auto.dragScale * rpmSq;
  const stallExcess = Math.max(0, absAlphaDeg - stallLimitDeg);
  const stallDrag = stallExcess * stallExcess * 95 * auto.dragScale * rpmSq;
  const cyclicBleed = Math.hypot(heli.wx, heli.wz) * (20 + Math.abs(sticks.col) * 45) * rpmSq;
  const flareBrakingDrag = upwardInflow > 0 ? 0.35 + Math.min(0.95, flareInflowRatio * 4.5 * auto.flareGain) : 0;

  return {
    localWindMph,
    relVx,
    relVy,
    relVz,
    airspeed,
    rpmSq,
    flareBrakingDrag,
    totalDiskAccel: steadyThrust + ffAccel,
    netAutoRpmRate: (positiveDrive + flareRpmSurge) - (profileDrag + inducedDrag + stallDrag + cyclicBleed + topInflowBrake + vrsDragBoost)
  };
}
