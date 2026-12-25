import { HeliPhysics } from '../js/physics/heliPhysics.js';
import { Q, terrainHeight } from '../js/core/math.js';

globalThis.window = {};
const DT = 1 / 120;

function makeHeli({ inverted = false, rpm = 2300, agl = 30 } = {}) {
  const h = new HeliPhysics();
  h.applyConfig({ rpm, style: 85, maxCollectiveDeg: 14.0, cyclicRate: 490, yawRate: 765, collectiveExpo: 0, cyclicExpo: 32, yawExpo: 50 });
  h.reset();
  h.grounded = false;
  h.x = 0;
  h.z = 0;
  h.y = terrainHeight(0, 0) + agl;
  h.agl = agl;
  h.vx = 0;
  h.vy = 0;
  h.vz = 0;
  if (inverted) {
    h.q = Q.norm(Q.fromAxisAngle(1, 0, 0, Math.PI));
    h.mastWorld = Q.rotateVec(h.q, [0, 1, 0]);
    h.upright = false;
  }
  return h;
}

function stepMany(heli, seconds, stickFn, windMph = 0) {
  const steps = Math.round(seconds / DT);
  let minVy = Infinity, maxVy = -Infinity;
  let maxRate = 0, overshootRate = 0;
  for (let i = 0; i < steps; i++) {
    const t = i * DT;
    const sticks = stickFn(t, heli);
    heli.step(DT, sticks, windMph);
    minVy = Math.min(minVy, heli.vy);
    maxVy = Math.max(maxVy, heli.vy);
    const rate = Math.hypot(heli.wx, heli.wz);
    if (t < 0.35) maxRate = Math.max(maxRate, rate);
    if (t >= 0.42) overshootRate = Math.max(overshootRate, rate);
  }
  return { minVy, maxVy, maxRate, overshootRate };
}

console.log('=== PIGEON SIM FBL-V2 EXPANDED PHYSICS AUDIT ===\n');

// 1. Upright vs Inverted Hover Balance
function findHoverCol(inverted) {
  let lo = -1, hi = 1;
  for (let iter = 0; iter < 18; iter++) {
    const mid = (lo + hi) * 0.5;
    const h = makeHeli({ inverted, agl: 30 });
    stepMany(h, 1.5, () => ({ col: mid, yaw: 0, pitch: 0, roll: 0 }));
    const movesAwayFromGround = inverted ? h.vy < 0 : h.vy > 0;
    if (movesAwayFromGround) hi = mid; else lo = mid;
  }
  const col = (lo + hi) * 0.5;
  const h = makeHeli({ inverted, agl: 30 });
  stepMany(h, 2.0, () => ({ col, yaw: 0, pitch: 0, roll: 0 }));
  return { colStick: col, colDeg: col * 14.0, finalVy: h.vy };
}

const upHover = findHoverCol(false);
const invHover = findHoverCol(true);
console.log('1. UPRIGHT vs INVERTED HOVER SYMMETRY (2300 RPM)');
console.log(`   Upright  Hover: stick=${upHover.colStick.toFixed(4)} (${upHover.colDeg.toFixed(2)} deg) | vy=${upHover.finalVy.toFixed(3)} m/s`);
console.log(`   Inverted Hover: stick=${invHover.colStick.toFixed(4)} (${invHover.colDeg.toFixed(2)} deg) | vy=${invHover.finalVy.toFixed(3)} m/s`);
console.log(`   Symmetry Delta: ${Math.abs(Math.abs(upHover.colDeg) - Math.abs(invHover.colDeg)).toFixed(3)} deg (target: < 0.05 deg)\n`);

// 2. Full Collective Punch
const hUpPunch = makeHeli({ inverted: false, agl: 30 });
stepMany(hUpPunch, 1.0, () => ({ col: 1.0, yaw: 0, pitch: 0, roll: 0 }));
const hInvPunch = makeHeli({ inverted: true, agl: 30 });
stepMany(hInvPunch, 1.0, () => ({ col: -1.0, yaw: 0, pitch: 0, roll: 0 }));
console.log('2. FULL COLLECTIVE PUNCH (1.0s @ 2300 RPM)');
console.log(`   Upright  +14 deg: vy=${hUpPunch.vy.toFixed(2)} m/s | climb=${(hUpPunch.y - (terrainHeight(0, 0) + 30)).toFixed(2)} m`);
console.log(`   Inverted -14 deg: vy=${hInvPunch.vy.toFixed(2)} m/s | climb=${(hInvPunch.y - (terrainHeight(0, 0) + 30)).toFixed(2)} m\n`);

// 3. Collective Drop / Vertical Damping
const hStop = makeHeli({ inverted: false, agl: 30 });
stepMany(hStop, 2.0, (t) => ({ col: t < 1.0 ? 1.0 : 0.0, yaw: 0, pitch: 0, roll: 0 }));
console.log('3. COLLECTIVE DROP / VERTICAL DAMPING (1.0s +14 deg -> 1.0s 0 deg)');
console.log(`   Remaining vy after 1.0s at 0 deg: ${hStop.vy.toFixed(2)} m/s\n`);

// 4. Cyclic Stop & Bounce
const hRoll = makeHeli({ inverted: false, agl: 30 });
const rollStats = stepMany(hRoll, 0.75, (t) => ({ col: upHover.colStick, yaw: 0, pitch: 0, roll: t < 0.35 ? 1.0 : 0.0 }));
console.log('4. CYCLIC STOP & BOUNCE (0.35s full roll -> 0.40s release)');
console.log(`   Peak Roll Rate: ${(rollStats.maxRate * 180 / Math.PI).toFixed(1)} deg/s | Residual after 70ms: ${(rollStats.overshootRate * 180 / Math.PI).toFixed(2)} deg/s\n`);

// 7. Half-Piroflip Plane Retention (180-deg yaw spin + world-pitched 180-deg flip)
// Pilot spins yaw at 360 deg/s for 0.50s (180 deg) while stirring cyclic at yaw rate to flip around world X axis
const hPiro = makeHeli({ inverted: false, agl: 40 });
const yawCmd = 0.74; // ~360 deg/s after yawExpo=50
const flipDur = 0.50;
stepMany(hPiro, flipDur, (t, h) => {
  const psi = h.wy * t; // body yaw angle rotated so far
  const cyclicAmp = 0.85; // ~360 deg/s cyclic flip rate
  return {
    col: upHover.colStick * Math.cos(Math.PI * (t / flipDur)),
    yaw: yawCmd,
    pitch: Math.cos(psi) * cyclicAmp,
    roll: Math.sin(psi) * cyclicAmp
  };
});
const offAxisTiltDeg = Math.acos(Math.max(-1, Math.min(1, Math.abs(hPiro.mastWorld[1])))) * (180 / Math.PI);
console.log('7. HALF-PIROFLIP PLANE RETENTION (0.50s 180-deg pirouette + cyclic flip)');
console.log(`   Final Mast Vector: [${hPiro.mastWorld.map((v) => v.toFixed(3)).join(', ')}] (ideal inverted: [0, -1, 0])`);
console.log(`   Off-Axis Skew Error: ${offAxisTiltDeg.toFixed(1)} deg (target: < 5.0 deg)\n`);

// 8. Cyclic Sinusoidal Frequency Response (2.0 Hz Tic-Toc / Piro-Stir Phase Lag & Gain)
const hFreq = makeHeli({ inverted: false, agl: 40 });
const freqHz = 2.0;
const omegaFreq = 2 * Math.PI * freqHz;
let peakCmd = 0, peakResp = 0;
let lastCmdZeroT = 0, lagMsSum = 0, lagCount = 0;
let prevCmd = 0, prevResp = 0;
const totalT = 2.0;
for (let i = 0; i < Math.round(totalT / DT); i++) {
  const t = i * DT;
  const rollStick = 0.8 * Math.sin(omegaFreq * t);
  hFreq.step(DT, { col: upHover.colStick, yaw: 0, pitch: 0, roll: rollStick }, 0);
  if (t > 0.5) {
    peakCmd = Math.max(peakCmd, Math.abs(rollStick));
    peakResp = Math.max(peakResp, Math.abs(hFreq.wx));
    if (prevCmd <= 0 && rollStick > 0) lastCmdZeroT = t;
    if (prevResp <= 0 && hFreq.wx > 0 && lastCmdZeroT > 0) {
      lagMsSum += (t - lastCmdZeroT) * 1000;
      lagCount++;
    }
  }
  prevCmd = rollStick;
  prevResp = hFreq.wx;
}
const maxExpectedWx = (0.8 * (1 - 0.30) + Math.pow(0.8, 3) * 0.30) * (490 * Math.PI / 180) * (2300 / 2250);
const gainPct = (peakResp / Math.max(1e-4, maxExpectedWx)) * 100;
const avgLagMs = lagCount > 0 ? lagMsSum / lagCount : 0;
console.log('8. CYCLIC 2.0 Hz TIC-TOC / PIRO-STIR TRACKING');
console.log(`   Rate Amplitude Retained: ${gainPct.toFixed(1)}% (target: > 92%) | Phase Lag: ${avgLagMs.toFixed(1)} ms (target: < 12 ms)\n`);

// 9. Diagonal 45-deg Cyclic Purity (Roll + Pitch equal input)
const hDiag = makeHeli({ inverted: false, agl: 40 });
stepMany(hDiag, 0.35, () => ({ col: upHover.colStick, yaw: 0, pitch: 0.707, roll: 0.707 }));
const rollPitchDiffDeg = Math.abs(Math.abs(hDiag.wx) - Math.abs(hDiag.wz)) * (180 / Math.PI);
console.log('9. DIAGONAL 45-DEG CYCLIC PURITY');
console.log(`   |wx|=${(Math.abs(hDiag.wx) * 180 / Math.PI).toFixed(1)} deg/s vs |wz|=${(Math.abs(hDiag.wz) * 180 / Math.PI).toFixed(1)} deg/s | Skew: ${rollPitchDiffDeg.toFixed(2)} deg/s\n`);

// 10. High-Speed Forward Flight Pitch Stability (18 m/s forward, centered cyclic)
const hFwd = makeHeli({ inverted: false, agl: 40 });
hFwd.vx = 18.0; // nose points along +X at heading=0? Let's align nose with +X
hFwd.q = Q.norm(Q.fromAxisAngle(0, 1, 0, 0));
stepMany(hFwd, 1.5, () => ({ col: upHover.colStick, yaw: 0, pitch: 0, roll: 0 }));
const pitchDriftDeg = Math.asin(Math.max(-1, Math.min(1, hFwd.mastWorld[0]))) * (180 / Math.PI);
console.log('10. FORWARD FLIGHT STABILITY (18 m/s, sticks centered)');
console.log(`   Pitch Blowback Drift: ${pitchDriftDeg.toFixed(2)} deg | Speed retained: ${hFwd.vx.toFixed(2)} m/s`);

// 11. Full 360-deg Stationary Piroflip Spatial Drift (2 full piroflips = 2.0s)
const hSpot = makeHeli({ inverted: false, agl: 40 });
let psi = 0;
let maxSpotDrift = 0;
const piroDur = 2.0; // 2 flips @ 1.0s each
for (let i = 0; i < Math.round(piroDur / DT); i++) {
  const t = i * DT;
  psi += hSpot.wy * DT;
  const flipPhase = 2 * Math.PI * (t / 1.0); // 1 flip per second
  const cyclicAmp = 0.85;
  hSpot.step(DT, {
    col: upHover.colStick * Math.cos(flipPhase),
    yaw: 0.74, // ~360 deg/s
    pitch: Math.cos(psi) * cyclicAmp,
    roll: Math.sin(psi) * cyclicAmp
  }, 0);
  maxSpotDrift = Math.max(maxSpotDrift, Math.hypot(hSpot.x, hSpot.z));
}
console.log('\n11. STATIONARY 360-DEG PIROFLIP SPOT RETENTION (2.0s / 2 flips)');
console.log(`   Max Horizontal Drift from Spot: ${maxSpotDrift.toFixed(2)} m | Final Pos: (${hSpot.x.toFixed(2)}, ${hSpot.z.toFixed(2)})`);
console.log(`   Final Mast Vector: [${hSpot.mastWorld.map((v) => v.toFixed(3)).join(', ')}]`);

// 12. Stationary Pitch Tic-Toc Drift (2.0s @ 1.8 Hz)
const hTic = makeHeli({ inverted: false, agl: 40 });
let maxTicDrift = 0;
for (let i = 0; i < Math.round(2.0 / DT); i++) {
  const t = i * DT;
  const phase = 2 * Math.PI * 1.8 * t;
  hTic.step(DT, {
    col: 0.75 * Math.sin(phase),
    yaw: 0,
    pitch: 0.65 * Math.cos(phase),
    roll: 0
  }, 0);
  maxTicDrift = Math.max(maxTicDrift, Math.hypot(hTic.x, hTic.z));
}
console.log('\n12. STATIONARY PITCH TIC-TOC DRIFT (2.0s @ 1.8 Hz)');
console.log(`   Max Horizontal Drift: ${maxTicDrift.toFixed(2)} m | Altitude Delta: ${(hTic.y - (terrainHeight(0, 0) + 40)).toFixed(2)} m`);

// 13. Horizontal Hover Braking / Translational Damping (10 m/s initial drift, sticks centered)
const hBrake = makeHeli({ inverted: false, agl: 40 });
hBrake.vx = 10.0;
stepMany(hBrake, 2.0, () => ({ col: upHover.colStick, yaw: 0, pitch: 0, roll: 0 }));
console.log('\n13. HORIZONTAL TRANSLATIONAL DAMPING (10 m/s drift -> 2.0s centered sticks)');
console.log(`   Remaining Speed after 2.0s: ${hBrake.vx.toFixed(2)} m/s | Total Slide Distance: ${hBrake.x.toFixed(2)} m`);

// 14. Zero-Collective 360-deg Flip Drift (Isolates pure rotation vs thrust vectoring)
const hZeroFlip = makeHeli({ inverted: false, agl: 40 });
stepMany(hZeroFlip, 0.70, (t) => ({
  col: 0,
  yaw: 0,
  pitch: t < 0.62 ? 0.90 : 0,
  roll: 0
}));
console.log('\n14. ZERO-COLLECTIVE 360-DEG FLIP (Isolates non-thrust drift)');
console.log(`   Horizontal Drift: ${Math.hypot(hZeroFlip.x, hZeroFlip.z).toFixed(3)} m | Vertical Drift: ${(hZeroFlip.y - (terrainHeight(0, 0) + 40)).toFixed(2)} m`);

// 15. Active-Collective 180-deg Half-Flip Horizontal Impulse (Measures thrust-induced sideways shove)
const hHalfFlip = makeHeli({ inverted: false, agl: 40 });
stepMany(hHalfFlip, 0.45, (t) => ({
  col: t < 0.22 ? upHover.colStick : -upHover.colStick,
  yaw: 0,
  pitch: 0.85,
  roll: 0
}));
console.log('\n15. 180-DEG HALF-FLIP HORIZONTAL THRUST IMPULSE');
console.log(`   Horizontal Speed Acquired: ${Math.hypot(hHalfFlip.vx, hHalfFlip.vz).toFixed(2)} m/s | Drift: ${Math.hypot(hHalfFlip.x, hHalfFlip.z).toFixed(2)} m`);

// 16. Tilted 30-deg Pirouette Cone Drift (Checks whether body yaw flings a tilted heli sideways)
const hTiltPiro = makeHeli({ inverted: false, agl: 40 });
hTiltPiro.q = Q.norm(Q.fromAxisAngle(0, 0, 1, 30 * Math.PI / 180));
stepMany(hTiltPiro, 1.5, () => ({
  col: upHover.colStick * 1.15,
  yaw: -0.75,
  pitch: 0,
  roll: 0
}));
console.log('\n16. TILTED 30-DEG PIROUETTE CONE DRIFT (1.5s steady yaw at 30-deg tilt)');
console.log(`   Horizontal Speed Acquired: ${Math.hypot(hTiltPiro.vx, hTiltPiro.vz).toFixed(2)} m/s | Drift: ${Math.hypot(hTiltPiro.x, hTiltPiro.z).toFixed(2)} m`);

// 17. Stick-to-Rate Linearity Sweep (10%, 25%, 50%, 75%, 100% cyclic stick)
console.log('\n17. CYCLIC STICK-TO-RATE LINEARITY SWEEP (490 deg/s, 32% expo)');
for (const sMag of Array.of(0.10, 0.25, 0.50, 0.75, 1.00)) {
  const hLin = makeHeli({ inverted: false, agl: 40 });
  hLin.applyConfig({ cyclicRate: 490, cyclicExpo: 32 });
  stepMany(hLin, 0.25, () => ({ col: upHover.colStick, yaw: 0, pitch: 0, roll: sMag }));
  const actualDeg = (hLin.wx * 180) / Math.PI;
  const expectedCurve = (sMag * (1 - 0.32) + Math.pow(sMag, 3) * 0.32) * 490 * (2300 / 2250);
  console.log(`   Stick ${(sMag * 100).toFixed(0).padStart(3)}% -> Actual=${actualDeg.toFixed(1).padStart(5)} deg/s | Expected=${expectedCurve.toFixed(1).padStart(5)} deg/s | Err=${(actualDeg - expectedCurve).toFixed(2)} deg/s`);
}

// 18. Smooth Triangle Ramp Damping Continuity (Detects stopMult discontinuity jump)
const hRamp = makeHeli({ inverted: false, agl: 40 });
hRamp.applyConfig({ cyclicRate: 490, cyclicExpo: 32 });
let prevWx = 0;
let prevAccel = 0;
let maxJerk = 0;
let maxJerkT = 0;
for (let i = 0; i < Math.round(1.0 / DT); i++) {
  const t = i * DT;
  const rollCmd = t < 0.5 ? (t / 0.5) * 0.7 : ((1.0 - t) / 0.5) * 0.7;
  hRamp.step(DT, { col: upHover.colStick, yaw: 0, pitch: 0, roll: rollCmd }, 0);
  const accel = (hRamp.wx - prevWx) / DT;
  if (i > 2) {
    const jerk = Math.abs(accel - prevAccel) / DT;
    if (jerk > maxJerk) { maxJerk = jerk; maxJerkT = t; }
  }
  prevWx = hRamp.wx;
  prevAccel = accel;
}
console.log('\n18. SMOOTH RAMP DAMPING CONTINUITY (0 -> 70% -> 0% over 1.0s)');
console.log(`   Peak Angular Jerk: ${(maxJerk * 180 / Math.PI).toFixed(0)} deg/s^3 at t=${maxJerkT.toFixed(3)}s (spike at t=0.500s = stopMult jump)`);

// 19. Cyclic + Collective Pitch Pumping Cross-Coupling (2.0 Hz collective pump during steady cyclic)
const hCouple = makeHeli({ inverted: false, agl: 40 });
hCouple.applyConfig({ cyclicRate: 490, cyclicExpo: 32 });
let maxParasiticYaw = 0;
for (let i = 0; i < Math.round(1.5 / DT); i++) {
  const t = i * DT;
  const colPump = Math.sin(2 * Math.PI * 2.0 * t);
  hCouple.step(DT, { col: colPump, yaw: 0, pitch: 0.30, roll: 0.40 }, 0);
  maxParasiticYaw = Math.max(maxParasiticYaw, Math.abs(hCouple.wy) * (180 / Math.PI));
}
console.log('\n19. CYCLIC + COLLECTIVE PUMPING CROSS-COUPLING');
console.log(`   Max Parasitic Yaw Rate (wy): ${maxParasiticYaw.toFixed(3)} deg/s (target: 0.000 deg/s)`);

// 20. Circular Cyclic Stir ("Swirl") Purity (1.5 Hz circle, 0 rudder, 2.0s)
const hSwirl = makeHeli({ inverted: false, agl: 40 });
hSwirl.applyConfig({ cyclicRate: 490, cyclicExpo: 32 });
let swirlYawMax = 0;
let minMastY = 1.0, maxMastY = -1.0;
for (let i = 0; i < Math.round(2.0 / DT); i++) {
  const t = i * DT;
  const ang = 2 * Math.PI * 1.5 * t;
  hSwirl.step(DT, { col: upHover.colStick * 1.08, yaw: 0, pitch: 0.45 * Math.sin(ang), roll: 0.45 * Math.cos(ang) }, 0);
  swirlYawMax = Math.max(swirlYawMax, Math.abs(hSwirl.wy) * (180 / Math.PI));
  if (t > 0.3) {
    minMastY = Math.min(minMastY, hSwirl.mastWorld[1]);
    maxMastY = Math.max(maxMastY, hSwirl.mastWorld[1]);
  }
}
console.log('\n20. CIRCULAR CYCLIC STIR ("SWIRL") CONE SYMMETRY (1.5 Hz, 0 rudder)');
console.log(`   Parasitic Yaw: ${swirlYawMax.toFixed(3)} deg/s | Mast Y Cone Band: [${minMastY.toFixed(3)}, ${maxMastY.toFixed(3)}] | End Drift: ${Math.hypot(hSwirl.x, hSwirl.z).toFixed(2)} m`);

// 21. Knife-Edge Horseshoe with Fast 180-deg Elevator Reversal (Nose-in -> Tail-first exit)
const hKnife = makeHeli({ inverted: false, agl: 40 });
hKnife.applyConfig({ cyclicRate: 490, cyclicExpo: 32, style: 85 });

// Start facing +X (left-to-right pass across pilot), rolled 90 deg right-side-down (mast pointing +Z toward pilot)
// and moving at 12 m/s along +X
hKnife.q = Q.norm(Q.fromAxisAngle(1, 0, 0, Math.PI * 0.5));
hKnife.mastWorld = Q.rotateVec(hKnife.q, [0, 1, 0]);
hKnife.vx = 12.0;

let maxCrossPlaneRollDeg = 0;
let maxParasiticYawDeg = 0;
let reversalPeakPitchDeg = 0;
let postReversalPitchDeg = 0;

// Phase A (0.00s -> 0.55s): Curve into horseshoe with moderate positive collective (centripetal pull toward +Z)
// Phase B (0.55s -> 0.92s): Fast 180-deg elevator reversal (pull back pitch so nose pitches through vertical to -X tail-first)
// Phase C (0.92s -> 1.35s): Exit tail-first along -X with negative collective to continue curving the horseshoe
const totalKnifeT = 1.35;
for (let i = 0; i < Math.round(totalKnifeT / DT); i++) {
  const t = i * DT;
  let pitchCmd = 0;
  let colCmd = 0.28; // lateral thrust to curve horseshoe

  if (t >= 0.55 && t < 0.92) {
    // Raised-cosine elevator pulse for clean 180-deg pitch reversal
    const u = (t - 0.55) / 0.37;
    pitchCmd = 0.92 * (1 - Math.cos(2 * Math.PI * u)) * 0.5;
    colCmd = 0.28 * Math.cos(Math.PI * u); // reverse collective across the 180-deg flip
  } else if (t >= 0.92) {
    colCmd = -0.28; // exit tail-first while maintaining inward centripetal pull
  }

  hKnife.step(DT, { col: colCmd, yaw: 0, pitch: pitchCmd, roll: 0 }, 0);

  // Measure any unwanted roll (wx) or yaw (wy) leakage during pure elevator reversal
  maxCrossPlaneRollDeg = Math.max(maxCrossPlaneRollDeg, Math.abs(hKnife.wx) * (180 / Math.PI));
  maxParasiticYawDeg = Math.max(maxParasiticYawDeg, Math.abs(hKnife.wy) * (180 / Math.PI));
  const pitchRateDeg = Math.abs(hKnife.wz) * (180 / Math.PI);
  if (t >= 0.55 && t < 0.92) reversalPeakPitchDeg = Math.max(reversalPeakPitchDeg, pitchRateDeg);
  if (t >= 0.98) postReversalPitchDeg = Math.max(postReversalPitchDeg, pitchRateDeg);
}

const noseWorld = Q.rotateVec(hKnife.q, [1, 0, 0]);
const mastWorldEnd = Q.rotateVec(hKnife.q, [0, 1, 0]);
console.log('\n21. KNIFE-EDGE HORSESHOE + FAST 180-DEG ELEVATOR REVERSAL');
console.log(`   Reversal Peak Pitch Rate: ${reversalPeakPitchDeg.toFixed(1)} deg/s | Residual after 60ms: ${postReversalPitchDeg.toFixed(2)} deg/s`);
console.log(`   Cross-Plane Roll Leakage: ${maxCrossPlaneRollDeg.toFixed(2)} deg/s | Parasitic Yaw: ${maxParasiticYawDeg.toFixed(2)} deg/s`);
console.log(`   End Nose Vector: [${noseWorld.map((v) => v.toFixed(3)).join(', ')}] (entered +X, exited -X [-1,0,0] if 180-deg reversed)`);
console.log(`   End Mast Vector: [${mastWorldEnd.map((v) => v.toFixed(3)).join(', ')}] (started, stays [0,0,1] if zero plane drift)`);
console.log(`   Path Exit Vel: vx=${hKnife.vx.toFixed(2)} m/s, vz=${hKnife.vz.toFixed(2)} m/s, vy=${hKnife.vy.toFixed(2)} m/s`);

// 22. Forward Flight Acceleration & Ground Distance Coverage (4.0s @ 35-deg nose-down, 2300 RPM)
const hPass = makeHeli({ inverted: false, agl: 40 });
hPass.q = Q.norm(Q.fromAxisAngle(0, 0, 1, (-35 * Math.PI) / 180));
hPass.mastWorld = Q.rotateVec(hPass.q, [0, 1, 0]);
const passStartX = hPass.x;
let peakGroundSpeed = 0;
for (let i = 0; i < Math.round(4.0 / DT); i++) {
  hPass.step(DT, { col: 0.90, yaw: 0, pitch: 0, roll: 0 }, 0);
  peakGroundSpeed = Math.max(peakGroundSpeed, Math.hypot(hPass.vx, hPass.vz));
}
const groundDistM = Math.hypot(hPass.x - passStartX, hPass.z);
console.log("\n22. FORWARD FLIGHT ACCELERATION & GROUND COVERAGE (4.0s @ ~35-deg pitch)");
console.log(`   Peak Ground Speed: ${peakGroundSpeed.toFixed(1)} m/s (${(peakGroundSpeed * 2.23694).toFixed(0)} mph) | Distance Covered: ${groundDistM.toFixed(1)} m (${(groundDistM * 3.28084).toFixed(0)} ft)`);

// Hard CI assertions on key FBL-V2 invariants
const symDelta = Math.abs(Math.abs(upHover.colDeg) - Math.abs(invHover.colDeg));
const skewDeg = offAxisTiltDeg;

if (!Number.isFinite(symDelta) || symDelta >= 0.05) {
  console.error(`FAIL: Hover symmetry delta ${symDelta} deg >= 0.05 deg`);
  process.exit(1);
}
if (!Number.isFinite(skewDeg) || skewDeg >= 5.0) {
  console.error(`FAIL: Half-piroflip off-axis skew ${skewDeg} deg >= 5.0 deg`);
  process.exit(1);
}
if (!Number.isFinite(maxParasiticYaw) || maxParasiticYaw >= 0.05) {
  console.error(`FAIL: Parasitic yaw coupling ${maxParasiticYaw} deg/s >= 0.05 deg/s`);
  process.exit(1);
}
// 23. Tomahawk Corner & 250ms Collective Snap Acceleration
const hSnap = makeHeli({ inverted: false, agl: 40 });
let vy100 = 0, vy250 = 0, peakG = 0;
const snapSteps = Math.round(0.30 / DT);
for (let i = 0; i < snapSteps; i++) {
  const prevVy = hSnap.vy;
  hSnap.step(DT, { col: 1.0, yaw: 0, pitch: 0, roll: 0 }, 0);
  const gLoad = ((hSnap.vy - prevVy) / DT + 9.80665) / 9.80665;
  peakG = Math.max(peakG, gLoad);
  const t = (i + 1) * DT;
  if (Math.abs(t - 0.10) < DT * 0.6) vy100 = hSnap.vy;
  if (Math.abs(t - 0.25) < DT * 0.6) vy250 = hSnap.vy;
}

const hToma = makeHeli({ inverted: false, agl: 60 });
hToma.vx = 12.0;
hToma.vy = -16.0;
let tomaPeakG = 0, arrestTimeMs = -1;
for (let i = 0; i < Math.round(0.60 / DT); i++) {
  const prevVy = hToma.vy;
  hToma.step(DT, { col: 1.0, yaw: 0, pitch: 0, roll: 0 }, 0);
  const gVert = ((hToma.vy - prevVy) / DT + 9.80665) / 9.80665;
  tomaPeakG = Math.max(tomaPeakG, gVert);
  if (arrestTimeMs < 0 && prevVy < 0 && hToma.vy >= 0) arrestTimeMs = Math.round((i + 1) * DT * 1000);
}
console.log(`   Tomahawk Bottom-Out (-16 m/s sink -> +14 deg punch): Arrest Time=${arrestTimeMs} ms | Exit vy@0.6s=${hToma.vy.toFixed(2)} m/s | Peak Vertical=${tomaPeakG.toFixed(2)} G`);

// 24. Combined Elevator + Collective Tomahawk Corner (18 m/s level pass -> simultaneous aft elevator + full collective)
const hTomaCombo = makeHeli({ inverted: false, agl: 40 });
hTomaCombo.vx = 18.0;
hTomaCombo.q = Q.norm(Q.fromAxisAngle(0, 1, 0, 0));
hTomaCombo.mastWorld = Q.rotateVec(hTomaCombo.q, [0, 1, 0]);
let comboPeakPitchDeg = 0;
for (let i = 0; i < Math.round(0.45 / DT); i++) {
  const t = i * DT;
  hTomaCombo.step(DT, { col: 1.0, yaw: 0, pitch: t < 0.25 ? -0.85 : 0.0, roll: 0 }, 0);
  comboPeakPitchDeg = Math.max(comboPeakPitchDeg, Math.abs(hTomaCombo.wz) * (180 / Math.PI));
}
console.log('\n24. TOMAHAWK CORNER (18 m/s pass -> simultaneous Elevator + Collective)');
console.log(`   Peak Pitch Rate: ${comboPeakPitchDeg.toFixed(0)} deg/s | Exit vy@0.45s: ${hTomaCombo.vy.toFixed(2)} m/s | Braking vx: 18.0 -> ${hTomaCombo.vx.toFixed(2)} m/s`);

// 25. Center-Crossing Continuity Audit (smooth -50% -> +50% sweep through 0.0 on all 4 axes)
let maxColJerk = 0, maxCycJerk = 0;
const hCross = makeHeli({ inverted: false, agl: 40 });
hCross.vy = -4.0; // descend through VRS regime while sweeping collective through 0
let prevAy = 0, prevWxCross = 0, prevAlphaX = 0;
for (let i = 0; i < Math.round(1.0 / DT); i++) {
  const frac = i / Math.round(1.0 / DT);
  const sweep = -0.5 + frac * 1.0;
  const prevVy = hCross.vy;
  hCross.step(DT, { col: sweep, yaw: sweep * 0.5, pitch: sweep, roll: sweep }, 0);
  const ay = (hCross.vy - prevVy) / DT;
  const alphaX = (hCross.wx - prevWxCross) / DT;
  if (i > 3) {
    maxColJerk = Math.max(maxColJerk, Math.abs(ay - prevAy) / DT);
    maxCycJerk = Math.max(maxCycJerk, Math.abs(alphaX - prevAlphaX) / DT);
  }
  prevAy = ay;
  prevWxCross = hCross.wx;
  prevAlphaX = alphaX;
}
console.log('\n25. CENTER-CROSSING CONTINUITY AUDIT (-50% -> +50% through 0.0)');
console.log(`   Peak Vertical Jerk across Col=0: ${maxColJerk.toFixed(1)} m/s^3 | Peak Angular Jerk across Cyclic=0: ${(maxCycJerk * 180 / Math.PI).toFixed(0)} deg/s^3`);

console.log(`\nHard CI gates verified: symDelta=${symDelta.toFixed(4)} deg, skewDeg=${skewDeg.toFixed(2)} deg, parasiticYaw=${maxParasiticYaw.toFixed(4)} deg/s`);
