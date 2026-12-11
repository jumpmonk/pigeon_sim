import { Q, getWindShearFactor } from '../core/math.js';
import { ENV, HELI_700, DISK_AREA, SOLIDITY } from './constants.js';
import { shapeStick } from './pidController.js';

export function computeSixDofAero(heli, sticks, colRateNorm, windMph, slope, dt) {
  const s = Math.max(0, Math.min(1, heli.style));
  const popScale = heli.collectivePop ?? 1.0;
  const auto = heli.autoParams;

  const pitchRad = heli.collectiveDeg * ENV.DEG_TO_RAD;
  const shearFactor = getWindShearFactor(heli.agl);
  const localWindMph = windMph * shearFactor;

  const windVx = -localWindMph * ENV.MPH_TO_MS;
  const contourHug = Math.exp(-heli.agl / 26);
  const ridgeUpdraft = -windVx * slope * contourHug * 0.95;

  const relVx = heli.vx - windVx;
  const relVy = heli.vy - ridgeUpdraft;
  const relVz = heli.vz;
  const airspeed = Math.hypot(relVx, relVy, relVz);

  const qInv = Array.of(heli.q[0], -heli.q[1], -heli.q[2], -heli.q[3]);
  const vBody = Q.rotateVec(qInv, Array.of(relVx, relVy, relVz));
  const vAxial = vBody[1];
  const vPlaneX = vBody[0];
  const vPlaneZ = vBody[2];
  const edgewiseSpeed = Math.hypot(vPlaneX, vPlaneZ);

  const omega = (heli.rpm * 2 * Math.PI) / 60;
  const vTip = Math.max(6, omega * HELI_700.ROTOR_RADIUS);
  const vBlade75 = vTip * 0.75;
  const rpmRatio = heli.rpm / HELI_700.NOMINAL_RPM;
  const rpmSq = rpmRatio * rpmRatio;

  // True Glauert momentum-theory induced velocity: vi = T / (2 * rho * A * V_total)
  const totalFlow = Math.hypot(edgewiseSpeed, vAxial + heli.inducedVel);
  const lastThrust = heli.lastThrustN ?? (HELI_700.MASS * ENV.G);
  const targetVi = heli.rpm > 150
    ? lastThrust / (2 * ENV.RHO * DISK_AREA * Math.max(2.0, totalFlow))
    : 0;
  heli.inducedVel += (targetVi - heli.inducedVel) * Math.min(1, dt * 22);

  // Total axial inflow through disk (positive = upward inflow from below)
  const diskInflow = -vAxial - heli.inducedVel;
  const inflowAngle = Math.atan2(diskInflow, vBlade75);
  const alpha = pitchRad + inflowAngle;
  const alphaDeg = alpha * ENV.RAD_TO_DEG;
  const absAlphaDeg = Math.abs(alphaDeg);

  const stallLimitDeg = alphaDeg >= 0 ? HELI_700.STALL_DEG_POS : HELI_700.STALL_DEG_NEG;
  const effAlphaRad = absAlphaDeg <= stallLimitDeg
    ? alpha
    : Math.sign(alpha) * (stallLimitDeg - (absAlphaDeg - stallLimitDeg) * 0.45) * ENV.DEG_TO_RAD;

  // Vortex Ring State (VRS) in steep low-speed vertical descent
  const sinkSpeed = Math.max(0, -relVy);
  let vrsEfficiency = 1.0;
  let vrsPowerLoss = 0;
  if (sinkSpeed > 2.2 && sinkSpeed < 8.8 && edgewiseSpeed < 6.5 && heli.collectiveDeg > -1.0) {
    const sinkBell = Math.sin(((sinkSpeed - 2.2) / 6.6) * Math.PI);
    const speedWashout = 1 - edgewiseSpeed / 6.5;
    const vrsSeverity = Math.max(0, sinkBell * speedWashout * auto.vrsPenalty);
    vrsEfficiency = Math.max(0.66, 1 - vrsSeverity * 0.30);
    vrsPowerLoss = vrsSeverity * 18.0 * rpmSq;
  }

  const groundEffect = heli.agl < 3.2 ? 1 + (1 - heli.agl / 3.2) * 0.22 : 1.0;

  // Blade-Element Thrust (Newtons): calibrated so 2300 RPM / +13.5° pulls ~3.1G and hover sits at ~+5.6°
  const ct = (SOLIDITY * HELI_700.CL_ALPHA * effAlphaRad) / 6.0;
  const flareBoost = diskInflow > 0 ? 1 + Math.min(0.32, (diskInflow / vBlade75) * 1.3 * auto.flareGain) : 1.0;
  const steadyThrustN =
    0.5 * ENV.RHO * DISK_AREA * (vTip * vTip) * (ct * 1.08) * groundEffect * flareBoost * vrsEfficiency;
  heli.lastThrustN = steadyThrustN;

  // Unsteady collective pitch feedforward bite
  const ffGainN = (4.8 + s * 10.5) * popScale;
  const ffCapN = (28.0 + s * 48.0) * popScale;
  const ffThrustN = (heli.hold || heli.grounded)
    ? 0
    : rpmSq * Math.max(-ffCapN, Math.min(ffCapN, colRateNorm * ffGainN));

  const totalThrustN = steadyThrustN + ffThrustN;

  // Direct tip-path-plane cyclic disk tilt (makes small <20° attitude inputs immediately translate)
  const cyclicRoll = shapeStick(sticks.roll, heli.cyclicExpo);
  const cyclicPitch = shapeStick(sticks.pitch, heli.cyclicExpo);
  const flapScale = heli.grounded ? 0 : (HELI_700.MAX_CYCLIC_FLAP_DEG * ENV.DEG_TO_RAD) * (0.55 + s * 0.45);
  const diskTiltX = -cyclicPitch * flapScale; // Forward cyclic (+pitch) tilts thrust toward +X (nose)
  const diskTiltZ = cyclicRoll * flapScale;   // Right cyclic (+roll) tilts thrust toward +Z (right)

  // Physical Blade-Element In-Plane Rotor H-Force: F_H = 0.25 * rho * A * vTip * sigma * Cd0 * v_plane
  // Plus subtle FBL velocity-damping assist when sticks are centered
  const physicalHForceCoeff = 0.25 * ENV.RHO * DISK_AREA * vTip * SOLIDITY * HELI_700.CD0 * 3.2;
  const cyclicMag = Math.hypot(cyclicRoll, cyclicPitch);
  const fblHoverDamp = Math.max(0, 1 - cyclicMag / 0.10) * (0.25 + s * 0.55);
  const totalHForceCoeff = physicalHForceCoeff + fblHoverDamp;

  const hForceX = -vPlaneX * totalHForceCoeff;
  const hForceZ = -vPlaneZ * totalHForceCoeff;

  // Fuselage 3-axis parasite aerodynamic drag in body frame (Newtons)
  const qDyn = 0.5 * ENV.RHO * airspeed;
  const fDragBodyX = -qDyn * HELI_700.DRAG_AREA_X * vBody[0];
  const fDragBodyY = -qDyn * HELI_700.DRAG_AREA_Y * vBody[1];
  const fDragBodyZ = -qDyn * HELI_700.DRAG_AREA_Z * vBody[2];

  const forceBody = Array.of(
    totalThrustN * Math.sin(diskTiltX) + hForceX + fDragBodyX,
    totalThrustN * Math.cos(diskTiltX) * Math.cos(diskTiltZ) + fDragBodyY,
    totalThrustN * Math.sin(diskTiltZ) + hForceZ + fDragBodyZ
  );
  const forceWorld = Q.rotateVec(heli.q, forceBody);

  const dampFactor = 0.35 + rpmRatio * 0.85;
  const aeroDampTorque = Array.of(
    -heli.wx * (1.6 * dampFactor),
    -heli.wy * (2.2 * dampFactor),
    -heli.wz * (2.4 * dampFactor)
  );

  // Autorotation main-rotor torque balance
  const negPitchBonus = heli.collectiveDeg < 0
    ? Math.max(0.4, 1.35 - Math.abs(heli.collectiveDeg + 4.0) * 0.14)
    : Math.max(0.15, 1.0 - heli.collectiveDeg * 0.12);

  const windmillTorque = inflowAngle > 0 && effAlphaRad > 0
    ? Math.sin(inflowAngle) * Math.sin(effAlphaRad) * 95.0 * negPitchBonus * auto.windmillGain * rpmSq
    : 0;

  const flareTorque = diskInflow > 0 && edgewiseSpeed > 3.0
    ? Math.min(11.0, diskInflow * edgewiseSpeed * 0.16 * auto.flareGain * rpmSq)
    : 0;

  const profileTorque = (3.4 + HELI_700.CD0 * 45) * auto.dragScale * rpmSq;
  const inducedTorque = (Math.sin(pitchRad) ** 2) * 125.0 * auto.dragScale * rpmSq;
  const stallExcess = Math.max(0, absAlphaDeg - stallLimitDeg);
  const stallTorque = stallExcess * stallExcess * 1.45 * auto.dragScale * rpmSq;
  const cyclicTorque = Math.hypot(heli.wx, heli.wz) * (0.32 + Math.abs(sticks.col) * 0.68) * rpmSq;
  const topInflowTorque = inflowAngle < 0 ? Math.abs(Math.sin(inflowAngle)) * 34.0 * rpmSq : 0;

  const netRotorTorqueNm =
    (windmillTorque + flareTorque) -
    (profileTorque + inducedTorque + stallTorque + cyclicTorque + topInflowTorque + vrsPowerLoss);

  const netAutoRpmRate = ((netRotorTorqueNm / HELI_700.ROTOR_INERTIA) * 60) / (2 * Math.PI);

  return {
    localWindMph,
    airspeed,
    forceWorld,
    aeroDampTorque,
    netAutoRpmRate,
    verticalLiftAccel: forceWorld[1] / HELI_700.MASS
  };
}
