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

const MAIN_ROTOR_POINTS = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return Array.of(Math.cos(a) * 0.795, 0.20, Math.sin(a) * 0.795);
});

const TAIL_STRIKE_POINTS = Array.of(
  Array.of(-0.94, -0.22, 0.0),
  Array.of(-0.94, -0.036, -0.18),
  Array.of(-0.94, -0.036, 0.10),
  Array.of(-1.10, -0.036, -0.042),
  Array.of(-0.78, -0.036, -0.042),
  Array.of(-0.94, -0.19, -0.042)
);

export function computeGroundClearance(heli) {
  const sc = heli.heliModel === "qs1" ? 0.36 : 1.0;
  let maxPen = 0.16 * sc;
  const baseGround = terrainHeight(heli.x, heli.z);
  for (let i = 0; i < HULL_POINTS.length; i++) {
    const pt = HULL_POINTS[i];
    const w = Q.rotateVec(heli.q, Array.of(pt[0] * sc, pt[1] * sc, pt[2] * sc));
    const localGround = terrainHeight(heli.x + w[0], heli.z + w[2]);
    const offset = localGround - w[1] - baseGround;
    if (offset > maxPen) maxPen = offset;
  }
  return maxPen + 0.015 * sc;
}

export function checkRotorGroundStrikes(heli) {
  heli.tailStrikeJustHit = false;
  if (!heli.isHeliModel || heli.crashed || heli.rpm <= 120) return false;

  const strikeSc = heli.heliModel === "qs1" ? 0.36 : 1.0;
  if (!heli.tailStrike) {
    let maxTailPen = 0;
    for (let i = 0; i < TAIL_STRIKE_POINTS.length; i++) {
      const tp = TAIL_STRIKE_POINTS[i];
      const w = Q.rotateVec(heli.q, Array.of(tp[0] * strikeSc, tp[1] * strikeSc, tp[2] * strikeSc));
      const localGround = terrainHeight(heli.x + w[0], heli.z + w[2]);
      const pen = localGround - (heli.y + w[1]);
      if (pen > maxTailPen) maxTailPen = pen;
    }
    if (maxTailPen > 0) {
      heli.tailStrike = true;
      heli.tailStrikeJustHit = true;
      heli.tailStrikeGrace = 0.22;
      heli.y += maxTailPen + 0.12;
      heli.vy = Math.max(heli.vy, 2.0);
      if (heli.wz < 0) {
        heli.wz = 0.6;
        if (heli.attitude) heli.attitude.wz = 0.6;
      }
      return false;
    }
  }

  if ((heli.tailStrikeGrace || 0) > 0) return false;

  for (let i = 0; i < MAIN_ROTOR_POINTS.length; i++) {
    const mp = MAIN_ROTOR_POINTS[i];
    const w = Q.rotateVec(heli.q, Array.of(mp[0] * strikeSc, mp[1] * strikeSc, mp[2] * strikeSc));
    const localGround = terrainHeight(heli.x + w[0], heli.z + w[2]);
    if (heli.y + w[1] <= localGround) {
      heli.crashed = true;
      heli.payloadMass = 0;
      heli.rpm = 0;
      heli.vx = 0;
      heli.vy = 0;
      heli.vz = 0;
      return true;
    }
  }

  return false;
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
  if (checkRotorGroundStrikes(heli) || heli.tailStrikeJustHit) return;
  if ((heli.tailStrikeGrace || 0) > 0) {
    heli.y = groundY + computeGroundClearance(heli) + 0.05;
    heli.vy = Math.max(heli.vy, 1.0);
    return;
  }

  const gNorm = terrainNormal(heli.x, heli.z);
  const slopeCos = gNorm[1];
  const mastAlign = heli.mastWorld[0] * gNorm[0] + heli.mastWorld[1] * gNorm[1] + heli.mastWorld[2] * gNorm[2];
  const softTouchdown = Math.abs(heli.vy) < 7.5 && mastAlign > 0.72 && slopeCos > 0.78;

  if (verticalLift <= 9.81) alignHeliToGround(heli, dt);
  heli.y = groundY + computeGroundClearance(heli);
  heli.agl = 0;

  if (softTouchdown) {
    if (verticalLift <= 9.81) heli.vy = 0;
    heli.vx *= 0.85;
    heli.vz *= 0.85;
    if (Math.abs(heli.vx) < 0.35 && Math.abs(heli.vz) < 0.35 && verticalLift <= 9.81) {
      heli.grounded = true;
      heli.vx = 0;
      heli.vz = 0;
    }
  } else {
    heli.crashed = true;
    heli.rpm = 0;
    heli.vx = 0;
    heli.vy = 0;
    heli.vz = 0;
  }
}
