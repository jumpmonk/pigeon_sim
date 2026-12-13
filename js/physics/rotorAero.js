import { Q, getWindShearFactor } from '../core/math.js';
import { ENV, HELI_700, DISK_AREA, SOLIDITY } from './constants.js';
import { stepThermals, sampleThermalUpdraft } from './thermals.js';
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
  stepThermals(dt, localWindMph);
  stepThermals(dt);
  const thermalUpdraft = sampleThermalUpdraft(heli.x, heli.z, heli.agl);
  const ridgeUpdraft = -windVx * slope * contourHug * 0.95;
  const relVx = heli.vx - windVx;
  const relVy = heli.vy - ridgeUpdraft - thermalUpdraft;
  const relVz = heli.vz;
  const airspeed = Math.hypot(relVx, relVy, relVz);

  // Transform relative airflow into rotor/body frame (+Y is always mast thrust axis)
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

  // Glauert momentum-theory induced velocity: vi = T / (2 * rho * A * V_total)
  const totalFlow = Math.hypot(edgewiseSpeed, vAxial + heli.inducedVel);
  const lastThrust = heli.lastThrustN ?? (HELI_700.MASS * ENV.G);
  const targetVi = heli.rpm > 150
    ? lastThrust / (2 * ENV.RHO * DISK_AREA * Math.max(2.0, totalFlow))
    : 0;
  heli.inducedVel += (targetVi - heli.inducedVel) * Math.min(1, dt * 22);

  // Net axial inflow through rotor disk
  const diskInflow = -vAxial - heli.inducedVel;
  const inflowAngle = Math.atan2(diskInflow, vBlade75);
  const alpha = pitchRad + inflowAngle;
  const alphaDeg = alpha * ENV.RAD_TO_DEG;
  const absAlphaDeg = Math.abs(alphaDeg);

  const stallLimitDeg = alphaDeg >= 0 ? HELI_700.STALL_DEG_POS : HELI_700.STALL_DEG_NEG;
  const effAlphaRad = absAlphaDeg <= stallLimitDeg
    ? alpha
    : Math.sign(alpha) * (stallLimitDeg - (absAlphaDeg - stallLimitDeg) * 0.45) * ENV.DEG_TO_RAD;

  // Vortex Ring State (VRS) when settling steeply into own downwash at low edgewise speed
  const settlingSpeed = Math.max(0, -vAxial);
  let vrsEfficiency = 1.0;
  let vrsPowerLoss = 0;
  if (settlingSpeed > 2.2 && settlingSpeed < 8.8 && edgewiseSpeed < 6.5 && heli.collectiveDeg > -1.0) {
    const sinkBell = Math.sin(((settlingSpeed - 2.2) / 6.6) * Math.PI);
    const speedWashout = 1 - edgewiseSpeed / 6.5;
    const vrsSeverity = Math.max(0, sinkBell * speedWashout * auto.vrsPenalty);
    vrsEfficiency = Math.max(0.66, 1 - vrsSeverity * 0.30);
    vrsPowerLoss = vrsSeverity * 12.0 * rpmSq;
  }

  const groundEffect = heli.agl < 3.2 ? 1 + (1 - heli.agl / 3.2) * 0.22 : 1.0;

  // Blade-Element Thrust (Newtons): under-power thrust unchanged; autorotation flare boost kept realistic (0.22 max)
  const ct = (SOLIDITY * HELI_700.CL_ALPHA * effAlphaRad) / 6.0;
  const upwardDiskFlow = Math.max(0, -vAxial);
  const flareCap = heli.hold ? 0.22 : 0.38;
  const flareSlope = heli.hold ? 1.15 : 1.55;
  const flareThrustBoost = upwardDiskFlow > 0
    ? 1 + Math.min(flareCap, (upwardDiskFlow / vBlade75) * flareSlope * auto.flareGain)
    : 1.0;
  const steadyThrustN =
    0.5 * ENV.RHO * DISK_AREA * (vTip * vTip) * (ct * 1.08) * groundEffect * flareThrustBoost * vrsEfficiency;
  heli.lastThrustN = steadyThrustN;

  // Unsteady collective pitch feedforward bite
  const ffGainN = (4.8 + s * 10.5) * popScale;
  const ffCapN = (28.0 + s * 48.0) * popScale;
  const ffThrustN = (heli.hold || heli.grounded)
    ? 0
    : rpmSq * Math.max(-ffCapN, Math.min(ffCapN, colRateNorm * ffGainN));

  const totalThrustN = steadyThrustN + ffThrustN;

  // Tip-path-plane cyclic disk tilt
  const cyclicRoll = shapeStick(sticks.roll, heli.cyclicExpo);
  const cyclicPitch = shapeStick(sticks.pitch, heli.cyclicExpo);
  const flapScale = heli.grounded ? 0 : (HELI_700.MAX_CYCLIC_FLAP_DEG * ENV.DEG_TO_RAD) * (0.55 + s * 0.45);
  const diskTiltX = -cyclicPitch * flapScale;
  const diskTiltZ = cyclicRoll * flapScale;

  // Physical Blade-Element In-Plane Rotor H-Force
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

  // Smooth, Symmetric Upright & Inverted Autorotation / Flare Torque Balance (only active in Throttle Hold)
  const qRotor = 0.5 * ENV.RHO * DISK_AREA * (vTip * vTip) * HELI_700.ROTOR_RADIUS * SOLIDITY;
  const smoothThrustSign = Math.tanh(pitchRad * 18);

  // 1. Symmetric Blade-Element Autorotative Drive (upright & inverted)
  const rawInflowAngle = Math.atan2(-vAxial, vBlade75);
  const rawAlpha = pitchRad + rawInflowAngle;
  const rawAlphaDeg = rawAlpha * ENV.RAD_TO_DEG;
  const rawStallDeg = rawAlphaDeg >= 0 ? HELI_700.STALL_DEG_POS : HELI_700.STALL_DEG_NEG;
  const effRawAlpha = Math.abs(rawAlphaDeg) <= rawStallDeg
    ? rawAlpha
    : Math.sign(rawAlpha) * (rawStallDeg - (absAlphaDeg - rawStallDeg) * 0.45) * ENV.DEG_TO_RAD;

  const absPitchDeg = Math.abs(heli.collectiveDeg);
  const pitchAutoWindow = Math.max(0, 1.25 - Math.max(0, absPitchDeg - 5.0) * 0.12);
  const driveAlignment = Math.sin(rawInflowAngle) * effRawAlpha;
  const bemtDriveTorque = driveAlignment > 0
    ? qRotor * HELI_700.CL_ALPHA * driveAlignment * 0.16 * pitchAutoWindow * auto.windmillGain
    : 0;

  // 2. Smooth Momentum Flare Energy Transfer (upright & inverted)
  const flareFlow = Math.max(0, -vAxial * smoothThrustSign);
  const flareInflowRatio = flareFlow / vBlade75;
  const advanceRatio = edgewiseSpeed / vTip;
  const flareSurgeTorque =
    qRotor * flareInflowRatio * (0.055 + advanceRatio * 0.36) * auto.flareGain;

  // 3. Rotor Drag + Touchdown Pitch Energy Extraction + Mechanical Drivetrain Friction
  const profileTorque = qRotor * (HELI_700.CD0 * 0.085) * auto.dragScale;
  const inducedTorque = qRotor * (Math.sin(pitchRad) ** 2) * 0.42 * auto.dragScale;
  const stallExcess = Math.max(0, absAlphaDeg - stallLimitDeg);
  const stallTorque = (stallExcess * stallExcess * 0.85) * auto.dragScale * rpmSq;
  const cyclicTorque = Math.hypot(heli.wx, heli.wz) * (0.16 + Math.abs(sticks.col) * 0.36) * rpmSq;
  const opposingFlow = Math.max(0, vAxial * smoothThrustSign);
  const opposingInflowTorque = qRotor * (opposingFlow / vBlade75) * 0.08;
  // Constant tail-belt / bearing drag pulls final touchdown RPM cleanly below 1,000 RPM
  const mechanicalFrictionTorque = heli.rpm > 20 ? 0.24 * auto.dragScale : 0;

  const rawRotorTorqueNm =
    (bemtDriveTorque + flareSurgeTorque) -
    (profileTorque + inducedTorque + stallTorque + cyclicTorque + opposingInflowTorque + mechanicalFrictionTorque + vrsPowerLoss);

  // Smooth first-order rotational torque response
  const prevAutoTorque = Number.isFinite(heli.autoTorqueNm) ? heli.autoTorqueNm : rawRotorTorqueNm;
  heli.autoTorqueNm = prevAutoTorque + (rawRotorTorqueNm - prevAutoTorque) * Math.min(1, dt * 8);

  const netAutoRpmRate = ((heli.autoTorqueNm / HELI_700.ROTOR_INERTIA) * 60) / (2 * Math.PI);

  return {
    localWindMph,
    airspeed,
    forceWorld,
    aeroDampTorque,
    netAutoRpmRate,
    verticalLiftAccel: forceWorld[1] / HELI_700.MASS
  };
}
