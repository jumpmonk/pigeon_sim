import { saveConfig } from '../core/config.js';
import { getNonStickSnapshot, evaluateDomainSlot, formatSnapLabel } from './bankCapture.js';

export function evaluateOpt1Slot(pad, cfg) {
  return evaluateDomainSlot(pad, cfg, cfg?.opt1States);
}

export function captureOpt1Slot(pad, cfg, slotIndex) {
  if (!pad) return;
  if (!Array.isArray(cfg.opt1States) || cfg.opt1States.length !== 2) {
    cfg.opt1States = [null, null];
  }
  cfg.opt1States[slotIndex] = getNonStickSnapshot(pad, cfg);
  cfg.radioConfigured = true;
  saveConfig(cfg);
}

export function buildOpt1Card(panel) {
  const card = document.createElement('div');
  card.className = 'radio-card';

  const head = document.createElement('div');
  head.className = 'radio-card-head';

  const left = document.createElement('div');
  const title = document.createElement('div');
  title.className = 'radio-card-title';
  title.textContent = 'Option 1 Switch (2-Pos)';
  const sub = document.createElement('div');
  sub.className = 'radio-card-sub';
  sub.textContent = 'Flip switch to Off & On positions & click Set (or Key [P])';
  left.append(title, sub);

  const pill = document.createElement('span');
  pill.className = `status-pill ${panel.cfg.opt1State === 'on' ? 'ok' : ''}`.trim();
  pill.textContent = panel.cfg.opt1State === 'on' ? 'ON' : 'OFF';
  panel.opt1StateEl = pill;

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn-mini';
  clearBtn.textContent = 'Clear';
  clearBtn.addEventListener('click', () => {
    panel.cfg.opt1States = [null, null];
    panel.updateField('opt1States', [null, null]);
    panel.render();
  });

  const right = document.createElement('div');
  right.className = 'radio-card-btns';
  right.append(pill, clearBtn);
  head.append(left, right);

  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-top:4px;';
  const states = Array.isArray(panel.cfg.opt1States) ? panel.cfg.opt1States : [null, null];

  ['Off', 'On'].forEach((label, slot) => {
    const st = states[slot];
    const col = document.createElement('div');
    col.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 4px;border:1px solid var(--border-subtle);border-radius:5px;background:rgba(255,255,255,0.02);';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn-mini ${st ? 'active-ok' : ''}`.trim();
    btn.style.width = '100%';
    btn.textContent = `Set ${label}`;
    btn.addEventListener('click', () => panel.binder.captureOpt1State(slot));

    const meta = document.createElement('span');
    meta.className = 'radio-card-sub';
    meta.style.fontSize = '0.66rem';
    meta.textContent = formatSnapLabel(st, states);

    col.append(btn, meta);
    grid.appendChild(col);
  });

  card.append(head, grid);
  return card;
}
