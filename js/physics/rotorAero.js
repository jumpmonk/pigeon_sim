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

  const stallLimitDeg = 15.5;
  const stallExcessDeg = Math.max(0, absAlphaDeg - stallLimitDeg);
  // Real airfoil stall collapse: once past critical AoA, Cl drops steeply instead of floating
  const stallDrop = stallExcessDeg > 0 ? Math.min(0.64, stallExcessDeg * 0.044) : 0;
  const effAlphaRad = stallExcessDeg <= 0
    ? alpha
    : Math.sign(alpha) * (stallLimitDeg * (1.0 - stallDrop)) * ENV.DEG_TO_RAD;

  // Vortex Ring State (VRS) when settling steeply into own downwash at low edgewise speed
  const settlingSpeed = Math.max(0, -vAxial);
  let vrsEfficiency = 1.0;
  let vrsPowerLoss = 0;
  if (settlingSpeed > 2.0 && settlingSpeed < 9.5 && edgewiseSpeed < 7.0 && heli.collectiveDeg > -1.0) {
    const sinkBell = Math.sin(((settlingSpeed - 2.0) / 7.5) * Math.PI);
    const speedWashout = 1 - edgewiseSpeed / 7.0;
    const vrsSeverity = Math.max(0, sinkBell * speedWashout * auto.vrsPenalty);
    vrsEfficiency = Math.max(0.55, 1 - vrsSeverity * 0.42);
    vrsPowerLoss = vrsSeverity * 18.0 * rpmSq;
  }

  const groundEffect = heli.agl < 2.8 ? 1 + (1 - heli.agl / 2.8) * 0.18 : 1.0;

  // Blade-Element Thrust (Newtons): stricter stall & realistic autorotation cushion
  const ct = (SOLIDITY * HELI_700.CL_ALPHA * effAlphaRad) / 6.0;
  const upwardDiskFlow = Math.max(0, -vAxial);
  const flareCap = heli.hold ? 0.10 : 0.34;
  const flareSlope = heli.hold ? 0.65 : 1.45;
  const flareThrustBoost = upwardDiskFlow > 0 && stallExcessDeg <= 1.0
    ? 1 + Math.min(flareCap, (upwardDiskFlow / vBlade75) * flareSlope * auto.flareGain)
    : 1.0;
  const thrustMult = heli.hold ? 0.94 : 1.06;
  const steadyThrustN =
    0.5 * ENV.RHO * DISK_AREA * (vTip * vTip) * (ct * thrustMult) * groundEffect * flareThrustBoost * vrsEfficiency;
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

  // Realistic Tumbling Autorotation Energy Balance (only active in Throttle Hold)
  const qRotor = 0.5 * ENV.RHO * DISK_AREA * (vTip * vTip) * HELI_700.ROTOR_RADIUS * SOLIDITY;
  const absPitchDeg = Math.abs(heli.collectiveDeg);

  // 1. Windmilling Drive: ONLY builds RPM when blade pitch is unloaded into negative/auto angle (-1.5° to -6.5° upright, or inverted equivalent)
  // Leaving pitch near 0° or positive while falling gives zero windmilling drive
  const isUnloadedIntoFlow = (vAxial < -1.2 && heli.collectiveDeg < -1.2) || (vAxial > 1.2 && heli.collectiveDeg > 1.2);
  const autoSweetSpot = isUnloadedIntoFlow
    ? Math.max(0, 1.0 - Math.pow((absPitchDeg - 4.0) / 3.2, 2))
    : 0;

  const rawInflowAngle = Math.atan2(-vAxial, vBlade75);
  const driveAlignment = Math.abs(Math.sin(rawInflowAngle)) * Math.min(0.24, Math.abs(effAlphaRad));
  const bemtDriveTorque = autoSweetSpot > 0 && stallExcessDeg <= 2.0
    ? qRotor * HELI_700.CL_ALPHA * driveAlignment * 0.160 * autoSweetSpot * auto.windmillGain
    : 0;

  // 2. Presenting the Disk to Momentum (Flare / Tumble Catch):
  // Transfers linear kinetic energy into RPM ONLY when disk face catches airflow AND collective pitch is kept low (< 5.5°)
  const diskCatchSpeed = Math.abs(vAxial);
  const lowPitchGate = Math.max(0, 1.0 - Math.max(0, absPitchDeg - 3.5) / 5.5);
  const flareInflowRatio = diskCatchSpeed / vBlade75;
  const advanceRatio = edgewiseSpeed / vTip;
  const flareSurgeTorque = diskCatchSpeed > 2.0 && lowPitchGate > 0
    ? qRotor * flareInflowRatio * (0.029 + advanceRatio * 0.247) * lowPitchGate * auto.flareGain
    : 0;

  // 3. Aggressive Collective Pitch Bleed, Stall Drag & Tumble Rate Drag
  const profileTorque = qRotor * (HELI_700.CD0 * 0.160) * auto.dragScale;
  const inducedTorque = qRotor * (Math.sin(pitchRad) ** 2) * 0.718 * auto.dragScale;
  const stallTorque = (stallExcessDeg * stallExcessDeg * 1.55) * auto.dragScale * rpmSq;
  const tumbleRate = Math.hypot(heli.wx, heli.wz);
  const cyclicTorque = tumbleRate * (0.34 + Math.abs(sticks.col) * 0.78) * rpmSq;
  const mechanicalFrictionTorque = heli.rpm > 20 ? 0.44 * auto.dragScale : 0;

  const rawRotorTorqueNm =
    (bemtDriveTorque + flareSurgeTorque) -
    (profileTorque + inducedTorque + stallTorque + cyclicTorque + mechanicalFrictionTorque + vrsPowerLoss);

  // Fast, responsive rotational inertia feedback so you feel every collective mistake immediately
  const prevAutoTorque = Number.isFinite(heli.autoTorqueNm) ? heli.autoTorqueNm : rawRotorTorqueNm;
  heli.autoTorqueNm = prevAutoTorque + (rawRotorTorqueNm - prevAutoTorque) * Math.min(1, dt * 14);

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
