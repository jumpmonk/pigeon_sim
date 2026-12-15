import { saveConfig } from '../core/config.js';

export const BANK_RPMS = Array.of(1850, 2150, 2300);

function collectStateButtons(states, outSet) {
  if (!Array.isArray(states)) return;
  states.forEach((st) => {
    if (!st) return;
    if (Array.isArray(st.pressed)) st.pressed.forEach((b) => outSet.add(b));
    else if (st.type === 'button' && st.index >= 0) outSet.add(st.index);
  });
}

function collectStateAxes(states, outSet) {
  if (!Array.isArray(states)) return;
  states.forEach((st) => {
    if (!st) return;
    if (st.auxAxes) {
      Object.entries(st.auxAxes).forEach(([k, v]) => { if (Math.abs(v) > 0.25) outSet.add(Number(k)); });
    } else if (st.type === 'axis' && st.index >= 0) {
      outSet.add(st.index);
    }
  });
}

export function getNonStickSnapshot(pad, cfg, domain = 'bank') {
  const btns = pad.buttons || [];
  const axes = pad.axes || [];
  const ignoreBtns = new Set();
  const stickAxes = new Set([cfg.colAxis, cfg.yawAxis, cfg.pitchAxis, cfg.rollAxis]);

  if (domain === 'bank') {
    if (cfg.holdType === 'button' && (cfg.holdIndex ?? -1) >= 0) ignoreBtns.add(cfg.holdIndex);
    if (cfg.holdType === 'axis' && (cfg.holdIndex ?? -1) >= 0) stickAxes.add(cfg.holdIndex);
    collectStateButtons(cfg.holdStates, ignoreBtns);
    collectStateAxes(cfg.holdStates, stickAxes);
  } else if (domain === 'hold') {
    collectStateButtons(cfg.bankStates, ignoreBtns);
    collectStateAxes(cfg.bankStates, stickAxes);
  }

  const pressed = [];
  for (let i = 0; i < btns.length; i++) {
    if (ignoreBtns.has(i)) continue;
    if (btns[i]?.pressed || (btns[i]?.value ?? 0) > 0.5) pressed.push(i);
  }

  const auxAxes = {};
  for (let i = 0; i < axes.length; i++) {
    if (stickAxes.has(i)) continue;
    auxAxes[i] = Number((axes[i] ?? 0).toFixed(3));
  }

  return { pressed, auxAxes };
}

export function scoreSnapshot(live, st) {
  const targetPressed = Array.isArray(st.pressed)
    ? st.pressed
    : (st.type === 'button' && st.index >= 0 ? [st.index] : []);
  const targetAxes = st.auxAxes
    ? st.auxAxes
    : (st.type === 'axis' && st.index >= 0 ? { [st.index]: st.val } : {});

  let btnDiff = 0;
  const allBtns = new Set([...live.pressed, ...targetPressed]);
  allBtns.forEach((b) => {
    if (live.pressed.includes(b) !== targetPressed.includes(b)) btnDiff += 10;
  });

  let axisDiff = 0;
  Object.keys(targetAxes).forEach((k) => {
    const idx = Number(k);
    if (live.auxAxes[idx] !== undefined) {
      axisDiff += Math.abs(live.auxAxes[idx] - targetAxes[idx]);
    }
  });

  return btnDiff + axisDiff;
}

export function evaluateBankSlot(pad, cfg) {
  const states = Array.isArray(cfg?.bankStates) ? cfg.bankStates : null;
  if (!pad || !states || !states.some(Boolean)) return -1;

  const live = getNonStickSnapshot(pad, cfg, 'bank');
  let bestSlot = -1;
  let bestScore = Infinity;

  for (let s = 0; s < 3; s++) {
    const st = states[s];
    if (!st) continue;
    const score = scoreSnapshot(live, st);
    if (score < bestScore) {
      bestScore = score;
      bestSlot = s;
    }
  }
  return bestScore < 5 ? bestSlot : -1;
}

export function captureBankSlot(pad, cfg, slotIndex) {
  if (!pad) return;
  if (!Array.isArray(cfg.bankStates) || cfg.bankStates.length !== 3) {
    cfg.bankStates = [null, null, null];
  }
  cfg.bankStates[slotIndex] = getNonStickSnapshot(pad, cfg, 'bank');
  cfg.radioConfigured = true;
  saveConfig(cfg);
}

export function formatSnapLabel(st) {
  if (!st) return 'Unset';
  if (Array.isArray(st.pressed)) {
    if (st.pressed.length > 0) return st.pressed.map((b) => `B${b}`).join('+');
    const movedAxis = Object.entries(st.auxAxes || {}).find(([, v]) => Math.abs(v) > 0.25);
    if (movedAxis) return `A${movedAxis[0]}:${movedAxis[1] >= 0 ? '+' : ''}${movedAxis[1].toFixed(2)}`;
    return 'Neutral';
  }
  if (st.type === 'button') return `B${st.index}`;
  if (st.type === 'axis') return `A${st.index} (${st.val})`;
  return 'Neutral';
}

export function buildBankCard(panel) {
  const bCard = document.createElement('div');
  bCard.className = 'radio-card';

  const bHead = document.createElement('div');
  bHead.className = 'radio-card-head';

  const bLeft = document.createElement('div');
  const bTitle = document.createElement('div');
  bTitle.className = 'radio-card-title';
  bTitle.textContent = 'Headspeed Switch (3-Pos)';
  const bSub = document.createElement('div');
  bSub.className = 'radio-card-sub';
  bSub.textContent = 'Flip switch to each position & click Set (or Keys [1 / 2 / 3])';
  bLeft.append(bTitle, bSub);

  const bPill = document.createElement('span');
  bPill.className = 'status-pill ok';
  bPill.textContent = `${panel.cfg.rpm} RPM`;
  panel.bankStateEl = bPill;

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn-mini';
  clearBtn.textContent = 'Clear';
  clearBtn.addEventListener('click', () => {
    panel.cfg.bankStates = [null, null, null];
    panel.updateField('bankStates', [null, null, null]);
    panel.render();
  });

  const bRight = document.createElement('div');
  bRight.className = 'radio-card-btns';
  bRight.append(bPill, clearBtn);
  bHead.append(bLeft, bRight);

  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:4px;';
  const states = Array.isArray(panel.cfg.bankStates) ? panel.cfg.bankStates : [null, null, null];

  BANK_RPMS.forEach((rpm, slot) => {
    const st = states[slot];
    const col = document.createElement('div');
    col.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 4px;border:1px solid var(--border-subtle);border-radius:5px;background:rgba(255,255,255,0.02);';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn-mini ${st ? 'active-ok' : ''}`.trim();
    btn.style.width = '100%';
    btn.textContent = `Set Bank ${slot + 1}`;
    btn.addEventListener('click', () => panel.binder.captureBankState(slot));

    const meta = document.createElement('span');
    meta.className = 'radio-card-sub';
    meta.style.fontSize = '0.66rem';
    meta.textContent = `${rpm} • ${formatSnapLabel(st)}`;

    col.append(btn, meta);
    grid.appendChild(col);
  });

  bCard.append(bHead, grid);
  return bCard;
}
