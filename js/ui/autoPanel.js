const MODEL_LABELS = {
  pro700: 'Q700',
  pro700_nitro: 'Q700 Nitro',
  pro580: 'Q580',
  pro580_nitro: 'Q580 Nitro',
  qs1: 'QS1',
  pigeon: 'Rock Pigeon',
  pigeon_2: 'Rock Pigeon',
  pigeon_pair: 'Rock Pigeon (Pair)',
  pigeon_flock: 'Rock Pigeon (Flock)',
  osprey: 'Osprey',
  osprey_swifts: 'Osprey + Swifts',
  harpy: 'Harpy Eagle',
  barn_owl: 'Barn Owl',
  dragonfly: 'Dragonfly',
  dolphin: 'Dolphin',
  dlg_10m: 'DLG 1.0M',
  dlg_15m: 'DLG 1.5M',
  dlg_15m_pink: 'DLG 2.5M'
};

export function formatModelName(id) {
  return MODEL_LABELS[id] || String(id || 'Q700').replace(/^pro/i, 'Q').toUpperCase();
}

import { analyzeAutorotations, renderAutoChart } from '../music/autoAnalyzer.js';
import { renderFlightTimelineChart } from '../music/flightTimelineChart.js';
import { renderAutoDiscFrame } from '../music/autoDiscView.js';
import { renderAutoHeliFrame } from '../music/autoHeliPreview.js';

function makeCanvas(w, h, flex = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.style.cssText = `${flex ? 'width:100%' : `width:${w}px`};height:${h}px;border-radius:6px;border:1px solid rgba(148,163,184,0.22);`;
  return c;
}

function buildVisualTimelineCard({ titleText, seg, renderChartFn, item, onJump3D }) {
  const card = document.createElement('div');
  card.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:9px;background:#0f172a;border:1px solid rgba(56,189,248,0.28);margin-bottom:10px;';

  const hdr = document.createElement('div');
  hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;font-weight:700;font-size:13px;color:#f8fafc;';
  hdr.textContent = titleText;

  const btnGroup = document.createElement('div');
  btnGroup.style.cssText = 'display:flex;gap:6px;align-items:center;';
  const playBtn = document.createElement('button');
  playBtn.className = 'btn';
  playBtn.textContent = 'Play Here';
  playBtn.style.cssText = 'background:#0f766e;border-color:#2dd4bf;color:#fff;font-size:11px;';
  const jumpBtn = document.createElement('button');
  jumpBtn.className = 'btn';
  jumpBtn.textContent = 'Play in 3D';
  jumpBtn.style.cssText = 'background:#0284c7;border-color:#38bdf8;color:#fff;font-size:11px;';
  btnGroup.append(playBtn, jumpBtn);
  hdr.appendChild(btnGroup);

  const vizRow = document.createElement('div');
  vizRow.style.cssText = 'display:grid;grid-template-columns:220px 1fr 220px;gap:10px;align-items:stretch;';
  const heliCanvas = makeCanvas(220, 210);
  const chartCanvas = makeCanvas(620, 210, true);
  const discCanvas = makeCanvas(220, 210);
  vizRow.append(heliCanvas, chartCanvas, discCanvas);

  let curRel = 0;
  let animRaf = 0;
  const stopAnim = () => {
    if (animRaf) { cancelAnimationFrame(animRaf); animRaf = 0; }
    playBtn.textContent = 'Play Here';
  };

  const modelStyle = item.payload?.meta?.model || 'pro700';
  const updateVisuals = (relX) => {
    curRel = Math.max(0, Math.min(1, relX));
    const idx = Math.max(0, Math.min(seg.slice.length - 1, Math.round(curRel * (seg.slice.length - 1))));
    const frame = seg.slice[idx];
    renderAutoHeliFrame(heliCanvas, frame, modelStyle);
    renderChartFn(chartCanvas, seg, (relFrac) => { stopAnim(); onJump3D(relFrac, true, seg); }, curRel, (hRel) => { stopAnim(); updateVisuals(hRel); });
    renderAutoDiscFrame(discCanvas, frame);
  };

  jumpBtn.onclick = () => { stopAnim(); onJump3D(0, false, seg); };
  playBtn.onclick = () => {
    if (animRaf) { stopAnim(); return; }
    if (curRel >= 0.99) curRel = 0;
    playBtn.textContent = 'Stop';
    let lastT = performance.now();
    const tick = (now) => {
      if (!document.body.contains(chartCanvas)) { animRaf = 0; return; }
      const dtSec = Math.min(0.1, (now - lastT) / 1000);
      lastT = now;
      const nextRel = curRel + dtSec / Math.max(0.5, seg.durSec);
      if (nextRel >= 1) { updateVisuals(1); stopAnim(); return; }
      updateVisuals(nextRel);
      animRaf = requestAnimationFrame(tick);
    };
    animRaf = requestAnimationFrame(tick);
  };

  updateVisuals(0);
  card.append(hdr, vizRow);
  return card;
}

export function renderFlightTab(container, item, onJump3D) {
  const frames = Array.isArray(item.payload?.frames) ? item.payload.frames : [];
  if (frames.length < 2) return;
  const dt = Number(item.payload?.meta?.fixedDt) || (1 / 240);
  const tStart = Number((frames[0].t ?? 0).toFixed(2));
  const tEnd = Number((frames[frames.length - 1].t ?? (frames.length - 1) * dt).toFixed(2));
  const durSec = Math.max(0.1, Number((tEnd - tStart).toFixed(1)));
  const modelLabel = formatModelName(item.payload?.meta?.model || item.model || 'pro700');

  const seg = {
    tStart,
    tEnd,
    durSec,
    startFrac: 0,
    startIdx: 0,
    endIdx: frames.length - 1,
    totalFrames: frames.length,
    slice: frames
  };

  container.appendChild(buildVisualTimelineCard({
    titleText: `Full Flight Timeline  •  ${modelLabel}  •  ${durSec}s`,
    seg,
    renderChartFn: renderFlightTimelineChart,
    item,
    onJump3D
  }));
}

export function renderAutosTab(container, item, onJump3D) {
  const autos = analyzeAutorotations(item.payload);
  if (autos.length === 0) {
    const empty = document.createElement('div');
    empty.style.cssText = 'padding:14px;border-radius:8px;background:#0f172a;color:#94a3b8;font-size:12px;';
    empty.textContent = 'No airborne autorotations (Throttle Hold >= 0.8s) found in this flight.';
    container.appendChild(empty);
    return;
  }
  for (const a of autos) {
    container.appendChild(buildVisualTimelineCard({
      titleText: `Autorotation #${a.index}  •  ${a.tStart}s → ${a.tEnd}s (${a.durSec}s)  •  Min ${a.minRpm} RPM`,
      seg: a,
      renderChartFn: renderAutoChart,
      item,
      onJump3D
    }));
  }
}
