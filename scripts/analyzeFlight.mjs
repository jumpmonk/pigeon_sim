#!/usr/bin/env node
import fs from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('Usage: ./scripts/analyzeFlight.mjs <path-to-pigeon-flight.json>');
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const frames = data.frames || [];
if (frames.length < 10) {
  console.error('Not enough frames in flight log.');
  process.exit(1);
}

const dur = frames[frames.length - 1].t - frames[0].t;
console.log(`=== FLIGHT LOG DEEP ANALYSIS (${dur.toFixed(2)}s | ${frames.length} steps @ ${Math.round(frames.length / Math.max(0.1, dur))} Hz) ===`);
console.log(`Model: ${data.meta?.model || 'unknown'} | Preset: ${data.meta?.preset || 'unknown'}\n`);

const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : NaN);
const minMax = (arr) => (arr.length ? [Math.min(...arr), Math.max(...arr)] : [0, 0]);

// 1. Stick excursion & symmetry check
const sCol = frames.map((f) => f.s[0]);
const sYaw = frames.map((f) => f.s[1]);
const sPitch = frames.map((f) => f.s[2]);
const sRoll = frames.map((f) => f.s[3]);
console.log('1. TX STICK EXCURSIONS (Normalized [-1, +1])');
console.log(`   Collective: [${minMax(sCol).map((v) => v.toFixed(2)).join(' .. ')}]`);
console.log(`   Pitch:      [${minMax(sPitch).map((v) => v.toFixed(2)).join(' .. ')}]`);
console.log(`   Roll:       [${minMax(sRoll).map((v) => v.toFixed(2)).join(' .. ')}]`);
console.log(`   Yaw:        [${minMax(sYaw).map((v) => v.toFixed(2)).join(' .. ')}]\n`);

// 2. Matched-bucket Upright vs Inverted Lift & Vertical Speed
const buckets = {
  upLow: [],   // upright, +2..+6 deg
  invLow: [],  // inverted, -2..-6 deg
  upHigh: [],  // upright, +6..+14 deg
  invHigh: []  // inverted, -6..-14 deg
};

let upTime = 0, invTime = 0;
const rollReversalLagsMs = [], pitchReversalLagsMs = [];
const flipAltDeltas = [];
let flipStartY = null, flipStartUp = null, flipStartT = null;

for (let i = 1; i < frames.length; i++) {
  const prev = frames[i - 1];
  const cur = frames[i];
  const dt = Math.max(1e-4, cur.t - prev.t);
  if (cur.gnd || cur.hold) continue;

  const isUp = cur.m[1] >= 0;
  if (isUp) upTime += dt; else invTime += dt;

  const ay = (cur.v[1] - prev.v[1]) / dt + 9.80665;
  const speed = Math.hypot(cur.v[0], cur.v[1], cur.v[2]);

  // Compare low-speed (< 5 m/s) level flight so translational lift doesn't skew the ratio
  if (speed < 5.0) {
    if (cur.m[1] > 0.90 && cur.colDeg >= 2.0 && cur.colDeg < 6.0) buckets.upLow.push(ay / cur.colDeg);
    if (cur.m[1] < -0.90 && cur.colDeg <= -2.0 && cur.colDeg > -6.0) buckets.invLow.push(-ay / cur.colDeg);
    if (cur.m[1] > 0.90 && cur.colDeg >= 6.0) buckets.upHigh.push(ay / cur.colDeg);
    if (cur.m[1] < -0.90 && cur.colDeg <= -6.0) buckets.invHigh.push(-ay / cur.colDeg);
  }

  const nearFlat = Math.abs(cur.m[1]) > 0.88;
  if (nearFlat) {
    if (flipStartUp !== null && flipStartUp !== isUp && (cur.t - flipStartT) < 1.3) {
      flipAltDeltas.push({
        dir: isUp ? 'Inv -> Up ' : 'Up  -> Inv',
        dt: cur.t - flipStartT,
        dy: cur.p[1] - flipStartY
      });
    }
    flipStartY = cur.p[1];
    flipStartUp = isUp;
    flipStartT = cur.t;
  }

  if (Math.sign(prev.s[3]) !== Math.sign(cur.s[3]) && Math.abs(cur.s[3] - prev.s[3]) > 0.02) {
    for (let j = i; j < Math.min(frames.length, i + 40); j++) {
      if (Math.sign(frames[j].w[0]) === Math.sign(cur.s[3]) && Math.abs(frames[j].w[0]) > 0.05) {
        rollReversalLagsMs.push((frames[j].t - cur.t) * 1000);
        break;
      }
    }
  }
  if (Math.sign(prev.s[2]) !== Math.sign(cur.s[2]) && Math.abs(cur.s[2] - prev.s[2]) > 0.02) {
    for (let j = i; j < Math.min(frames.length, i + 40); j++) {
      if (Math.sign(-frames[j].w[2]) === Math.sign(cur.s[2]) && Math.abs(frames[j].w[2]) > 0.05) {
        pitchReversalLagsMs.push((frames[j].t - cur.t) * 1000);
        break;
      }
    }
  }
}

console.log('2. ATTITUDE TIME SPLIT');
console.log(`   Upright: ${upTime.toFixed(2)}s | Inverted: ${invTime.toFixed(2)}s\n`);

console.log('3. MATCHED-OPERATING-POINT LIFT SYMMETRY (Speed < 5 m/s, Level Attitude)');
console.log(`   Gentle Hover Band (2..6 deg):  Up=${avg(buckets.upLow).toFixed(3)} (n=${buckets.upLow.length}) vs Inv=${avg(buckets.invLow).toFixed(3)} (n=${buckets.invLow.length}) m/s^2/deg`);
console.log(`   Power Punch Band  (6..14 deg): Up=${avg(buckets.upHigh).toFixed(3)} (n=${buckets.upHigh.length}) vs Inv=${avg(buckets.invHigh).toFixed(3)} (n=${buckets.invHigh.length}) m/s^2/deg\n`);

console.log('4. STICK REVERSAL ZERO-CROSSING RESPONSE LAG');
console.log(`   Roll  avg lag: ${avg(rollReversalLagsMs).toFixed(1)} ms (${rollReversalLagsMs.length} reversals)`);
console.log(`   Pitch avg lag: ${avg(pitchReversalLagsMs).toFixed(1)} ms (${pitchReversalLagsMs.length} reversals)\n`);

console.log(`5. 180-DEG FLIP / ROLL ALTITUDE CHANGES (${flipAltDeltas.length} detected)`);
flipAltDeltas.forEach((f, idx) => {
  console.log(`   #${idx + 1} ${f.dir} in ${f.dt.toFixed(2)}s -> dAlt = ${f.dy >= 0 ? '+' : ''}${f.dy.toFixed(2)} m`);
});
