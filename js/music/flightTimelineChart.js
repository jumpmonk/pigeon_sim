const WINDOW_SEC = 12.0;
const LEAD_FRAC = 0.25; // Playhead sits 25% from left (3s history, 9s upcoming)

export function renderFlightTimelineChart(canvas, seg, onSeekFrac, cursorRel = null, onHoverRel = null) {
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const slice = seg.slice;
  if (!g || slice.length < 2) return;

  const padL = 46, padR = 46, padT = 24, padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const totalDur = Math.max(0.1, seg.tEnd - seg.tStart);
  const rel = typeof cursorRel === 'number' ? Math.max(0, Math.min(1, cursorRel)) : 0;
  const curT = seg.tStart + rel * totalDur;

  const useScroll = totalDur > WINDOW_SEC;
  const winDur = useScroll ? WINDOW_SEC : totalDur;
  const winStart = useScroll ? curT - winDur * LEAD_FRAC : seg.tStart;
  const winEnd = winStart + winDur;

  const dt = totalDur / Math.max(1, slice.length - 1);
  const i0 = Math.max(0, Math.floor((winStart - seg.tStart) / dt));
  const i1 = Math.min(slice.length - 1, Math.ceil((winEnd - seg.tStart) / dt));
  const timeToX = (t) => padL + ((t - winStart) / winDur) * plotW;

  g.clearRect(0, 0, w, h);
  g.fillStyle = '#090f1d';
  g.fillRect(0, 0, w, h);

  // 1. Continuous invertedness shading (alpha scales smoothly with mast tilt past 90° knife-edge)
  //    + distinct Rose/Coral top ribbon bar for Throttle Hold (Auto) so colors never collide
  const stepStride = Math.max(1, Math.floor((i1 - i0) / 360));
  for (let i = i0; i <= i1; i += stepStride) {
    const f = slice[i];
    const tA = seg.tStart + i * dt;
    const tB = Math.min(winEnd, tA + stepStride * dt);
    const x0 = Math.max(padL, timeToX(tA));
    const x1 = Math.min(padL + plotW, timeToX(tB));
    const bw = Math.max(1, x1 - x0);

    const mastY = Array.isArray(f.m) ? Number(f.m[1]) : (f.up ? 1 : -1);
    if (mastY < 0) {
      const invDepth = Math.min(1, -mastY); // 0 at knife-edge -> 1 at full 180° inverted
      g.fillStyle = `rgba(251, 191, 36, ${(0.04 + invDepth * 0.14).toFixed(3)})`;
      g.fillRect(x0, padT, bw, plotH);
    }
    if (f.hold) {
      g.fillStyle = 'rgba(244, 63, 94, 0.75)';
      g.fillRect(x0, padT, bw, 4);
      g.fillStyle = 'rgba(244, 63, 94, 0.05)';
      g.fillRect(x0, padT + 4, bw, plotH - 4);
    }
  }

  // 2. Horizontal grid & scrolling 1-second time grid lines
  g.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  g.lineWidth = 1;
  for (let r = 0; r <= 4; r++) {
    const y = padT + (r / 4) * plotH;
    g.beginPath(); g.moveTo(padL, y); g.lineTo(padL + plotW, y); g.stroke();
  }

  const firstSecTick = Math.ceil(winStart);
  g.font = '500 9px system-ui, sans-serif';
  g.fillStyle = '#64748b';
  g.textAlign = 'center';
  for (let sec = firstSecTick; sec <= Math.floor(winEnd); sec++) {
    const tx = timeToX(sec);
    if (tx < padL + 8 || tx > padL + plotW - 8) continue;
    g.strokeStyle = sec % 5 === 0 ? 'rgba(148, 163, 184, 0.28)' : 'rgba(148, 163, 184, 0.10)';
    g.beginPath(); g.moveTo(tx, padT); g.lineTo(tx, padT + plotH); g.stroke();
    if (!useScroll || sec % 2 === 0) g.fillText(`${sec}s`, tx, h - 6);
  }
  g.textAlign = 'left';

  // 3. Plot curves strictly inside the visible scrolling window
  const drawSeries = (getVal, minV, maxV, strokeStyle, width = 2) => {
    g.save();
    g.beginPath();
    g.rect(padL, padT, plotW, plotH);
    g.clip();

    g.strokeStyle = strokeStyle;
    g.lineWidth = width;
    g.beginPath();
    let started = false;
    for (let i = i0; i <= i1; i += stepStride) {
      const t = seg.tStart + i * dt;
      const x = timeToX(t);
      const norm = Math.max(0, Math.min(1, (getVal(slice[i]) - minV) / (maxV - minV)));
      const y = padT + (1 - norm) * plotH;
      if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y);
    }
    g.stroke();
    g.restore();
  };

  const RAD2DEG = 180 / Math.PI;
  drawSeries((f) => Math.hypot(f.w?.[0] || 0, f.w?.[1] || 0, f.w?.[2] || 0) * RAD2DEG, 0, 500, '#34d399', 1.6);
  drawSeries((f) => Number(f.colDeg) || 0, -15, 15, '#c084fc', 2.0);
  drawSeries((f) => Math.hypot(f.v?.[0] || 0, f.v?.[1] || 0, f.v?.[2] || 0) * 2.23694, 0, 75, '#38bdf8', 2.3);

  // 4. Playhead line & live time readout
  const playheadX = timeToX(curT);
  g.strokeStyle = '#f8fafc';
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(playheadX, padT); g.lineTo(playheadX, padT + plotH); g.stroke();

  g.fillStyle = '#38bdf8';
  g.font = '700 10px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(`${curT.toFixed(1)}s`, playheadX, h - 6);
  g.textAlign = 'left';

  // 5. Axis scales & distinct color legend
  g.fillStyle = '#38bdf8'; g.fillText('75 mph', 4, padT + 8);
  g.fillStyle = '#34d399'; g.fillText('500 °/s', 4, padT + 20);
  g.fillStyle = '#94a3b8'; g.fillText('0', 4, padT + plotH);

  g.fillStyle = '#c084fc';
  g.textAlign = 'right';
  g.fillText('+15° Col', w - 4, padT + 8);
  g.fillText('0° Col', w - 4, padT + plotH * 0.5 + 3);
  g.fillText('-15° Col', w - 4, padT + plotH);

  g.textAlign = 'left';
  g.fillStyle = '#38bdf8'; g.fillText('● Airspeed', padL, 14);
  g.fillStyle = '#c084fc'; g.fillText('● Collective', padL + 72, 14);
  g.fillStyle = '#34d399'; g.fillText('● Rate', padL + 144, 14);
  g.fillStyle = '#fbbf24'; g.fillText('■ Inverted Depth', padL + 194, 14);
  g.fillStyle = '#f43f5e'; g.fillText('▬ Auto Hold', padL + 292, 14);

  g.fillStyle = '#94a3b8';
  g.textAlign = 'right';
  g.fillText(`${seg.tStart.toFixed(1)}s → ${seg.tEnd.toFixed(1)}s`, padL + plotW, 14);
  g.textAlign = 'left';

  const clientToRel = (clientX) => {
    const rect = canvas.getBoundingClientRect();
    const px = ((clientX - rect.left) * (w / rect.width) - padL) / plotW;
    const clickedT = winStart + Math.max(0, Math.min(1, px)) * winDur;
    return Math.max(0, Math.min(1, (clickedT - seg.tStart) / totalDur));
  };

  canvas.style.cursor = 'ew-resize';
  if (typeof onHoverRel === 'function') {
    canvas.onpointerdown = (e) => {
      canvas._scrubbing = true;
      canvas.setPointerCapture?.(e.pointerId);
      onHoverRel(clientToRel(e.clientX));
    };
    canvas.onpointermove = (e) => {
      if (canvas._scrubbing) onHoverRel(clientToRel(e.clientX));
    };
    canvas.onpointerup = () => { canvas._scrubbing = false; };
  }
  if (typeof onSeekFrac === 'function') {
    canvas.ondblclick = (e) => onSeekFrac(clientToRel(e.clientX));
  }
}
