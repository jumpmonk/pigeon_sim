import { getPresetValues } from '../core/config.js';
const CHANNELS = [
  { key: 'col', label: 'Collective', prompt: 'Push Collective FULL UP (+)' },
  { key: 'yaw', label: 'Tail Rudder', prompt: 'Push Rudder FULL RIGHT (+)' },
  { key: 'pitch', label: 'Elevator', prompt: 'Pull Elevator FULL BACK (+)' },
  { key: 'roll', label: 'Aileron', prompt: 'Push Aileron FULL RIGHT (+)' }
];

function makeBtn(text, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `btn-mini ${cls || ''}`.trim();
  b.textContent = text;
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

export function buildRadioPage(panel) {
  const sec = document.createElement('div');
  sec.className = 'tuning-section';
  panel.monEls = {};

  // Live USB Transmitter Connection Card
  const txCard = document.createElement('div');
  txCard.className = 'radio-card';
  const txHead = document.createElement('div');
  txHead.className = 'radio-card-head';
  const txTitle = document.createElement('div');
  txTitle.className = 'radio-card-title';
  txTitle.textContent = 'USB Transmitter Status';
  const txPill = document.createElement('span');
  txPill.className = 'status-pill';
  txPill.textContent = 'Scanning...';
  panel.txStatusEl = txPill;
  txHead.append(txTitle, txPill);

  const txSub = document.createElement('div');
  txSub.className = 'radio-card-sub';
  txSub.textContent = 'Move any stick or flip a switch if browser has not woken USB HID yet.';
  panel.txSubEl = txSub;
  txCard.append(txHead, txSub);
  sec.appendChild(txCard);
  // Transmitter Hardware Profile Card (Spektrum vs Mikado VBar Control Classic)
  const profCard = document.createElement('div');
  profCard.className = 'radio-card';
  const profHead = document.createElement('div');
  profHead.className = 'radio-card-head';
  const profLeft = document.createElement('div');
  const profTitle = document.createElement('div');
  profTitle.className = 'radio-card-title';
  profTitle.textContent = 'Transmitter Profile';
  const profSub = document.createElement('div');
  profSub.className = 'radio-card-sub';
  profSub.textContent = panel.cfg.radioProfile === 'vbar'
    ? 'Mikado VBar (Classic/Touch/EVO): 72% USB throw + curve linearization'
    : 'Spektrum / Futaba / ELRS: 85–100% linear USB HID curve';
  profLeft.append(profTitle, profSub);

  const profSel = document.createElement('select');
  profSel.style.maxWidth = '155px';
  Array.of(
    ['spektrum', 'Spektrum / Futaba / ELRS'],
    ['vbar', 'Mikado VBar (Classic / Touch / EVO)']
  ).forEach(([val, lbl]) => {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = lbl;
    profSel.appendChild(opt);
  });
  profSel.value = panel.cfg.radioProfile || 'spektrum';
  profSel.addEventListener('change', () => {
    const mode = profSel.value;
    const peak = mode === 'vbar' ? 0.72 : 0.85;
    const colEp = mode === 'vbar' ? 0.74 : 0.85;
    const isVbar = panel.cfg.radioProfile === 'vbar';
      const basePeak = isVbar ? 0.72 : 0.85;
      const baseCol = isVbar ? 0.74 : 0.85;
      ['colPeak', 'yawPeak', 'pitchPeak', 'rollPeak'].forEach((k) => { panel.cfg[k] = basePeak; });
      panel.cfg.colMin = -baseCol;
      panel.cfg.colMax = baseCol;
    panel.cfg.radioProfile = mode;
    if (panel.cfg.preset && panel.cfg.preset !== 'user') {
      Object.assign(panel.cfg, getPresetValues(panel.cfg.preset, mode));
    }
    panel.updateField('radioProfile', mode);
    panel.render();
    profSel.blur();
  });

  profHead.append(profLeft, profSel);
  profCard.appendChild(profHead);
  sec.appendChild(profCard);


  CHANNELS.forEach((ch) => {
    const isBind = panel.bindTarget === ch.key;
    const card = document.createElement('div');
    card.className = `radio-card ${isBind ? 'binding' : ''}`.trim();

    const head = document.createElement('div');
    head.className = 'radio-card-head';
    const left = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'radio-card-title';
    title.textContent = ch.label;

    const sub = document.createElement('div');
    sub.className = 'radio-card-sub';
    sub.style.color = isBind ? 'var(--accent-amber)' : '';
    sub.textContent = isBind ? ch.prompt : `Axis ${panel.cfg[`${ch.key}Axis`]}`;
    left.append(title, sub);

    const btns = document.createElement('div');
    btns.className = 'radio-card-btns';
    if (isBind) {
      btns.append(makeBtn('Cancel', '', () => panel.cancelBind()));
    } else {
      btns.append(
        makeBtn('Bind', 'active-ok', () => panel.startBind(ch.key, ch.prompt)),
        makeBtn(panel.cfg[`${ch.key}Inv`] ? 'Rev' : 'Norm', panel.cfg[`${ch.key}Inv`] ? 'active-warn' : '', () => {
          panel.updateField(`${ch.key}Inv`, !panel.cfg[`${ch.key}Inv`]);
          panel.render();
        })
      );
    }
    head.append(left, btns);

    const mRow = document.createElement('div');
    mRow.className = 'tx-mon-row';
    const tag = document.createElement('span');
    tag.textContent = ch.key.toUpperCase();
    const track = document.createElement('div');
    track.className = 'tx-bar-track';
    const bar = document.createElement('div');
    bar.className = 'tx-bar-fill';
    track.appendChild(bar);
    const val = document.createElement('span');
    val.style.textAlign = 'right';
    val.textContent = '0%';
    mRow.append(tag, track, val);
    panel.monEls[ch.key] = { bar, val };

    if (ch.key === 'col') {
      const epBar = document.createElement('div');
      epBar.className = 'radio-card-head';
      const epInfo = document.createElement('span');
      panel.colRawEl = epInfo;
      epInfo.className = 'radio-card-sub';
      epInfo.textContent = `Endpoints: ${Math.round((panel.cfg.colMin ?? -0.85) * 100)}% to +${Math.round((panel.cfg.colMax ?? 0.85) * 100)}%`;
      const epBtns = document.createElement('div');
      epBtns.className = 'radio-card-btns';
      epBtns.append(
        makeBtn('Set Min (-)', '', () => panel.binder.captureColEndpoint('min')),
        makeBtn('Set Max (+)', 'active-ok', () => panel.binder.captureColEndpoint('max'))
      );
      epBar.append(epInfo, epBtns);
      card.append(head, mRow, epBar);
    } else {
      card.append(head, mRow);
    }
    sec.appendChild(card);
  });

  // Throttle Hold Card
  const isBindH = panel.bindTarget === 'hold';
  const hCard = document.createElement('div');
  hCard.className = `radio-card ${isBindH ? 'binding' : ''}`.trim();
  const hHead = document.createElement('div');
  hHead.className = 'radio-card-head';
  const hLeft = document.createElement('div');
  const hTitle = document.createElement('div');
  hTitle.className = 'radio-card-title';
  hTitle.textContent = 'Throttle Hold';
  const hSub = document.createElement('div');
  hSub.className = 'radio-card-sub';
  hSub.style.color = isBindH ? 'var(--accent-amber)' : '';
  hSub.textContent = isBindH
    ? 'Flip Throttle Hold switch now...'
    : (panel.cfg.holdType !== 'none' && (panel.cfg.holdIndex ?? -1) >= 0)
      ? `${panel.cfg.holdType === 'axis' ? 'Axis' : 'Button'} ${panel.cfg.holdIndex}`
      : 'Unbound (Spacebar only)';
  hLeft.append(hTitle, hSub);

  const hPill = document.createElement('span');
  hPill.className = 'status-pill';
  hPill.textContent = 'OFF';
  panel.holdStateEl = hPill;

  const hBtns = document.createElement('div');
  hBtns.className = 'radio-card-btns';
  if (isBindH) {
    hBtns.append(hPill, makeBtn('Cancel', '', () => panel.cancelBind()));
  } else {
    hBtns.append(
      hPill,
      makeBtn('Bind', 'active-ok', () => panel.startBind('hold', 'Flip Throttle Hold switch')),
      makeBtn(panel.cfg.holdInv ? 'Rev' : 'Norm', panel.cfg.holdInv ? 'active-warn' : '', () => {
        panel.updateField('holdInv', !panel.cfg.holdInv);
        panel.render();
      })
    );
  }
  hHead.append(hLeft, hBtns);
  hCard.appendChild(hHead);
  sec.appendChild(hCard);

  // Headspeed Bank Switch Card
  const isBindB = panel.bindTarget === 'bank';
  const bCard = document.createElement('div');
  bCard.className = `radio-card ${isBindB ? 'binding' : ''}`.trim();
  const bHead = document.createElement('div');
  bHead.className = 'radio-card-head';
  const bLeft = document.createElement('div');
  const bTitle = document.createElement('div');
  bTitle.className = 'radio-card-title';
  bTitle.textContent = 'Headspeed Switch';
  const bSub = document.createElement('div');
  bSub.className = 'radio-card-sub';
  bSub.style.color = isBindB ? 'var(--accent-amber)' : '';
  bSub.textContent = isBindB
    ? 'Flip Headspeed switch now...'
    : panel.cfg.bankType === 'axis'
      ? `3-Pos Axis ${panel.cfg.bankIndex} (1850 / 2150 / 2300)`
      : panel.cfg.bankType === 'button'
        ? `Button ${panel.cfg.bankIndex} (1850 / 2150 / 2300)`
        : 'Unbound (Fixed Governor)';
  bLeft.append(bTitle, bSub);

  const bPill = document.createElement('span');
  bPill.className = 'status-pill ok';
  bPill.textContent = `${panel.cfg.rpm} RPM`;
  panel.bankStateEl = bPill;

  const bBtns = document.createElement('div');
  bBtns.className = 'radio-card-btns';
  if (isBindB) {
    bBtns.append(bPill, makeBtn('Cancel', '', () => panel.cancelBind()));
  } else {
    bBtns.append(
      bPill,
      makeBtn('Bind', 'active-ok', () => panel.startBind('bank', 'Flip Headspeed switch')),
      makeBtn('Clear', '', () => {
        panel.cfg.bankType = 'none';
        panel.cfg.bankIndex = -1;
        panel.updateField('bankType', 'none');
        panel.render();
      })
    );
  }
  bHead.append(bLeft, bBtns);
  bCard.appendChild(bHead);
  sec.appendChild(bCard);

  // Deadzone & Endpoints Card
  const dzCard = document.createElement('div');
  dzCard.className = 'radio-card';
  const dzTop = document.createElement('div');
  dzTop.className = 'control-top';
  const dzLbl = document.createElement('span');
  dzLbl.className = 'control-label';
  dzLbl.textContent = 'Center Deadzone';
  const dzVal = document.createElement('span');
  dzVal.className = 'control-val';
  dzVal.textContent = `${Math.round((panel.cfg.deadzone || 0.04) * 100)}%`;
  dzTop.append(dzLbl, dzVal);

  const dzInp = document.createElement('input');
  dzInp.type = 'range';
  dzInp.min = 0;
  dzInp.max = 0.15;
  dzInp.step = 0.01;
  dzInp.value = panel.cfg.deadzone || 0.04;
  dzInp.addEventListener('input', () => {
    dzVal.textContent = `${Math.round(Number(dzInp.value) * 100)}%`;
    panel.updateField('deadzone', Number(dzInp.value));
  });

  const epRow = document.createElement('div');
  epRow.className = 'radio-card-head';
  const epTxt = document.createElement('span');
  epTxt.className = 'radio-card-sub';
  const rPct = Math.round((panel.cfg.rollPeak || 0.55) * 100);
  const pPct = Math.round((panel.cfg.pitchPeak || 0.55) * 100);
  const yPct = Math.round((panel.cfg.yawPeak || 0.55) * 100);
  epTxt.textContent = `Peaks R:${rPct}% P:${pPct}% Y:${yPct}%`;

  const resetEpBtn = makeBtn(
    panel._epResetDone ? 'Endpoints Reset ✓' : 'Reset Endpoints',
    panel._epResetDone ? 'active-ok' : '',
    () => {
      ['colPeak', 'yawPeak', 'pitchPeak', 'rollPeak'].forEach((k) => { panel.cfg[k] = 0.52; });
      panel.cfg.colMin = -0.55;
      panel.cfg.colMax = 0.55;
      panel._epResetDone = true;
      panel.updateField('rollPeak', 0.52);
      panel.render();
      clearTimeout(panel._epResetTimer);
      panel._epResetTimer = setTimeout(() => {
        panel._epResetDone = false;
        if (panel.activePage === 'radio') panel.render();
      }, 1600);
    }
  );

  epRow.append(epTxt, makeBtn('Level Heli', '', () => { window.__heliLevelRequest = true; }), resetEpBtn);
  dzCard.append(dzTop, dzInp, epRow);
  sec.appendChild(dzCard);
  panel.body.appendChild(sec);
}
