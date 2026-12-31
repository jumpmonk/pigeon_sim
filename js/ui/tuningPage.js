import { SECTIONS_BY_PAGE } from './tuningSchema.js';

function renderPhotoCalibSection(panel) {
  if (!String(panel.cfg.region || "").startsWith("photo_")) return;
  const secEl = document.createElement("div");
  secEl.className = "tuning-section";
  const h = document.createElement("div");
  h.className = "section-title";
  h.textContent = "360° Photo Calibration";
  secEl.appendChild(h);

  const btnRow = document.createElement("div");
  btnRow.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";
  const fileInp = document.createElement("input");
  fileInp.type = "file";
  fileInp.accept = "image/*";
  fileInp.hidden = true;
  const loadBtn = document.createElement("button");
  loadBtn.type = "button";
  loadBtn.className = "btn-mini";
  loadBtn.textContent = "Load 360° Photo...";
  loadBtn.onclick = () => fileInp.click();
  fileInp.onchange = () => {
    const f = fileInp.files?.[0];
    if (f) panel.actions?.onLoadPanorama?.(f);
    fileInp.value = "";
  };

  const ringsBtn = document.createElement("button");
  ringsBtn.type = "button";
  const isRingsOn = Boolean(panel.actions?.getPanoMarkersVisible?.());
  ringsBtn.className = "btn-mini" + (isRingsOn ? " active-ok" : "");
  ringsBtn.textContent = isRingsOn ? "2-Pt Rings: ON" : "2-Pt Ground Rings";
  ringsBtn.onclick = () => {
    panel.actions?.onTogglePanoMarkers?.();
    panel.render();
  };

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "btn-mini";
  resetBtn.textContent = "Reset Scene Preset";
  resetBtn.onclick = () => {
    panel.actions?.onResetPanoCalib?.();
    panel.render();
  };
  btnRow.append(fileInp, loadBtn, ringsBtn, resetBtn);
  secEl.appendChild(btnRow);

  const cur = panel.actions?.getPanoCalib?.() || { yawDeg: 282, horizonPitchDeg: 0.4, horizonRollDeg: -0.6, tripodHeightM: 2.15 };
  const fields = [
    { key: "horizonPitchDeg", label: "Horizon Pitch (°)", min: -20, max: 20, step: 0.1, dec: 1 },
    { key: "horizonRollDeg", label: "Horizon Roll (°)", min: -12, max: 12, step: 0.1, dec: 1 },
    { key: "tripodHeightM", label: "Eye / Tripod Height (m)", min: 0.15, max: 4.5, step: 0.05, dec: 2 },
    { key: "yawDeg", label: "Field Yaw Rotation (°)", min: 0, max: 360, step: 1, dec: 0 }
  ];

  for (const f of fields) {
    const row = document.createElement("div");
    row.className = "control-row";
    const top = document.createElement("div");
    top.className = "control-top";
    const lbl = document.createElement("span");
    lbl.className = "control-label";
    lbl.textContent = f.label;

    const ctrl = document.createElement("div");
    ctrl.style.cssText = "display:flex;align-items:center;gap:4px;";
    const minusBtn = document.createElement("button");
    minusBtn.type = "button";
    minusBtn.className = "btn-mini";
    minusBtn.textContent = "−";
    const numInp = document.createElement("input");
    numInp.type = "number";
    numInp.min = String(f.min);
    numInp.max = String(f.max);
    numInp.step = String(f.step);
    numInp.value = (Number(cur[f.key]) || 0).toFixed(f.dec);
    numInp.style.cssText = "width:62px;padding:3px 6px;font-size:12px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:4px;text-align:right;";
    const plusBtn = document.createElement("button");
    plusBtn.type = "button";
    plusBtn.className = "btn-mini";
    plusBtn.textContent = "+";

    const commitVal = (rawVal) => {
      let v = Number(rawVal);
      if (!Number.isFinite(v)) return;
      if (f.key === "yawDeg") v = ((Math.round(v) % 360) + 360) % 360;
      else v = Math.max(f.min, Math.min(f.max, Number(v.toFixed(f.dec))));
      numInp.value = v.toFixed(f.dec);
      panel.actions?.onUpdatePanoCalib?.({ [f.key]: v });
    };

    minusBtn.onclick = () => commitVal((Number(numInp.value) || 0) - f.step);
    plusBtn.onclick = () => commitVal((Number(numInp.value) || 0) + f.step);
    numInp.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") { commitVal(numInp.value); numInp.blur(); }
    });
    numInp.addEventListener("change", () => commitVal(numInp.value));

    ctrl.append(minusBtn, numInp, plusBtn);
    top.append(lbl, ctrl);
    row.appendChild(top);
    secEl.appendChild(row);
  }
  panel.body.appendChild(secEl);
}

export function buildTuningPage(panel) {
  const sections = SECTIONS_BY_PAGE[panel.activePage] || [];
  const isFlightPage = panel.activePage === 'heli';

  sections.forEach((sec) => {
    const secEl = document.createElement('div');
    secEl.className = 'tuning-section';
    const h = document.createElement('div');
    h.className = 'section-title';
    h.textContent = sec.title;
    secEl.appendChild(h);

    sec.items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'control-row';
      const top = document.createElement('div');
      top.className = 'control-top';
      const lbl = document.createElement('span');
      lbl.className = 'control-label';
      lbl.textContent = item.label;
      const valSpan = document.createElement('span');
      valSpan.className = 'control-val';
      top.append(lbl, valSpan);

      const desc = document.createElement('div');
      desc.className = 'control-desc';
      desc.textContent = item.desc;
      row.append(top, desc);

      if (item.type === 'range') {
        const inp = document.createElement('input');
        inp.type = 'range';
        inp.min = item.min;
        inp.max = item.max;
        inp.step = item.step;
        inp.value = panel.cfg[item.id];
        valSpan.textContent = item.fmt(inp.value);
        inp.addEventListener('input', () => {
          valSpan.textContent = item.fmt(inp.value);
          panel.updateField(item.id, Number(inp.value), isFlightPage);
        });
        row.appendChild(inp);
      } else if (item.type === 'select') {
        if (item.fmtValue) valSpan.textContent = item.fmtValue(panel.cfg);
        const sel = document.createElement('select');
        item.options.forEach((pair) => {
          const opt = document.createElement('option');
          opt.value = pair[0];
          opt.textContent = pair[1];
          sel.appendChild(opt);
        });
        sel.value = panel.cfg[item.id];
        sel.addEventListener('change', () => {
          panel.updateField(item.id, sel.value, false);
          sel.blur();
        });
        row.appendChild(sel);
      } else if (item.type === 'button') {
        if (item.fmtValue) valSpan.textContent = item.fmtValue(panel.cfg);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `btn-mini ${item.btnClass || ''}`.trim();
        btn.style.marginTop = '4px';
        btn.textContent = item.btnText || item.label;
        btn.addEventListener('click', () => {
          if (item.action === 'setLaunchHere' && panel.actions?.onSetLaunchHere) {
            panel.actions.onSetLaunchHere();
            if (item.fmtValue) valSpan.textContent = item.fmtValue(panel.cfg);
          }
          btn.blur();
        });
        row.appendChild(btn);
      } else if (item.type === 'file') {
        valSpan.textContent = panel.actions?.getTrackName?.() || 'None loaded';
        const fileInp = document.createElement('input');
        fileInp.type = 'file';
        fileInp.accept = item.accept || 'audio/*';
        fileInp.hidden = true;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-mini';
        btn.style.marginTop = '4px';
        btn.textContent = item.btnText || 'Choose File...';
        btn.addEventListener('click', () => {
          fileInp.click();
          btn.blur();
        });

        fileInp.addEventListener('change', (e) => {
          const f = e.target.files?.[0];
          if (f && panel.actions?.onLoadTrack) {
            panel.actions.onLoadTrack(f);
            valSpan.textContent = f.name.slice(0, 22);
            btn.classList.add('active-ok');
            panel.render();
          }
        });
        row.append(fileInp, btn);
      }
      secEl.appendChild(row);
    });
    panel.body.appendChild(secEl);
  });
  if (panel.activePage === "env") renderPhotoCalibSection(panel);
}
