import { Q, terrainHeight } from '../core/math.js';
import { getLaunchPadState, getPadForward } from '../core/launchPad.js';
import { shapeStick } from './aero.js';
import { computeGroundClearance } from './groundContact.js';

const DEG_TO_RAD = Math.PI / 180;

export function stepRadioBench(heli, dt, sticks) {
  if (heli.grounded || heli.crashed) {
    heli.levelAttitude(getLaunchPadState().heading);
  }
  heli.crashed = false;
  heli.grounded = false;
  heli.vx = 0;
  heli.vy = 0;
  heli.vz = 0;

  const { fx, fz } = getPadForward();
  const hoverX = heli.pilotPos.x + fx * 5.5;
  const hoverZ = heli.pilotPos.z + fz * 5.5;
  const groundY = terrainHeight(hoverX, hoverZ);
  heli.x = hoverX;
  heli.z = hoverZ;
  heli.agl = 1.6;
  heli.y = groundY + computeGroundClearance(heli) + heli.agl;

  const shapedCol = shapeStick(sticks.col, heli.collectiveExpo);
  heli.collectiveDeg = shapedCol * heli.maxCollectiveDeg;

  const targetRpm = heli.hold ? 0 : heli.targetRpm;
  heli.rpm += (targetRpm - heli.rpm) * Math.min(1, dt * 8.0);

  const maxCyclicRad = heli.cyclicRateDeg * DEG_TO_RAD * 0.65;
  const maxYawRad = heli.yawRateDeg * DEG_TO_RAD * 0.65;
  const rx = sticks.roll * maxCyclicRad;
  const ry = sticks.yaw * maxYawRad;
  const rz = -sticks.pitch * maxCyclicRad;

  if (Math.abs(rx) > 0.001) heli.q = Q.norm(Q.mul(heli.q, Q.fromAxisAngle(1, 0, 0, rx * dt)));
  if (Math.abs(rz) > 0.001) heli.q = Q.norm(Q.mul(heli.q, Q.fromAxisAngle(0, 0, 1, rz * dt)));
  if (Math.abs(ry) > 0.001) heli.q = Q.norm(Q.mul(heli.q, Q.fromAxisAngle(0, 1, 0, ry * dt)));

  heli.mastWorld = Q.rotateVec(heli.q, Array.of(0, 1, 0));
  heli.upright = heli.mastWorld[1] >= 0;
  heli.statusMsg = 'RADIO BENCH PREVIEW • Live Stick & Switch Test';
}
