import { Q, terrainHeight, terrainNormal } from '../core/math.js';

const HULL_POINTS = Array.of(
  Array.of(0.32, -0.25, 0.14),
  Array.of(0.32, -0.25, -0.14),
  Array.of(-0.31, -0.25, 0.14),
  Array.of(-0.31, -0.25, -0.14),
  Array.of(0.0, 0.25, 0.0),
  Array.of(0.62, 0.02, 0.0),
  Array.of(-0.94, 0.18, 0.0),
  Array.of(-0.94, -0.08, 0.0),
  Array.of(0.0, 0.02, 0.16),
  Array.of(0.0, 0.02, -0.16)
);

export function computeGroundClearance(heli) {
  let maxPen = 0.16;
  const baseGround = terrainHeight(heli.x, heli.z);
  for (let i = 0; i < HULL_POINTS.length; i++) {
    const w = Q.rotateVec(heli.q, HULL_POINTS[i]);
    const localGround = terrainHeight(heli.x + w[0], heli.z + w[2]);
    const offset = localGround - w[1] - baseGround;
    if (offset > maxPen) maxPen = offset;
  }
  return maxPen + 0.015;
}

export function alignHeliToGround(heli, dt) {
  const n = terrainNormal(heli.x, heli.z);
  const m = heli.mastWorld;
  const mastDot = m[0] * n[0] + m[1] * n[1] + m[2] * n[2];

  let bodyUp = m;
  if (mastDot < -0.55) {
    bodyUp = Array.of(-m[0], -m[1], -m[2]);
  } else if (Math.abs(mastDot) <= 0.55) {
    const right = Q.rotateVec(heli.q, Array.of(0, 0, 1));
    const rDot = right[0] * n[0] + right[1] * n[1] + right[2] * n[2];
    bodyUp = rDot >= 0 ? right : Array.of(-right[0], -right[1], -right[2]);
  }

  const cx = bodyUp[1] * n[2] - bodyUp[2] * n[1];
  const cy = bodyUp[2] * n[0] - bodyUp[0] * n[2];
  const cz = bodyUp[0] * n[1] - bodyUp[1] * n[0];
  const sinAngle = Math.hypot(cx, cy, cz);
  if (sinAngle > 1e-4) {
    const dot = Math.max(-1, Math.min(1, bodyUp[0] * n[0] + bodyUp[1] * n[1] + bodyUp[2] * n[2]));
    const angle = Math.atan2(sinAngle, dot);
    const step = angle * Math.min(1, dt * 20);
    const inv = 1 / sinAngle;
    const rot = Q.fromAxisAngle(cx * inv, cy * inv, cz * inv, step);
    heli.q = Q.norm(Q.mul(rot, heli.q));
    heli.mastWorld = Q.rotateVec(heli.q, Array.of(0, 1, 0));
    heli.upright = heli.mastWorld[1] >= 0;
  }
}

export function resolveGroundTouchdown(heli, dt, groundY, verticalLift) {
  const gNorm = terrainNormal(heli.x, heli.z);
  const slopeCos = gNorm[1];
  const mastAlign = heli.mastWorld[0] * gNorm[0] + heli.mastWorld[1] * gNorm[1] + heli.mastWorld[2] * gNorm[2];
  const softTouchdown = Math.abs(heli.vy) < 7.5 && mastAlign > 0.72 && slopeCos > 0.78;

  alignHeliToGround(heli, dt);
  heli.y = groundY + computeGroundClearance(heli);
  heli.agl = 0;

  if (softTouchdown) {
    heli.vy = 0;
    heli.vx *= 0.85;
    heli.vz *= 0.85;
    if (Math.abs(heli.vx) < 0.35 && Math.abs(heli.vz) < 0.35 && verticalLift <= 9.81) {
      heli.grounded = true;
      heli.vx = 0;
      heli.vz = 0;
      if (heli.hold) {
        heli.statusMsg = `CLEAN 700-CLASS AUTO LANDING (${Math.round(heli.rpm)} RPM) — Press R to reset`;
      }
    }
  } else {
    heli.crashed = true;
    heli.rpm = 0;
    const sink = Math.abs(heli.vy).toFixed(1);
    heli.vx = 0;
    heli.vy = 0;
    heli.vz = 0;
    heli.statusMsg = slopeCos <= 0.78
      ? 'ROLLOVER — Terrain too steep to land! Press R to reset'
      : `ROTOR STRIKE / IMPACT (Sink: ${sink} m/s) — Press R to reset`;
  }
}
