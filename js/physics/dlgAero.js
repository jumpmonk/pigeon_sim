import { Q, terrainHeight, getWindShearFactor, getWindVectorXZ } from '../core/math.js';
import { getLaunchPadState, getPadForward, getPilotStandPos } from '../core/launchPad.js';
import { setDlgThermalsActive, stepThermals, sampleThermalUpdraft } from './thermals.js';
import { computeDlgForcesAndMoments } from './dlgPolar.js';

export function isDlgModel(model) {
  return String(model || '').startsWith('dlg_');
}

export function resetDlgReady(heli) {
  const pad = getLaunchPadState();
  const stand = getPilotStandPos(6.0);
  const { fx, fz } = getPadForward();

  heli.x = stand.x + fx * 2.4;
  heli.z = stand.z + fz * 2.4;
  const groundY = terrainHeight(heli.x, heli.z);
  heli.y = groundY + 0.04;
  heli.agl = 0;
  heli.grounded = true;
  heli.crashed = false;
  heli.hold = true;
  heli.rpm = 0;
  heli.targetRpm = 0;
  heli.collectiveDeg = 0;
  heli.dlgCamberPresetDeg = 0;
  heli.dlgStall = 0;
  heli._dlgZoomTimer = 0;

  heli.q = Q.norm(Q.fromAxisAngle(0, 1, 0, pad.heading - Math.PI * 0.5));
  heli.mastWorld = Q.rotateVec(heli.q, Array.of(0, 1, 0));
  heli.upright = true;
  heli.vx = 0;
  heli.vy = 0;
  heli.vz = 0;
  heli.wx = 0;
  heli.wy = 0;
  heli.wz = 0;
  heli.airspeed = 0;
  heli.dlgFwdAirspeed = 0;
  heli.statusMsg = "DLG Ready — Flip TH → Run [Space] to Launch";
}

export function resetDlgLaunch(heli) {
  const pad = getLaunchPadState();
  const stand = getPilotStandPos(6.0);
  const { fx, fz } = getPadForward();

  heli.x = stand.x + fx * 2.4;
  heli.z = stand.z + fz * 2.4;
  const groundY = terrainHeight(heli.x, heli.z);
  heli.y = groundY + 1.65;
  heli.agl = 1.65;
  heli.grounded = false;
  heli.crashed = false;
  heli.hold = false;
  heli.rpm = 0;
  heli.targetRpm = 0;
  heli.collectiveDeg = 0;
  heli.dlgStall = 0;

  const is10m = heli.heliModel === "dlg_10m";
  const is25m = heli.heliModel === "dlg_15m_pink";
  const launchPitchDeg = is25m ? 68 : 70;
  const launchSpd = is10m ? 38.0 : is25m ? 60.0 : 45.5;
  const zoomDur = is10m ? 2.35 : is25m ? 3.40 : 2.75;

  const yawQuat = Q.fromAxisAngle(0, 1, 0, pad.heading - Math.PI * 0.5);
  const pitchUpQuat = Q.fromAxisAngle(0, 0, 1, (launchPitchDeg * Math.PI) / 180);
  heli.q = Q.norm(Q.mul(yawQuat, pitchUpQuat));
  heli.mastWorld = Q.rotateVec(heli.q, Array.of(0, 1, 0));
  heli.upright = true;
  heli.wx = 0;
  heli.wy = 0;
  heli.wz = 0;

  const nose = Q.rotateVec(heli.q, Array.of(1, 0, 0));
  heli.vx = nose[0] * launchSpd;
  heli.vy = nose[1] * launchSpd;
  heli.vz = nose[2] * launchSpd;
  heli.airspeed = launchSpd;
  heli.dlgFwdAirspeed = launchSpd;
  heli._dlgZoomTimer = zoomDur;
  heli.statusMsg = is10m
    ? "DLG 1.0M Discus Launch → 55m (180 ft)"
    : is25m
      ? "DLG 2.5M Hi-Start Launch → 110m (360 ft)"
      : "DLG 1.5M Discus Launch → 75m (246 ft)";
}

export function stepDlgPhysics(heli, dt, sticks, windMph) {
  const frameDt = Math.max(1e-4, Math.min(0.05, dt || 1 / 60));
  const cmd = sticks || { col: 0, roll: 0, pitch: 0, yaw: 0 };

  setDlgThermalsActive(true);
  stepThermals(frameDt, windMph);

  const groundY = terrainHeight(heli.x, heli.z);
  const baseCamberDeg = Math.max(-1, Math.min(1, -cmd.col)) * 8.0;
  const presetDeg = Number(heli.dlgCamberPresetDeg) || 0;
  heli.collectiveDeg = Math.max(-8.0, Math.min(10.0, baseCamberDeg + presetDeg));

  if (heli.grounded) {
    heli.vx = 0;
    heli.vy = 0;
    heli.vz = 0;
    heli.wx = 0;
    heli.wy = 0;
    heli.wz = 0;
    heli.airspeed = 0;
    heli.dlgFwdAirspeed = 0;
    heli.dlgStall = 0;
    heli.y = groundY + 0.04;
    heli.agl = 0;
    return;
  }

  const SUBSTEPS = 4;
  const h = frameDt / SUBSTEPS;

  for (let s = 0; s < SUBSTEPS; s++) {
    if ((heli._dlgZoomTimer || 0) > 0) {
      heli._dlgZoomTimer = Math.max(0, heli._dlgZoomTimer - h);
    }
    const noseWorld = Q.rotateVec(heli.q, Array.of(1, 0, 0));
    const curGround = terrainHeight(heli.x, heli.z);
    const shear = getWindShearFactor(Math.max(0, heli.y - curGround));
    const windVec = getWindVectorXZ(windMph * shear);
    const aglNow = Math.max(0, heli.y - curGround);
    const slopeX = typeof heli.terrainSlope === 'number' ? heli.terrainSlope : 0;
    const slopeZ = typeof heli.terrainSlopeZ === 'number' ? heli.terrainSlopeZ : 0;
    const ridge = -(windVec.vx * slopeX + windVec.vz * slopeZ) * Math.exp(-aglNow / 26) * 0.95;
    const thermal = sampleThermalUpdraft(heli.x, heli.z, aglNow);

    const out = computeDlgForcesAndMoments(
      heli,
      cmd,
      { relVx: heli.vx - windVec.vx, relVy: heli.vy - ridge - thermal, relVz: heli.vz - windVec.vz },
      { ridge, thermal },
      noseWorld,
      h
    );

    heli.wx += (out.targetWx - heli.wx) * 14.0 * h;
    heli.wy += (out.targetWy - heli.wy) * 12.0 * h;
    heli.wz += (out.targetWz - heli.wz) * 14.0 * h;

    heli.vx += out.axW * h;
    heli.vy += out.ayW * h;
    heli.vz += out.azW * h;
    heli.x += heli.vx * h;
    heli.y += heli.vy * h;
    heli.z += heli.vz * h;

    const wMag = Math.hypot(heli.wx, heli.wy, heli.wz);
    if (wMag > 1e-6) {
      const invW = 1 / wMag;
      heli.q = Q.norm(Q.mul(heli.q, Q.fromAxisAngle(heli.wx * invW, heli.wy * invW, heli.wz * invW, wMag * h)));
    }
    heli.mastWorld = Q.rotateVec(heli.q, Array.of(0, 1, 0));
    heli.upright = heli.mastWorld[1] >= 0;

    const curGroundY = terrainHeight(heli.x, heli.z);
    if (heli.y <= curGroundY + 0.04) {
      heli.y = curGroundY + 0.04;
      heli.agl = 0;
      heli.grounded = true;
      heli.vx = 0;
      heli.vy = 0;
      heli.vz = 0;
      heli.wx = 0;
      heli.wy = 0;
      heli.wz = 0;
      heli.dlgStall = 0;
      break;
    }
    heli.agl = heli.y - curGroundY;
  }
}
