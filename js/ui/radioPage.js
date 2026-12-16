import { buildBankCard } from './bankCapture.js';
import { buildHoldCard } from './holdCapture.js';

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

  const guideCard = document.createElement('div');
  guideCard.className = 'radio-card';
  guideCard.style.borderColor = 'rgba(107, 154, 196, 0.45)';
  guideCard.innerHTML = `
    <div class="radio-card-title" style="color:var(--accent-blue);margin-bottom:2px;">Quick Setup Steps</div>
    <ol style="margin:0;padding-left:1.15rem;display:flex;flex-direction:column;gap:4px;font-size:0.71rem;line-height:1.38;color:var(--text-dim);">
      <li><b style="color:var(--text-main);">Wake USB HID:</b> Connect your USB radio and move any stick until status turns <b style="color:var(--accent-green);">CONNECTED</b>.</li>
      <li><b style="color:var(--text-main);">Bind Sticks &amp; Switches:</b> Click <b>Bind</b> on each stick channel and move it full throw; flip your 3-pos switches to each position and click <b>Set Fly / Auto / Off</b> and <b>Set Bank 1 / 2 / 3</b>.</li>
      <li><b style="color:var(--text-main);">Calibrate Endpoints:</b> Click <b>Calibrate Endpoints</b> below, stir both sticks into all 4 corners until bars hit <b>±100%</b>, then click <b>Done Calibrating ✓</b>.</li>
    </ol>
  `;
  sec.appendChild(guideCard);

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
  txSub.style.wordBreak = 'break-word';
  txSub.textContent = 'Move any stick or flip a switch if browser has not woken USB HID yet.';
  panel.txSubEl = txSub;
  txCard.append(txHead, txSub);
  sec.appendChild(txCard);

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
      epBar.append(epInfo);
      card.append(head, mRow, epBar);
    } else {
      card.append(head, mRow);
    }
    sec.appendChild(card);
  });

  // 3-Position Throttle Hold / Motor Card + 3-Position Headspeed Card
  sec.appendChild(buildHoldCard(panel));
  sec.appendChild(buildBankCard(panel));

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
  const isCal = Boolean(panel.binder?.calibrating);
  epTxt.style.color = isCal ? 'var(--accent-amber)' : '';
  epTxt.textContent = isCal ? 'Stir sticks to all 4 corners until bars hit ±100%, then click Done' : `Peaks R:${rPct}% P:${pPct}% Y:${yPct}%`;

  const resetEpBtn = makeBtn(
    isCal ? 'Done Calibrating ✓' : 'Calibrate Endpoints',
    isCal ? 'active-warn' : 'active-ok',
    () => panel.binder.toggleCalibration()
  );

  epRow.append(epTxt, makeBtn('Level Heli', '', () => { window.__heliLevelRequest = true; }), resetEpBtn);
  dzCard.append(dzTop, dzInp, epRow);
  sec.appendChild(dzCard);
  panel.body.appendChild(sec);
}
