import { buildAutoNarrative } from './autoNarrative.js';

const effLoad = (f) => (f.up ? 1 : -1) * (Number(f.colDeg) || 0);

function measureSegmentMetrics(seg, index, frames, dt) {
  const slice = frames.slice(seg.startIdx, seg.endIdx + 1);
  const tStart = slice[0].t ?? seg.startIdx * dt;
  const tEnd = slice[slice.length - 1].t ?? seg.endIdx * dt;
  const durSec = Math.max(0.1, tEnd - tStart);

  let minRpm = Infinity, minRpmIdx = 0, maxRpm = 0, invFrames = 0;
  let stallIdx = -1, zeroRpmIdx = -1;
  let peakRpm = slice[0].rpm || 0, peakIdx = 0, steepestDrop = 0, dropStartIdx = 0, dropEndIdx = 0;
  let troughRpm = slice[0].rpm || 0, troughIdx = 0, bestGain = 0, gainStartIdx = 0, gainEndIdx = 0;

  for (let i = 0; i < slice.length; i++) {
    const f = slice[i];
    const rpm = Number(f.rpm) || 0;
    if (!f.up) invFrames++;
    if (rpm < minRpm) { minRpm = rpm; minRpmIdx = i; }
    if (rpm > maxRpm) maxRpm = rpm;
    if (stallIdx < 0 && rpm < 850) stallIdx = i;
    if (zeroRpmIdx < 0 && rpm <= 5) zeroRpmIdx = i;

    if (rpm > peakRpm) { peakRpm = rpm; peakIdx = i; }
    else if (peakRpm - rpm > steepestDrop) { steepestDrop = peakRpm - rpm; dropStartIdx = peakIdx; dropEndIdx = i; }

    if (rpm < troughRpm) { troughRpm = rpm; troughIdx = i; }
    else if (rpm - troughRpm > bestGain) { bestGain = rpm - troughRpm; gainStartIdx = troughIdx; gainEndIdx = i; }
  }

  const d0 = slice[dropStartIdx], d1 = slice[dropEndIdx];
  let loadSum = 0;
  for (let j = dropStartIdx; j <= dropEndIdx; j++) loadSum += effLoad(slice[j]);

  const g0 = slice[gainStartIdx], g1 = slice[gainEndIdx];
  const minT = slice[minRpmIdx].t ?? (seg.startIdx + minRpmIdx) * dt;
  const lowT = stallIdx >= 0 ? (slice[stallIdx].t ?? (seg.startIdx + stallIdx) * dt) : null;
  const zeroT = zeroRpmIdx >= 0 ? (slice[zeroRpmIdx].t ?? (seg.startIdx + zeroRpmIdx) * dt) : null;

  const flareTail = slice.slice(Math.max(0, slice.length - Math.round(2.0 / dt)));
  const f0 = flareTail[0] || slice[slice.length - 1];
  let peakEffCol = -99, peakCol = Number(f0.colDeg) || 0;
  for (const f of flareTail) {
    if (effLoad(f) > peakEffCol) { peakEffCol = effLoad(f); peakCol = Number(f.colDeg) || 0; }
  }

  const entry = slice[0], exit = slice[slice.length - 1];
  const endFrame = seg.endFrame || exit;
  const invPct = Math.round((invFrames / slice.length) * 100);

  const notes = buildAutoNarrative({
    tStart, tEnd, entry, exit, endFrame, durSec, invPct,
    bleed: {
      t0: d0.t ?? (seg.startIdx + dropStartIdx) * dt, t1: d1.t ?? (seg.startIdx + dropEndIdx) * dt,
      drop: steepestDrop, startRpm: d0.rpm, endRpm: d1.rpm, endUp: d1.up,
      startCol: Number(d0.colDeg) || 0, endCol: Number(d1.colDeg) || 0,
      durSec: Math.max(0.1, (d1.t ?? 0) - (d0.t ?? 0)),
      avgLoad: loadSum / Math.max(1, dropEndIdx - dropStartIdx + 1)
    },
    recovery: {
      t0: g0.t ?? (seg.startIdx + gainStartIdx) * dt, t1: g1.t ?? (seg.startIdx + gainEndIdx) * dt,
      gain: bestGain, startRpm: g0.rpm, endRpm: g1.rpm,
      startCol: Number(g0.colDeg) || 0, endCol: Number(g1.colDeg) || 0,
      durSec: Math.max(0.1, (g1.t ?? 0) - (g0.t ?? 0))
    },
    stall: {
      minRpm, minT, lowT, zeroT,
      freefallSec: zeroT !== null ? Math.max(0, tEnd - zeroT) : 0,
      remSec: lowT !== null ? Math.max(0, tEnd - lowT) : 0,
      isLateFlare: lowT !== null && lowT >= tEnd - 1.2
    },
    flare: { startCol: Number(f0.colDeg) || 0, peakCol, startVy: Number(f0.v?.[1]) || 0 }
  });

  return {
    index: index + 1,
    tStart: Number(tStart.toFixed(2)),
    tEnd: Number(tEnd.toFixed(2)),
    durSec: Number(durSec.toFixed(1)),
    startFrac: seg.startIdx / Math.max(1, frames.length - 1),
    entryRpm: Math.round(entry.rpm),
    minRpm: Math.round(minRpm),
    minRpmSliceIdx: minRpmIdx,
    maxRpm: Math.round(maxRpm),
    bestGain: Math.round(bestGain),
    invPct, notes, slice,
    totalFrames: frames.length,
    startIdx: seg.startIdx,
    endIdx: seg.endIdx
  };
}

export function analyzeAutorotations(payload) {
  const frames = Array.isArray(payload?.frames) ? payload.frames : [];
  const dt = Number(payload?.meta?.fixedDt) || (1 / 240);
  if (frames.length < 10) return [];

  const segments = [];
  let cur = null;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const inAirAuto = Boolean(f.hold) && !f.gnd && !f.crashed;
    if (inAirAuto) {
      if (!cur) cur = { startIdx: i, endIdx: i };
      else cur.endIdx = i;
    } else if (cur) {
      if ((cur.endIdx - cur.startIdx) * dt >= 0.8) { cur.endFrame = f; segments.push(cur); }
      cur = null;
    }
  }
  if (cur && (cur.endIdx - cur.startIdx) * dt >= 0.8) { cur.endFrame = frames[cur.endIdx]; segments.push(cur); }

  return segments.map((seg, idx) => measureSegmentMetrics(seg, idx, frames, dt));
}
