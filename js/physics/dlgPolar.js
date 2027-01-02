import { Q } from '../core/math.js';
import { ENV } from './constants.js';

export const DLG_MASS_KG = 0.245;
function getDlgSpecs(model) {
  if (model === "dlg_10m") {
    const span = 1.00;
    const area = 0.118;
    return { mass: 0.135, area, span, ar: (span * span) / area };
  }
  if (model === "dlg_15m_pink") {
    const span = 2.50;
    const area = 0.445;
    return { mass: 0.560, area, span, ar: (span * span) / area };
  }
  const span = 1.50;
  const area = 0.218;
  return { mass: DLG_MASS_KG, area, span, ar: (span * span) / area };
}

export function computeDlgForcesAndMoments(heli, cmd, relVel, updrafts, noseWorld, h) {
  const { relVx, relVy, relVz } = relVel;
  const spec = getDlgSpecs(heli.heliModel);
  const airspeed = Math.hypot(relVx, relVy, relVz);
  const qInv = Array.of(heli.q[0], -heli.q[1], -heli.q[2], -heli.q[3]);
  const vBody = Q.rotateVec(qInv, Array.of(relVx, relVy, relVz));
  const vFwd = vBody[0];
  const vUp = vBody[1];
  const vSide = vBody[2];

  heli.dlgFwdAirspeed = Math.max(0, vFwd);
  heli.airspeed = airspeed;

  // Tail-first / reverse airflow: bluff-body drag opposing velocity + bounded nose-down recovery
  if (vFwd <= 0.2) {
    const revSpd = Math.hypot(vFwd, vUp, vSide);
    const drag = 0.5 * ENV.RHO * revSpd * revSpd * spec.area * 1.35;
    const inv = revSpd > 0.01 ? drag / (revSpd * spec.mass) : 0;
    heli.dlgStall = 1.0;
    return {
      axW: -relVx * inv,
      ayW: -ENV.G - relVy * inv,
      azW: -relVz * inv,
      targetWx: 0,
      targetWy: 0,
      targetWz: (-0.98 - noseWorld[1]) * 5.5
    };
  }

  const camberNorm = Math.max(-1, Math.min(1, (heli.collectiveDeg ?? (-cmd.col * 8.0)) / 8.0));
  const posCamber = Math.max(0, camberNorm);
  const negCamber = Math.max(0, -camberNorm);
  const zoomActive = (heli._dlgZoomTimer || 0) > 0;

  const alphaRad = Math.atan2(-vUp, vFwd);
  const betaRad = Math.atan2(vSide, vFwd);
  const camberAlphaShift = 0.012 + posCamber * 0.034 - negCamber * 0.024;
  const effAlpha = alphaRad + camberAlphaShift;

  // Critical stall AoA (11.5 deg) & 1g stall speed (~7.5 m/s clean, ~5.8 m/s cambered)
  const stallRad = 0.218 + posCamber * 0.015;
  const stallSpeedMs = 7.2 - posCamber * 1.1 + negCamber * 0.4;
  const alphaExcess = Math.max(0, Math.abs(effAlpha) - stallRad);
  const speedDeficit = effAlpha > 0.04 ? Math.max(0, (stallSpeedMs - vFwd) / stallSpeedMs) : 0;
  const rawStall = zoomActive ? 0 : Math.min(1.0, alphaExcess / 0.085 + speedDeficit * 1.10);

  const prevStall = heli.dlgStall || 0;
  const speedRecovered = vFwd > 9.0 && noseWorld[1] < -0.18;
  const decayRate = speedRecovered ? 2.6 : 0.95;
  const stallDepth = rawStall > prevStall ? rawStall : Math.max(rawStall, prevStall - h * decayRate);
  heli.dlgStall = stallDepth;

  const linearCl = Math.max(-1.25, Math.min(1.38, 5.40 * effAlpha));
  const stalledCl = Math.sign(effAlpha) * 0.08;
  const thermalAssist = (updrafts.thermal > 0.15 && stallDepth < 0.1) ? (1 + posCamber * 0.35) : 1.0;
  const cl = (linearCl * (1 - stallDepth) + stalledCl * stallDepth) * thermalAssist;

  const crowDrag = heli.hold ? 0.34 : 0;
  const mildCamberDrag = Math.min(0.55, posCamber) * 0.005;
  const heavyBrakeNorm = Math.max(0, (posCamber - 0.50) / 0.50);
  const heavyBrakeDrag = heavyBrakeNorm * heavyBrakeNorm * 0.26;
  const cd0 = Math.max(0.0095, (zoomActive ? 0.010 : 0.0115) + mildCamberDrag + heavyBrakeDrag - negCamber * 0.002 + crowDrag + stallDepth * stallDepth * 0.04);
  const cd = cd0 + (cl * cl) / (Math.PI * spec.ar * 0.90);

  const qDyn = 0.5 * ENV.RHO * airspeed * airspeed;
  const liftN = qDyn * spec.area * cl;
  const dragN = qDyn * spec.area * cd;
  const sideForceN = -qDyn * spec.area * 1.65 * betaRad;

  const cosA = Math.cos(alphaRad);
  const sinA = Math.sin(alphaRad);
  const fWorld = Q.rotateVec(heli.q, Array.of(-dragN * cosA + liftN * sinA, liftN * cosA + dragN * sinA, sideForceN));

  // Speed-based rotational control rates (0 authority at 0 mph)
  const qAuth = Math.min(1.25, (vFwd / 9.5) * (vFwd / 9.5));
  const qYaw = Math.min(1.15, (vFwd / 10.5) * (vFwd / 10.5));
  const stallRoll = stallDepth > 0.2 && Math.abs(cmd.roll) > 0.08 ? Math.sign(cmd.roll) * 0.45 * stallDepth : 0;
  const targetWx = cmd.roll * 4.2 * qAuth + stallRoll;
  const targetWy = cmd.yaw * 2.6 * qYaw - betaRad * 4.5 * Math.min(1.2, vFwd / 8.0);

  let targetWz;
  if (zoomActive && heli._dlgZoomTimer < 0.95) {
    targetWz = (-0.12 - noseWorld[1]) * 2.8;
  } else if (stallDepth > 0.22) {
    const stallFrac = (stallDepth - 0.22) / 0.78;
    const isPushForward = cmd.pitch > 0;
    const pitchScale = isPushForward ? Math.max(0.75, qAuth) : qAuth * Math.max(0.15, 1 - stallFrac * 0.85);
    const passiveNoseDrop = Math.min(0, (-0.34 - noseWorld[1]) * 3.2 * stallFrac);
    targetWz = -cmd.pitch * 3.6 * pitchScale + passiveNoseDrop;
  } else {
    const trimAlpha = 0.026 + posCamber * 0.008 - negCamber * 0.024;
    const flapPitchTrim = -heavyBrakeNorm * 0.28 * Math.min(1.0, qAuth);
    const climbAttFade = cmd.pitch < 0 && vFwd < 15.0 ? Math.max(0.12, 1.0 - Math.max(0, (noseWorld[1] - 0.58) / 0.28)) : 1.0;
    targetWz = -cmd.pitch * 3.2 * qAuth * climbAttFade - (alphaRad - trimAlpha) * 2.8 * Math.min(1.0, qAuth) + flapPitchTrim;
  }

  return {
    axW: fWorld[0] / spec.mass,
    ayW: -ENV.G + fWorld[1] / spec.mass,
    azW: fWorld[2] / spec.mass,
    targetWx,
    targetWy,
    targetWz
  };
}
