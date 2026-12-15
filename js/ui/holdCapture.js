import { saveConfig } from '../core/config.js';
import { getNonStickSnapshot, formatSnapLabel, scoreSnapshot } from './bankCapture.js';

export const HOLD_MODES = [
  { slot: 0, name: 'Fly', desc: 'Governor' },
  { slot: 1, name: 'Auto', desc: 'Fast Bailout' },
  { slot: 2, name: 'Off', desc: 'Soft Start' }
];

export function evaluateHoldSlot(pad, cfg) {
  const states = Array.isArray(cfg?.holdStates) ? cfg.holdStates : null;
  if (!pad || !states || !states.some(Boolean)) return -1;

  const live = getNonStickSnapshot(pad, cfg, 'hold');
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

export function captureHoldSlot(pad, cfg, slotIndex) {
  if (!pad) return;
  if (!Array.isArray(cfg.holdStates) || cfg.holdStates.length !== 3) {
    cfg.holdStates = [null, null, null];
  }
  cfg.holdStates[slotIndex] = getNonStickSnapshot(pad, cfg, 'hold');
  cfg.radioConfigured = true;
  saveConfig(cfg);
}

export function buildHoldCard(panel) {
  const card = document.createElement('div');
  card.className = 'radio-card';

  const head = document.createElement('div');
  head.className = 'radio-card-head';

  const left = document.createElement('div');
  const title = document.createElement('div');
  title.className = 'radio-card-title';
  title.textContent = 'Throttle Hold / Motor (3-Pos)';
  const sub = document.createElement('div');
  sub.className = 'radio-card-sub';
  sub.textContent = 'Flip switch to each position & click Set (or Key [Space])';
  left.append(title, sub);

  const pill = document.createElement('span');
  pill.className = 'status-pill';
  pill.textContent = 'FLY';
  panel.holdStateEl = pill;

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn-mini';
  clearBtn.textContent = 'Clear';
  clearBtn.addEventListener('click', () => {
    panel.cfg.holdStates = [null, null, null];
    panel.cfg.holdType = 'none';
    panel.cfg.holdIndex = -1;
    panel.updateField('holdStates', [null, null, null]);
    panel.render();
  });

  const right = document.createElement('div');
  right.className = 'radio-card-btns';
  right.append(pill, clearBtn);
  head.append(left, right);

  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:4px;';
  const states = Array.isArray(panel.cfg.holdStates) ? panel.cfg.holdStates : [null, null, null];

  HOLD_MODES.forEach(({ slot, name, desc }) => {
    const st = states[slot];
    const col = document.createElement('div');
    col.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 4px;border:1px solid var(--border-subtle);border-radius:5px;background:rgba(255,255,255,0.02);';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn-mini ${st ? 'active-ok' : ''}`.trim();
    btn.style.width = '100%';
    btn.textContent = `Set ${name}`;
    btn.addEventListener('click', () => panel.binder.captureHoldState(slot));

    const meta = document.createElement('span');
    meta.className = 'radio-card-sub';
    meta.style.fontSize = '0.66rem';
    meta.textContent = `${desc} • ${formatSnapLabel(st)}`;

    col.append(btn, meta);
    grid.appendChild(col);
  });

  card.append(head, grid);
  return card;
}
