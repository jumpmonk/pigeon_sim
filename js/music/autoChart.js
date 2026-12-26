export function renderAutoChart(canvas, autoSeg, onSeekFrac, cursorRel = null, onHoverRel = null) {
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const slice = autoSeg.slice;
  if (!g || slice.length < 2) return;

  const padL = 44, padR = 44, padT = 22, padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  g.clearRect(0, 0, w, h);
  g.fillStyle = '#090f1d';
  g.fillRect(0, 0, w, h);

  // Subtle red danger-zone band below 850 RPM
  const warnY = padT + (1 - 850 / 2400) * plotH;
  g.fillStyle = 'rgba(248, 113, 113, 0.08)';
  g.fillRect(padL, warnY, plotW, padT + plotH - warnY);

  // Shade inverted flight intervals
  for (let i = 0; i < slice.length; i++) {
    if (!slice[i].up) {
      const x0 = padL + (i / (slice.length - 1)) * plotW;
      const x1 = padL + ((i + 1) / (slice.length - 1)) * plotW;
      g.fillStyle = 'rgba(251, 191, 36, 0.09)';
      g.fillRect(x0, padT, Math.max(1, x1 - x0), plotH);
    }
  }

  g.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  g.lineWidth = 1;
  for (let r = 0; r <= 4; r++) {
    const y = padT + (r / 4) * plotH;
    g.beginPath(); g.moveTo(padL, y); g.lineTo(padL + plotW, y); g.stroke();
  }

  g.save();
  g.setLineDash([4, 4]);
  g.strokeStyle = 'rgba(248, 113, 113, 0.65)';
  g.beginPath(); g.moveTo(padL, warnY); g.lineTo(padL + plotW, warnY); g.stroke();
  g.restore();

  const drawSeries = (getVal, minV, maxV, strokeStyle, width = 2) => {
    g.strokeStyle = strokeStyle;
    g.lineWidth = width;
    g.beginPath();
    for (let i = 0; i < slice.length; i++) {
      const x = padL + (i / (slice.length - 1)) * plotW;
      const norm = Math.max(0, Math.min(1, (getVal(slice[i]) - minV) / (maxV - minV)));
      const y = padT + (1 - norm) * plotH;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  };

  // 1. Vertical Speed vy (-25 to +25 m/s) in cool sky cyan
  drawSeries((f) => Number(f.v?.[1]) || 0, -25, 25, '#38bdf8', 1.5);
  // 2. Collective Pitch (-15 to +15 deg) in violet-lilac
  drawSeries((f) => Number(f.colDeg) || 0, -15, 15, '#c084fc', 1.9);

  // 3. Rotor RPM (0..2400) with vertical health gradient: Green (>1250) -> Amber (850..1250) -> Red (<850)
  const rpmGrad = g.createLinearGradient(0, padT, 0, padT + plotH);
  rpmGrad.addColorStop(0.0, '#34d399');
  rpmGrad.addColorStop(1 - 1250 / 2400, '#34d399');
  rpmGrad.addColorStop(1 - 920 / 2400, '#fbbf24');
  rpmGrad.addColorStop(1 - 800 / 2400, '#f87171');
  rpmGrad.addColorStop(1.0, '#ef4444');
  drawSeries((f) => Number(f.rpm) || 0, 0, 2400, rpmGrad, 2.7);

  // Highlight Min RPM point ("flare edge" vs stall)
  if (typeof autoSeg.minRpmSliceIdx === 'number' && slice[autoSeg.minRpmSliceIdx]) {
    const idx = autoSeg.minRpmSliceIdx;
    const mx = padL + (idx / (slice.length - 1)) * plotW;
    const mNorm = Math.max(0, Math.min(1, (Number(slice[idx].rpm) || 0) / 2400));
    const my = padT + (1 - mNorm) * plotH;
    g.fillStyle = autoSeg.minRpm < 50 ? '#ef4444' : (autoSeg.minRpm < 850 ? '#fbbf24' : '#34d399');
    g.beginPath();
    g.arc(mx, my, 4, 0, Math.PI * 2);
    g.fill();
  }

  // Playhead cursor line
  if (typeof cursorRel === 'number' && cursorRel >= 0 && cursorRel <= 1) {
    const cx = padL + cursorRel * plotW;
    g.strokeStyle = 'rgba(248, 250, 252, 0.85)';
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(cx, padT); g.lineTo(cx, padT + plotH); g.stroke();
  }

  // Axis labels & legend
  g.font = '600 10px system-ui, sans-serif';
  g.fillStyle = '#34d399'; g.fillText('2400 RPM', 4, padT + 8);
  g.fillStyle = '#f87171'; g.fillText('850 Stall', 4, warnY - 3);

  g.fillStyle = '#c084fc';
  g.textAlign = 'right';
  g.fillText('+15° Col', w - 4, padT + 8);
  g.fillText('0° / 0 m/s', w - 4, padT + plotH * 0.5 + 3);
  g.fillText('-15° Col', w - 4, padT + plotH);

  g.textAlign = 'left';
  g.fillStyle = '#34d399'; g.fillText('● RPM (Green→Red)', padL, 14);
  g.fillStyle = '#c084fc'; g.fillText('● Col (°)', padL + 114, 14);
  g.fillStyle = '#38bdf8'; g.fillText('● vy (m/s)', padL + 168, 14);
  g.fillStyle = 'rgba(251, 191, 36, 0.75)'; g.fillText('■ Inverted', padL + 228, 14);

  g.fillStyle = '#94a3b8';
  g.fillText(`${autoSeg.tStart.toFixed(1)}s`, padL, h - 6);
  g.textAlign = 'right';
  g.fillText(`${autoSeg.tEnd.toFixed(1)}s (Click chart to scrub)`, padL + plotW, h - 6);
  g.textAlign = 'left';

  if (typeof onHoverRel === 'function') {
    canvas.onmousemove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const relX = Math.max(0, Math.min(1, ((e.clientX - rect.left) * (w / rect.width) - padL) / plotW));
      onHoverRel(relX);
    };
  }
  if (typeof onSeekFrac === 'function') {
    canvas.style.cursor = 'pointer';
    canvas.onclick = (e) => {
      const rect = canvas.getBoundingClientRect();
      const relX = Math.max(0, Math.min(1, ((e.clientX - rect.left) * (w / rect.width) - padL) / plotW));
      const frameIdx = autoSeg.startIdx + Math.round(relX * (slice.length - 1));
      onSeekFrac(frameIdx / Math.max(1, autoSeg.totalFrames - 1));
    };
  }
}
