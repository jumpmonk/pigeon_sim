import { buildBankCard } from './bankCapture.js';
import { buildHoldCard } from './holdCapture.js';
import { buildOpt1Card } from './opt1Capture.js';
import { buildRadioProfileCard } from './radioProfileCard.js';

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

function makeSection(titleText) {
  const sec = document.createElement('div');
  sec.className = 'tuning-section';
  const h = document.createElement('div');
  h.className = 'section-title';
  h.textContent = titleText;
  sec.appendChild(h);
  return sec;
}

export function buildRadioPage(panel) {
  panel.monEls = {};

  // 0. Saved Radio Setups
  const profSec = makeSection('Radio Setups');
  profSec.appendChild(buildRadioProfileCard(panel));
  panel.body.appendChild(profSec);

  // 1. Quick Start Guide
  const guideSec = makeSection('Quick Setup Steps');
  const guideBody = document.createElement('ol');
  guideBody.style.cssText = 'margin:0;padding-left:1.15rem;display:flex;flex-direction:column;gap:4px;font-size:0.71rem;line-height:1.38;color:var(--text-dim);';
  guideBody.innerHTML = `
    <li><b style="color:var(--text-main);">Wake USB HID:</b> Connect your USB radio and move any stick until status turns <b style="color:var(--accent-green);">CONNECTED</b>.</li>
    <li><b style="color:var(--text-main);">Bind Sticks &amp; Switches:</b> Click <b>Bind</b> on each stick channel and move it full throw; flip your 3-pos switches to each position and click <b>Set Fly / Auto / Off</b> and <b>Set Bank 1 / 2 / 3</b>.</li>
    <li><b style="color:var(--text-main);">Calibrate Endpoints:</b> Click <b>Calibrate Endpoints</b> below, stir both sticks into all 4 corners until bars hit <b>±100%</b>, then click <b>Done Calibrating ✓</b>.</li>
  `;
  guideSec.appendChild(guideBody);
  panel.body.appendChild(guideSec);

  // 2. Transmitter & Stick Channels
  const sticksSec = makeSection('1. Transmitter & Stick Channels');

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
  sticksSec.appendChild(txCard);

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
    sticksSec.appendChild(card);
  });
  panel.body.appendChild(sticksSec);

  // 3. 3-Position Switches
  const switchSec = makeSection('2. 3-Position Switches');
  switchSec.appendChild(buildHoldCard(panel));
  switchSec.appendChild(buildBankCard(panel));
  switchSec.appendChild(buildOpt1Card(panel));
  panel.body.appendChild(switchSec);

  // 4. Required Endpoint Calibration (Step 3) + Optional Fine Tuning
  const calSec = makeSection('3. Stick Endpoints & Fine Tuning');

  const isCal = Boolean(panel.binder?.calibrating);
  const epCard = document.createElement('div');
  epCard.className = `radio-card ${isCal ? 'binding' : ''}`.trim();

  const epTitle = document.createElement('div');
  epTitle.className = 'radio-card-title';
  epTitle.textContent = 'Calibrate Stick Endpoints (Required)';

  const rPct = Math.round((panel.cfg.rollPeak || 0.55) * 100);
  const pPct = Math.round((panel.cfg.pitchPeak || 0.55) * 100);
  const yPct = Math.round((panel.cfg.yawPeak || 0.55) * 100);
  const epSub = document.createElement('div');
  epSub.className = 'radio-card-sub';
  epSub.style.color = isCal ? 'var(--accent-amber)' : '';
  epSub.textContent = isCal
    ? 'Stir both sticks into all 4 corners until bars hit ±100%, then click Done'
    : `Captured Peaks • R:${rPct}%  P:${pPct}%  Y:${yPct}%`;

  const calBtn = makeBtn(
    isCal ? 'Done Calibrating ✓' : 'Calibrate Endpoints',
    isCal ? 'active-warn' : 'active-ok',
    () => panel.binder.toggleCalibration()
  );
  calBtn.style.width = '100%';
  calBtn.style.marginTop = '2px';

  epCard.append(epTitle, epSub, calBtn);
  calSec.appendChild(epCard);

  // Optional Center Deadzone & Bench Level Card
  const dzCard = document.createElement('div');
  dzCard.className = 'radio-card';
  const dzTop = document.createElement('div');
  dzTop.className = 'control-top';
  const dzLbl = document.createElement('span');
  dzLbl.className = 'control-label';
  dzLbl.textContent = 'Center Deadzone (Optional)';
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

  const benchRow = document.createElement('div');
  benchRow.className = 'radio-card-head';
  const benchHint = document.createElement('span');
  benchHint.className = 'radio-card-sub';
  benchHint.textContent = 'Reset test-bench attitude while tuning';
  benchRow.append(benchHint, makeBtn('Level Heli', '', () => { window.__heliLevelRequest = true; }));

  dzCard.append(dzTop, dzInp, benchRow);
  // Stick Expo Curves (saved per Radio Setup)
  const expoSpecs = [
    { id: "cyclicExpo", label: "Cyclic Expo", min: 0, max: 50, step: 2, def: 32 },
    { id: "yawExpo", label: "Tail Yaw Expo", min: 0, max: 50, step: 2, def: 25 },
    { id: "collectiveExpo", label: "Collective Expo", min: -35, max: 40, step: 2, def: 0 }
  ];
  expoSpecs.forEach((ex) => {
    const row = document.createElement("div");
    row.className = "control-row";
    const top = document.createElement("div");
    top.className = "control-top";
    const lbl = document.createElement("span");
    lbl.className = "control-label";
    lbl.textContent = ex.label;
    const val = document.createElement("span");
    val.className = "control-val";
    const curVal = panel.cfg[ex.id] ?? ex.def;
    val.textContent = `${curVal}%`;
    top.append(lbl, val);

    const inp = document.createElement("input");
    inp.type = "range";
    inp.min = ex.min;
    inp.max = ex.max;
    inp.step = ex.step;
    inp.value = curVal;
    inp.addEventListener("input", () => {
      val.textContent = `${inp.value}%`;
      panel.updateField(ex.id, Number(inp.value));
    });
    row.append(top, inp);
    dzCard.appendChild(row);
  });

  calSec.appendChild(dzCard);
  panel.body.appendChild(calSec);
}
