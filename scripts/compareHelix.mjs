#!/usr/bin/env node
import fs from 'node:fs';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

const threeUrl = pathToFileURL('./js/vendor/three.module.js').href;
register('data:text/javascript,' + encodeURIComponent(`
  export async function resolve(specifier, context, nextResolve) {
    if (specifier === 'three') return { url: '${threeUrl}', shortCircuit: true };
    return nextResolve(specifier, context);
  }
`));

const { HeliPhysics } = await import('../js/physics/heliPhysics.js');
const { Q, terrainHeight } = await import('../js/core/math.js');

globalThis.window = {};

const flyPath = process.argv[2] || `${process.env.HOME}/Library/HELI-X11/resources/flights/Demos/Kraken-3d-demo/Kraken-3d-demo.fly`;
if (!fs.existsSync(flyPath)) {
  console.error(`File not found: ${flyPath}`);
  process.exit(1);
}

const rawLines = fs.readFileSync(flyPath, 'utf8').split(/\r?\n/);
const frames = [];

for (let i = 0; i + 7 < rawLines.length; i += 9) {
  const r0 = rawLines[i].trim().split(/\s+/).map(Number);
  const r1 = rawLines[i + 1].trim().split(/\s+/).map(Number);
  const r2 = rawLines[i + 2].trim().split(/\s+/).map(Number);
  const pos = rawLines[i + 3].trim().split(/\s+/).map(Number);
  const vel = rawLines[i + 4].trim().split(/\s+/).map(Number);
  const ctrl = rawLines[i + 5].trim().split(/\s+/).map(Number);
  const tsRaw = Number(rawLines[i + 7].trim());
  if (r0.length < 3 || pos.length < 3 || vel.length < 6 || ctrl.length < 6 || !Number.isFinite(tsRaw)) continue;

  frames.push({
    tsRaw,
    m: [r0, r1, r2],
    x: pos[0], y: pos[1], z: pos[2],
    vx: vel[0], vy: vel[1], vz: vel[2],
    wx: vel[3], wy: vel[4], wz: vel[5],
    col: ctrl[0], yaw: ctrl[1], pitch: ctrl[2], roll: ctrl[3],
    colDeg: ctrl[4],
    rpm: Math.abs(ctrl[5]) * 60 / (2 * Math.PI)
  });
}

if (frames.length < 20) {
  console.error('Not enough valid frames parsed from .fly file.');
  process.exit(1);
}

// Compute actual dt from vertical kinematics (dy / vy) or timestamp scaling
let dtScale = 1e-8;
for (let i = 10; i < Math.min(frames.length - 1, 400); i++) {
  const dy = frames[i + 1].y - frames[i].y;
  const dts = frames[i + 1].tsRaw - frames[i].tsRaw;
  if (Math.abs(frames[i].vy) > 1.5 && Math.abs(dy) > 0.01 && dts > 0) {
    dtScale = (dy / frames[i].vy) / dts;
    break;
  }
}

console.log(`=== HELI-X vs PIGEON SIM SIDE-BY-SIDE BENCHMARK ===`);
console.log(`Source: ${flyPath.split('/').pop()} (${frames.length} frames, duration ~${((frames.at(-1).tsRaw - frames[0].tsRaw) * dtScale).toFixed(1)}s)\n`);

// 1. Compare HELI-X's observed physical metrics across the recording
let hxMaxRollRate = 0, hxMaxPitchRate = 0, hxMaxYawRate = 0;
let hxUpColSamples = [], hxInvColSamples = [];
let hxMaxClimbVy = 0, hxMaxSpeed = 0;

for (let i = 1; i < frames.length; i++) {
  const f = frames[i];
  const prev = frames[i - 1];
  const dt = Math.max(1e-4, (f.tsRaw - prev.tsRaw) * dtScale);
  const ay = (f.vy - prev.vy) / dt + 9.80665;
  const spd = Math.hypot(f.vx, f.vy, f.vz);

  hxMaxRollRate = Math.max(hxMaxRollRate, Math.abs(f.wx) * 180 / Math.PI);
  hxMaxPitchRate = Math.max(hxMaxPitchRate, Math.abs(f.wz) * 180 / Math.PI);
  hxMaxYawRate = Math.max(hxMaxYawRate, Math.abs(f.wy) * 180 / Math.PI);
  hxMaxClimbVy = Math.max(hxMaxClimbVy, Math.abs(f.vy));
  hxMaxSpeed = Math.max(hxMaxSpeed, spd);

  const upY = f.m[1][1];
  if (spd < 5.0 && Math.abs(ay - 9.80665) < 1.5) {
    if (upY > 0.92 && f.colDeg > 1.0 && f.colDeg < 8.0) hxUpColSamples.push(f.colDeg);
    if (upY < -0.92 && f.colDeg < -1.0 && f.colDeg > -8.0) hxInvColSamples.push(Math.abs(f.colDeg));
  }
}

const avg = (a) => a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN;

// 2. Open-loop Windowed Replay: feed HELI-X's exact stick commands into PIGEON SIM over 1.0s maneuver windows
const SUB_DT = 1 / 240;
let rateErrSum = 0, rateSamples = 0;
let vertAccelErrSum = 0, vertSamples = 0;
let horizSpeedErrSum = 0, horizSamples = 0;

const groundY = terrainHeight(0, 0);
const stepFrames = Math.max(1, Math.round(1.0 / Math.max(0.005, (frames[10].tsRaw - frames[9].tsRaw) * dtScale)));

for (let start = 30; start + stepFrames < frames.length; start += stepFrames) {
  const f0 = frames[start];
  if (f0.y < 0.8 || f0.rpm < 1200) continue;

  const sim = new HeliPhysics();
  sim.applyConfig({
    rpm: Math.max(1400, Math.min(2450, Math.round(f0.rpm))),
    style: 85,
    maxCollectiveDeg: 14.0,
    cyclicRate: Math.round(Math.max(420, Math.min(650, hxMaxRollRate))),
    yawRate: Math.round(Math.max(500, Math.min(850, hxMaxYawRate))),
    collectiveExpo: 0,
    cyclicExpo: 25,
    yawExpo: 25
  });
  sim.reset(true);
  sim.grounded = false;
  sim.x = f0.x;
  sim.y = groundY + f0.y;
  sim.z = f0.z;
  sim.vx = f0.vx;
  sim.vy = f0.vy;
  sim.vz = f0.vz;
  sim.wx = f0.wx;
  sim.wy = f0.wy;
  sim.wz = f0.wz;
  sim.rpm = f0.rpm;
  sim.attitude.wx = f0.wx;
  sim.attitude.wy = f0.wy;
  sim.attitude.wz = f0.wz;

  // Convert HELI-X 3x3 matrix to quaternion
  const m = f0.m;
  const tr = m[0][0] + m[1][1] + m[2][2];
  let qw, qx, qy, qz;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1.0) * 2;
    qw = 0.25 * s;
    qx = (m[2][1] - m[1][2]) / s;
    qy = (m[0][2] - m[2][0]) / s;
    qz = (m[1][0] - m[0][1]) / s;
  } else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
    const s = Math.sqrt(1.0 + m[0][0] - m[1][1] - m[2][2]) * 2;
    qw = (m[2][1] - m[1][2]) / s;
    qx = 0.25 * s;
    qy = (m[0][1] + m[1][0]) / s;
    qz = (m[0][2] + m[2][0]) / s;
  } else if (m[1][1] > m[2][2]) {
    const s = Math.sqrt(1.0 + m[1][1] - m[0][0] - m[2][2]) * 2;
    qw = (m[0][2] - m[2][0]) / s;
    qx = (m[0][1] + m[1][0]) / s;
    qy = 0.25 * s;
    qz = (m[1][2] + m[2][1]) / s;
  } else {
    const s = Math.sqrt(1.0 + m[2][2] - m[0][0] - m[1][1]) * 2;
    qw = (m[1][0] - m[0][1]) / s;
    qx = (m[0][2] + m[2][0]) / s;
    qy = (m[1][2] + m[2][1]) / s;
    qz = 0.25 * s;
  }
  sim.q = Q.norm([qw, qx, qy, qz]);
  sim.mastWorld = Q.rotateVec(sim.q, [0, 1, 0]);
  sim.upright = sim.mastWorld[1] >= 0;

  for (let k = start; k < start + stepFrames - 1; k++) {
    const fk = frames[k];
    const fkNext = frames[k + 1];
    const segDt = Math.min(0.05, Math.max(0.001, (fkNext.tsRaw - fk.tsRaw) * dtScale));
    const subSteps = Math.max(1, Math.round(segDt / SUB_DT));
    const hDt = segDt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      sim.step(hDt, { col: fk.col, yaw: fk.yaw, pitch: -fk.pitch, roll: fk.roll }, 0);
    }

    const hxRateDeg = Math.hypot(fkNext.wx, fkNext.wy, fkNext.wz) * 180 / Math.PI;
    const simRateDeg = Math.hypot(sim.wx, sim.wy, sim.wz) * 180 / Math.PI;
    rateErrSum += Math.abs(simRateDeg - hxRateDeg);
    rateSamples++;

    vertAccelErrSum += Math.abs(sim.vy - fkNext.vy);
    vertSamples++;

    const hxHoriz = Math.hypot(fkNext.vx, fkNext.vz);
    const simHoriz = Math.hypot(sim.vx, sim.vz);
    horizSpeedErrSum += Math.abs(simHoriz - hxHoriz);
    horizSamples++;
  }
}

console.log('1. HELI-X RECORDED FLIGHT ENVELOPE');
console.log(`   Hover Collective: Upright=${avg(hxUpColSamples).toFixed(2)} deg | Inverted=${avg(hxInvColSamples).toFixed(2)} deg`);
console.log(`   Peak Rates:       Roll=${hxMaxRollRate.toFixed(0)} deg/s | Pitch=${hxMaxPitchRate.toFixed(0)} deg/s | Yaw=${hxMaxYawRate.toFixed(0)} deg/s`);
console.log(`   Peak Kinematics:  Max Vertical Vel=${hxMaxClimbVy.toFixed(1)} m/s | Max Airspeed=${hxMaxSpeed.toFixed(1)} m/s\n`);

console.log('2. 1.0s OPEN-LOOP STICK REPLAY COMPARISON (PIGEON SIM vs HELI-X)');
console.log(`   Angular Rate Mean Abs Error:   ${(rateErrSum / Math.max(1, rateSamples)).toFixed(1)} deg/s`);
console.log(`   Vertical Velocity MAE (1.0s):  ${(vertAccelErrSum / Math.max(1, vertSamples)).toFixed(2)} m/s`);
console.log(`   Horizontal Speed MAE (1.0s):   ${(horizSpeedErrSum / Math.max(1, horizSamples)).toFixed(2)} m/s`);
