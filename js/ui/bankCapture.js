import { saveConfig } from '../core/config.js';

export const BANK_RPMS = Array.of(1850, 2150, 2300);
export const BANK_RPMS_580 = Array.of(2200, 2550, 2750);
export const BANK_RPMS_QS1 = Array.of(4400, 5100, 5600);
export const getBankRpmsForModel = (m) => (m === "qs1" ? BANK_RPMS_QS1 : (m === "pro580" || m === "pro580_nitro") ? BANK_RPMS_580 : BANK_RPMS);

export function getNonStickSnapshot(pad, cfg) {
  const btns = pad.buttons || [];
  const axes = pad.axes || [];
  const stickAxes = new Set([cfg.colAxis, cfg.yawAxis, cfg.pitchAxis, cfg.rollAxis]);

  const pressed = [];
  for (let i = 0; i < btns.length; i++) {
    if (btns[i]?.pressed || (btns[i]?.value ?? 0) > 0.5) pressed.push(i);
  }

  const auxAxes = {};
  for (let i = 0; i < axes.length; i++) {
    if (stickAxes.has(i)) continue;
    auxAxes[i] = Number((axes[i] ?? 0).toFixed(3));
  }

  return { pressed, auxAxes };
}

// Find only the buttons and axes that vary across the 3 captured slots of THIS switch
function getRelevantControls(states) {
  const valid = states.filter((st) => st && Array.isArray(st.pressed));
  const relBtns = new Set();
  const relAxes = new Set();

  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      const a = valid[i], b = valid[j];
      a.pressed.forEach((btn) => { if (!b.pressed.includes(btn)) relBtns.add(btn); });
      b.pressed.forEach((btn) => { if (!a.pressed.includes(btn)) relBtns.add(btn); });

      Object.keys(a.auxAxes || {}).forEach((ax) => {
        if (Math.abs((a.auxAxes[ax] ?? 0) - (b.auxAxes?.[ax] ?? 0)) > 0.18) relAxes.add(Number(ax));
      });
    }
  }

  // Fallback when only 1 slot is captured so far
  if (valid.length === 1) {
    valid[0].pressed.forEach((btn) => relBtns.add(btn));
    Object.entries(valid[0].auxAxes || {}).forEach(([ax, val]) => {
      if (Math.abs(val) > 0.25) relAxes.add(Number(ax));
    });
  }

  return { relBtns, relAxes };
}

export function evaluateDomainSlot(pad, cfg, states) {
  if (!pad || !Array.isArray(states) || !states.some(Boolean)) return -1;

  const live = getNonStickSnapshot(pad, cfg);
  const { relBtns, relAxes } = getRelevantControls(states);

  let bestSlot = -1;
  let bestScore = Infinity;

  for (let s = 0; s < 3; s++) {
    const st = states[s];
    if (!st || !Array.isArray(st.pressed)) continue;

    let btnDiff = 0;
    relBtns.forEach((b) => {
      if (live.pressed.includes(b) !== st.pressed.includes(b)) btnDiff += 10;
    });

    let axisDiff = 0;
    relAxes.forEach((ax) => {
      if (live.auxAxes[ax] !== undefined && st.auxAxes?.[ax] !== undefined) {
        axisDiff += Math.abs(live.auxAxes[ax] - st.auxAxes[ax]);
      }
    });

    const total = btnDiff + axisDiff;
    if (total < bestScore) {
      bestScore = total;
      bestSlot = s;
    }
  }

  return bestScore < 0.58 ? bestSlot : -1;
}

export function evaluateBankSlot(pad, cfg) {
  return evaluateDomainSlot(pad, cfg, cfg?.bankStates);
}

export function captureBankSlot(pad, cfg, slotIndex) {
  if (!pad) return;
  if (!Array.isArray(cfg.bankStates) || cfg.bankStates.length !== 3) {
    cfg.bankStates = [null, null, null];
  }
  cfg.bankStates[slotIndex] = getNonStickSnapshot(pad, cfg);
  cfg.radioConfigured = true;
  saveConfig(cfg);
}

export function formatSnapLabel(st, allStates = []) {
  if (!st || !Array.isArray(st.pressed)) return 'Unset';
  const { relBtns, relAxes } = getRelevantControls(allStates);
  const shownBtns = relBtns.size > 0 ? st.pressed.filter((b) => relBtns.has(b)) : st.pressed;
  if (shownBtns.length > 0) return shownBtns.map((b) => `B${b}`).join('+');

  for (const ax of relAxes) {
    const v = st.auxAxes?.[ax];
    if (v !== undefined) return `A${ax}:${v >= 0 ? '+' : ''}${v.toFixed(2)}`;
  }
  const anyMoved = Object.entries(st.auxAxes || {}).find(([, v]) => Math.abs(v) > 0.25);
  if (anyMoved) return `A${anyMoved[0]}:${anyMoved[1] >= 0 ? '+' : ''}${anyMoved[1].toFixed(2)}`;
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

  getBankRpmsForModel(panel.cfg.heliModel).forEach((rpm, slot) => {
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
    meta.textContent = `${rpm} • ${formatSnapLabel(st, states)}`;

    col.append(btn, meta);
    grid.appendChild(col);
  });

  bCard.append(bHead, grid);
  return bCard;
}
