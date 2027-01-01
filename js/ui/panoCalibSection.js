function makeBtn(label, extraClass, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = ('btn-mini ' + (extraClass || '')).trim();
  b.textContent = label;
  b.onclick = onClick;
  return b;
}

export function renderPhotoCalibSection(panel) {
  if (!String(panel.cfg.region || '').startsWith('photo_')) return;
  const secEl = document.createElement('div');
  secEl.className = 'tuning-section';
  const h = document.createElement('div');
  h.className = 'section-title';
  h.textContent = '360° Horizon & Ground Calibration';
  secEl.appendChild(h);

  const cal = panel.actions?.getPanoCalibrator?.();
  const cur = panel.actions?.getPanoCalib?.() || { yawDeg: 282, horizonPitchDeg: 0, horizonRollDeg: 0, tripodHeightM: 2.15 };

  const statusBox = document.createElement('div');
  statusBox.className = 'control-desc';
  statusBox.style.cssText = 'padding:6px 8px;border-radius:5px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.3);color:#e0f2fe;';
  if (cal?.mode === 'horizon4') {
    statusBox.textContent = `Step 1: Click horizon point ${cal.localRays.length + 1} of 4 (drag viewport to pan 360°).`;
  } else if (cal?.mode === 'ground20') {
    statusBox.textContent = 'Step 2: Click a ground spot ~20 ft (6m) ahead to set eye height.';
  } else if (cal?.lastFitErrorDeg !== null && cal?.lastFitErrorDeg !== undefined) {
    statusBox.textContent = `Leveled ✓ (Pitch ${cur.horizonPitchDeg}°, Roll ${cur.horizonRollDeg}°, Fit error ${cal.lastFitErrorDeg}°)`;
  } else {
    statusBox.textContent = `Pitch ${cur.horizonPitchDeg}° • Roll ${cur.horizonRollDeg}° • Height ${cur.tripodHeightM}m`;
  }
  secEl.appendChild(statusBox);

  const stepRow = document.createElement('div');
  stepRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
  stepRow.append(
    makeBtn(
      cal?.mode === 'horizon4' ? `Cancel (${cal.localRays.length}/4)` : '1. 4-Click Horizon Level',
      cal?.mode === 'horizon4' ? 'active-warn' : 'active-ok',
      () => { if (cal) { cal.mode === 'horizon4' ? cal.cancel() : cal.startHorizon4(); panel.render(); } }
    ),
    makeBtn(
      cal?.mode === 'ground20' ? 'Cancel 20ft Pick' : '2. Click 20 ft Spot',
      cal?.mode === 'ground20' ? 'active-warn' : '',
      () => { if (cal) { cal.mode === 'ground20' ? cal.cancel() : cal.startGround20(); panel.render(); } }
    )
  );
  secEl.appendChild(stepRow);

  const utilRow = document.createElement('div');
  utilRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
  const isRingsOn = Boolean(panel.actions?.getPanoMarkersVisible?.());
  const copyBtn = makeBtn('Copy Preset', '', () => {
    const base = panel.actions?.getPanoCalib?.() || cur;
    const out = {
      yawDeg: Number.isFinite(liveInputs.yawDeg?.()) ? liveInputs.yawDeg() : base.yawDeg,
      horizonPitchDeg: Number.isFinite(liveInputs.horizonPitchDeg?.()) ? liveInputs.horizonPitchDeg() : base.horizonPitchDeg,
      horizonRollDeg: Number.isFinite(liveInputs.horizonRollDeg?.()) ? liveInputs.horizonRollDeg() : base.horizonRollDeg,
      tripodHeightM: Number.isFinite(liveInputs.tripodHeightM?.()) ? liveInputs.tripodHeightM() : base.tripodHeightM
    };
    panel.actions?.onUpdatePanoCalib?.(out);
    const json = JSON.stringify(out);
    navigator.clipboard?.writeText(json);
    statusBox.textContent = `Copied: ${json}`;
    copyBtn.textContent = 'Copied ✓';
    setTimeout(() => { copyBtn.textContent = 'Copy Preset'; }, 1500);
  });

  const fileInp = document.createElement('input');
  fileInp.type = 'file';
  fileInp.accept = 'image/*';
  fileInp.hidden = true;
  fileInp.onchange = () => {
    const f = fileInp.files?.[0];
    if (f) panel.actions?.onLoadPanorama?.(f);
    fileInp.value = '';
  };

  utilRow.append(
    makeBtn(isRingsOn ? 'Horizon Grid: ON' : 'Horizon Grid: OFF', isRingsOn ? 'active-ok' : '', () => { panel.actions?.onTogglePanoMarkers?.(); panel.render(); }),
    copyBtn,
    fileInp,
    makeBtn('Load 360°...', '', () => fileInp.click()),
    makeBtn('Reset', '', () => { cal?.cancel(); panel.actions?.onResetPanoCalib?.(); panel.render(); })
  );
  secEl.appendChild(utilRow);

  const liveInputs = {};
  const fields = [
    { key: 'yawDeg', label: 'Field Yaw Rotation (°)', min: 0, max: 360, step: 1, dec: 0 },
    { key: 'horizonPitchDeg', label: 'Horizon Pitch (°)', min: -12, max: 12, step: 0.25, dec: 2 },
    { key: 'horizonRollDeg', label: 'Horizon Roll (°)', min: -12, max: 12, step: 0.25, dec: 2 },
    { key: 'tripodHeightM', label: 'Eye / Tripod Height (m)', min: 0.15, max: 12.0, step: 0.15, dec: 2 }
  ];
  for (const f of fields) {
    const row = document.createElement('div');
    row.className = 'control-row';
    const top = document.createElement('div');
    top.className = 'control-top';
    const lbl = document.createElement('span');
    lbl.className = 'control-label';
    lbl.textContent = f.label;

    const ctrl = document.createElement('div');
    ctrl.style.cssText = 'display:flex;align-items:center;gap:4px;';
    const numInp = document.createElement('input');
    numInp.type = 'number';
    numInp.min = String(f.min);
    numInp.max = String(f.max);
    numInp.step = String(f.step);
    numInp.value = (Number(cur[f.key]) || 0).toFixed(f.dec);
    liveInputs[f.key] = () => Number(numInp.value);
    numInp.style.cssText = 'width:62px;padding:3px 6px;font-size:12px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:4px;text-align:right;';

    const commitVal = (rawVal) => {
      let v = Number(rawVal);
      if (!Number.isFinite(v)) return;
      v = f.key === 'yawDeg' ? ((Math.round(v) % 360) + 360) % 360 : Math.max(f.min, Math.min(f.max, Number(v.toFixed(f.dec))));
      numInp.value = v.toFixed(f.dec);
      panel.actions?.onUpdatePanoCalib?.({ [f.key]: v });
    };
    numInp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { commitVal(numInp.value); numInp.blur(); } });
    numInp.addEventListener('change', () => commitVal(numInp.value));

    ctrl.append(makeBtn('−', '', () => commitVal((Number(numInp.value) || 0) - f.step)), numInp, makeBtn('+', '', () => commitVal((Number(numInp.value) || 0) + f.step)));
    top.append(lbl, ctrl);
    row.appendChild(top);
    secEl.appendChild(row);
  }
  panel.body.appendChild(secEl);
}
