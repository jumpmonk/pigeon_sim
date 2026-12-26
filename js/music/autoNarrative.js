const fmtDeg = (d) => `${d >= 0 ? '+' : ''}${d.toFixed(1)}°`;

export function buildAutoNarrative(m) {
  const { tStart, tEnd, entry, exit, endFrame, durSec, invPct, bleed, recovery, stall, flare } = m;
  const notes = [{
    t0: tStart,
    t1: Math.min(tEnd, tStart + 1.4),
    text: `Entry & Attitude: Engaged Throttle Hold at ${Math.round(entry.rpm)} RPM (${entry.up ? 'upright' : 'inverted'}, ${fmtDeg(entry.colDeg)} collective, vy=${entry.v[1].toFixed(1)} m/s) for ${durSec.toFixed(1)}s (${100 - invPct}% upright / ${invPct}% inverted).`
  }];

  if (bleed.drop >= 600) {
    const att = bleed.endUp ? 'upright' : 'inverted';
    const cause = bleed.avgLoad > 5.0
      ? `holding heavy lifting pitch (avg +${bleed.avgLoad.toFixed(1)}° effective load while ${att})`
      : `rapid cyclic/collective maneuvering (${fmtDeg(bleed.startCol)} → ${fmtDeg(bleed.endCol)})`;
    notes.push({
      t0: bleed.t0,
      t1: bleed.t1,
      text: `Rapid Early Bleed: Lost ${Math.round(bleed.drop)} RPM (${Math.round(bleed.startRpm)} → ${Math.round(bleed.endRpm)} RPM in ${bleed.durSec.toFixed(1)}s, ${Math.round(bleed.drop / bleed.durSec)} RPM/s) due to ${cause}.`
    });
  }

  notes.push(recovery.gain >= 140
    ? {
        t0: recovery.t0,
        t1: recovery.t1,
        text: `Windmilling Recovery: Rebuilt +${Math.round(recovery.gain)} RPM (${Math.round(recovery.startRpm)} → ${Math.round(recovery.endRpm)} RPM over ${recovery.durSec.toFixed(1)}s) by unloading blade pitch (${fmtDeg(recovery.startCol)} → ${fmtDeg(recovery.endCol)}).`
      }
    : {
        t0: tStart + durSec * 0.3,
        t1: tStart + durSec * 0.7,
        text: `No Windmilling Recovery: Rotor never entered a sustained negative-load windmill phase (max mid-flight gain +${Math.round(recovery.gain)} RPM).`
      });

  if (stall.zeroT !== null) {
    notes.push({
      t0: stall.zeroT,
      t1: tEnd,
      text: `Total Rotor Stall: Headspeed depleted completely to 0 RPM at t=${stall.zeroT.toFixed(2)}s — leaving ${stall.freefallSec.toFixed(1)}s of zero-RPM freefall with no flare authority remaining.`
    });
  } else if (stall.lowT !== null) {
    notes.push({
      t0: stall.lowT,
      t1: Math.max(stall.lowT + 0.5, stall.minT),
      text: stall.isLateFlare
        ? `Text-Book Edge Flare: Rode headspeed right to the edge (${Math.round(stall.minRpm)} RPM at t=${stall.minT.toFixed(2)}s, dipping below 850 RPM at t=${stall.lowT.toFixed(2)}s) without stalling — cashing in maximum stored inertia for the flare.`
        : `Premature Low-RPM Warning: Dropped below 850 RPM early at t=${stall.lowT.toFixed(2)}s (min ${Math.round(stall.minRpm)} RPM at t=${stall.minT.toFixed(2)}s) with ${stall.remSec.toFixed(1)}s still to fly, leaving minimal flare reserve.`
    });
  } else {
    notes.push({
      t0: Math.max(tStart, stall.minT - 0.6),
      t1: Math.min(tEnd, stall.minT + 0.6),
      text: `Healthy RPM Reserve: Maintained headspeed above ${Math.round(stall.minRpm)} RPM throughout (lowest at t=${stall.minT.toFixed(2)}s), keeping solid collective bite for the flare.`
    });
  }

  const endVy = Number(endFrame.v?.[1]) || 0;
  const preVy = Number(exit.v?.[1]) || 0;
  const impactVy = Math.abs(preVy) > Math.abs(endVy) ? preVy : endVy;
  const flareT0 = Math.max(tStart, tEnd - 2.0);
  if (endFrame.crashed || Math.abs(impactVy) > 6.5 || exit.rpm <= 50) {
    notes.push({
      t0: flareT0,
      t1: tEnd,
      text: `Hard Impact / Crash (${endFrame.up ? 'upright' : 'inverted'}): Ground contact at vy=${impactVy.toFixed(1)} m/s (${Math.round(Math.abs(impactVy) * 2.23694)} mph) with ${Math.round(exit.rpm)} RPM and ${fmtDeg(exit.colDeg)} collective (${fmtDeg(flare.startCol)} → ${fmtDeg(flare.peakCol)} flare attempt).`
    });
  } else if (Math.abs(impactVy) > 3.0) {
    notes.push({
      t0: flareT0,
      t1: tEnd,
      text: `Firm Touchdown: Flared collective from ${fmtDeg(flare.startCol)} → ${fmtDeg(flare.peakCol)}, slowing descent from ${flare.startVy.toFixed(1)} m/s to ${impactVy.toFixed(1)} m/s at ${Math.round(exit.rpm)} RPM.`
    });
  } else {
    notes.push({
      t0: flareT0,
      t1: tEnd,
      text: `Cushioned Touchdown: Swept collective from ${fmtDeg(flare.startCol)} → ${fmtDeg(flare.peakCol)}, arresting descent from ${flare.startVy.toFixed(1)} m/s to ${impactVy.toFixed(1)} m/s onto the skids at ${Math.round(exit.rpm)} RPM.`
    });
  }
  return notes;
}
