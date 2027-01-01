import { renderPhotoCalibSection } from './panoCalibSection.js';
import { SECTIONS_BY_PAGE } from './tuningSchema.js';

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
