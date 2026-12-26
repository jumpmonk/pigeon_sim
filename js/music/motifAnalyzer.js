const RAD2DEG = 180 / Math.PI;

function classifyEnvelope(peakMag, meanMag, durMs) {
  if (peakMag <= 0.25) return 'Micro-Feather';
  const crest = meanMag > 1e-4 ? peakMag / meanMag : 1.0;
  if (durMs >= 320 && crest < 1.38) return 'Sustained Hold';
  if (crest > 1.85 && durMs < 280) return 'Crisp Snap';
  return 'Follow-Through';
}

function describeCollectiveCoupling(colStart, colApex, colEnd) {
  const delta = colApex - colStart;
  const minAbs = Math.min(Math.abs(colStart), Math.abs(colApex), Math.abs(colEnd));
  const signStr = delta >= 0 ? '+' : '';
  const rangeStr = colStart.toFixed(1) + '°→' + colApex.toFixed(1) + '° (' + signStr + delta.toFixed(1) + '°)';
  if (Math.abs(delta) < 1.2) return 'Col Steady ' + colApex.toFixed(1) + '°';
  if (minAbs < 1.4 && Math.abs(colStart) > 3.0) return 'Col Unloaded ' + rangeStr;
  if (Math.sign(colApex) === Math.sign(colStart) && Math.abs(colApex) > Math.abs(colStart)) {
    return 'Col Co-Loaded ' + rangeStr;
  }
  return 'Col Reversed ' + rangeStr;
}

export function analyzeFlightMotifs(payload) {
  const frames = Array.isArray(payload?.frames) ? payload.frames : [];
  if (frames.length < 10) return { summary: null, strokes: [] };

  const dt = Number(payload?.meta?.fixedDt) || (1 / 240);
  const totalSec = frames.length * dt;

  const axes = [
    { key: 'Pitch', idx: 2, rateIdx: 2, dirPos: 'Fwd', dirNeg: 'Aft' },
    { key: 'Roll', idx: 3, rateIdx: 0, dirPos: 'Right', dirNeg: 'Left' },
    { key: 'Yaw', idx: 1, rateIdx: 1, dirPos: 'CW', dirNeg: 'CCW' },
    { key: 'Col', idx: 0, rateIdx: null, dirPos: '+Pitch', dirNeg: '-Pitch' }
  ];

  const strokes = [];
  const deadband = 0.055;

  for (const ax of axes) {
    let inStroke = false;
    let startIdx = 0;
    let sign = 0;
    let peakMag = 0;
    let peakIdx = 0;
    let sumMag = 0;
    let peakRateDeg = 0;

    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const val = Number(f.s?.[ax.idx]) || 0;
      const mag = Math.abs(val);
      const s = val >= 0 ? 1 : -1;

      if (!inStroke) {
        if (mag > deadband) {
          inStroke = true;
          startIdx = i;
          sign = s;
          peakMag = mag;
          peakIdx = i;
          sumMag = mag;
          peakRateDeg = ax.rateIdx !== null ? Math.abs(Number(f.w?.[ax.rateIdx]) || 0) * RAD2DEG : 0;
        }
      } else {
        if (mag > deadband && s === sign) {
          if (mag > peakMag) {
            peakMag = mag;
            peakIdx = i;
          }
          sumMag += mag;
          if (ax.rateIdx !== null) {
            const rDeg = Math.abs(Number(f.w?.[ax.rateIdx]) || 0) * RAD2DEG;
            if (rDeg > peakRateDeg) peakRateDeg = rDeg;
          }
        } else {
          const count = i - startIdx;
          const durMs = Math.round(count * dt * 1000);
          if (durMs >= 55 && peakMag >= 0.06) {
            const meanMag = sumMag / count;
            const colStart = Number(frames[startIdx].colDeg) || 0;
            const colApex = Number(frames[peakIdx].colDeg) || 0;
            const colEnd = Number(frames[i - 1].colDeg) || 0;
            const holdStart = Boolean(frames[startIdx].hold);
            const holdEnd = Boolean(frames[i - 1].hold);
            const rpmStart = Number(frames[startIdx].rpm) || 0;
            const rpmEnd = Number(frames[i - 1].rpm) || 0;
            const autoTag = (holdStart || holdEnd) ? ` [AUTO ${rpmStart}→${rpmEnd} RPM]` : '';
            const band = peakMag <= 0.25 ? 'Micro' : peakMag <= 0.65 ? 'Medium' : 'Full';

            strokes.push({
              axis: ax.key,
              dir: sign > 0 ? ax.dirPos : ax.dirNeg,
              t0: Number((startIdx * dt).toFixed(2)),
              t1: Number((i * dt).toFixed(2)),
              frac: startIdx / Math.max(1, frames.length - 1),
              durMs,
              extentPct: Math.round(peakMag * 100),
              band,
              peakRateDeg: Math.round(peakRateDeg),
              envelope: classifyEnvelope(peakMag, meanMag, durMs),
              colCoupling: (ax.key === 'Col'
                ? 'Col ' + colStart.toFixed(1) + '°→' + colApex.toFixed(1) + '°→' + colEnd.toFixed(1) + '°'
                : describeCollectiveCoupling(colStart, colApex, colEnd)) + autoTag
            });
          }
          inStroke = false;
          if (mag > deadband) {
            inStroke = true;
            startIdx = i;
            sign = s;
            peakMag = mag;
            peakIdx = i;
            sumMag = mag;
            peakRateDeg = ax.rateIdx !== null ? Math.abs(Number(f.w?.[ax.rateIdx]) || 0) * RAD2DEG : 0;
          }
        }
      }
    }
  }

  strokes.sort((a, b) => a.t0 - b.t0);

  const total = Math.max(1, strokes.length);
  const microCnt = strokes.filter((x) => x.band === 'Micro').length;
  const medCnt = strokes.filter((x) => x.band === 'Medium').length;
  const fullCnt = strokes.filter((x) => x.band === 'Full').length;
  const followCnt = strokes.filter((x) => x.envelope === 'Follow-Through' || x.envelope === 'Micro-Feather').length;
  const avgDurMs = Math.round(strokes.reduce((acc, x) => acc + x.durMs, 0) / total);

  return {
    summary: {
      durationSec: Number(totalSec.toFixed(1)),
      totalStrokes: strokes.length,
      avgDurMs,
      microPct: Math.round((microCnt / total) * 100),
      mediumPct: Math.round((medCnt / total) * 100),
      fullPct: Math.round((fullCnt / total) * 100),
      smoothStrokePct: Math.round((followCnt / total) * 100)
    },
    strokes
  };
}
