const TX_CHANNELS = [
  ['col', 'Collective (Left Vert)'],
  ['yaw', 'Tail Yaw (Left Horiz)'],
  ['pitch', 'Elevator (Right Vert)'],
  ['roll', 'Aileron (Right Horiz)']
];

export class TxPanel {
  constructor(cfg, onNotify, onRefresh) {
    this.cfg = cfg;
    this.onNotify = onNotify;
    this.onRefresh = onRefresh;
    this.learning = null;
    this.activeBtn = null;
    this.learnStart = 0;
    this.baseAxes = [];
    this.baseBtns = [];
    this.prevAxes = [];
    this.lastMovedTag = 'none yet';
  }

  getActiveGamepad() {
    if (!navigator.getGamepads) return null;
    const gps = Array.from(navigator.getGamepads()).filter((g) => g && g.connected);
    if (gps.length === 0) return null;
    // Prefer the gamepad that has the most axes (skips 0-axis virtual HID devices on macOS)
    return gps.sort((a, b) => b.axes.length - a.axes.length)[0];
  }

  clearActiveBtn() {
    if (this.activeBtn) {
      this.activeBtn.textContent = 'Learn';
      this.activeBtn.classList.remove('active-warn');
      this.activeBtn = null;
    }
  }

  startLearn(target, btnEl) {
    if (this.learning === target) {
      this.learning = null;
      this.clearActiveBtn();
      this.onNotify('Learn cancelled', false);
      return;
    }

    const gp = this.getActiveGamepad();
    if (!gp) {
      this.onNotify('No USB TX detected — wiggle sticks or press a TX button first!', false);
      return;
    }

    this.clearActiveBtn();
    this.learning = target;
    this.activeBtn = btnEl;
    if (btnEl) {
      btnEl.textContent = 'Move...';
      btnEl.classList.add('active-warn');
    }

    this.learnStart = performance.now();
    this.baseAxes = Array.from(gp.axes);
    this.baseBtns = gp.buttons.map((b) => Boolean(b?.pressed));
    this.onNotify(`Move or flip ${target.toUpperCase()} now...`, false);
  }

  poll() {
    const gp = this.getActiveGamepad();
    const mon = document.getElementById('txRawMonitor');
    if (!gp) {
      if (mon) mon.textContent = 'Waiting for USB HID — move a stick or flip a switch...';
      return;
    }

    for (let i = 0; i < gp.axes.length; i++) {
      const prev = this.prevAxes[i] ?? gp.axes[i];
      if (Math.abs(gp.axes[i] - prev) > 0.08) {
        this.lastMovedTag = `Axis A${i} (${gp.axes[i] >= 0 ? '+' : ''}${gp.axes[i].toFixed(2)})`;
      }
      this.prevAxes[i] = gp.axes[i];
    }

    const pressedBtns = [];
    gp.buttons.forEach((b, i) => {
      if (b?.pressed) {
        pressedBtns.push(`B${i}`);
        this.lastMovedTag = `Button B${i} (PRESSED)`;
      }
    });

    if (mon) {
      const axesStr = Array.from(gp.axes)
        .map((v, i) => `A${i}:${v >= 0 ? '+' : ''}${v.toFixed(2)}`)
        .join(' ');
      mon.textContent =
        `DEVICE: ${gp.id.slice(0, 32)}\n` +
        `LAST INPUT: ${this.lastMovedTag}\n` +
        `AXES (${gp.axes.length}): ${axesStr}\n` +
        `BUTTONS (${gp.buttons.length}): ${pressedBtns.length ? pressedBtns.join(', ') : 'none'}`;
    }

    if (!this.learning || performance.now() - this.learnStart < 160) return;

    let bestAxis = -1;
    let bestDelta = 0.22;
    for (let i = 0; i < gp.axes.length; i++) {
      const delta = Math.abs((gp.axes[i] ?? 0) - (this.baseAxes[i] ?? 0));
      if (delta > bestDelta) {
        bestDelta = delta;
        bestAxis = i;
      }
    }

    const toggledBtn = gp.buttons.findIndex((b, i) => Boolean(b?.pressed) !== this.baseBtns[i]);

    if (bestAxis !== -1) {
      if (this.learning === 'hold') {
        this.cfg.holdBinding = `A${bestAxis}`;
        this.cfg.invHold = (gp.axes[bestAxis] ?? 0) < 0;
      } else if (this.learning === 'bank') {
        this.cfg.bankBinding = `A${bestAxis}`;
      } else {
        this.cfg.txMap[this.learning] = bestAxis;
      }
      const done = this.learning.toUpperCase();
      this.learning = null;
      this.clearActiveBtn();
      this.onRefresh();
      this.onNotify(`Mapped ${done} to Axis A${bestAxis}`);
    } else if (toggledBtn !== -1 && (this.learning === 'hold' || this.learning === 'bank')) {
      if (this.learning === 'hold') {
        this.cfg.holdBinding = `B${toggledBtn}`;
        this.cfg.invHold = !gp.buttons[toggledBtn]?.pressed;
      } else {
        this.cfg.bankBinding = `B${toggledBtn}`;
      }
      const done = this.learning.toUpperCase();
      this.learning = null;
      this.clearActiveBtn();
      this.onRefresh();
      this.onNotify(`Mapped ${done} to Button B${toggledBtn}`);
    }
  }

  buildSwitchRow(title, sub, bindKey, invKey, isBank = false) {
    const row = document.createElement('div');
    row.className = 'setting-row';
    row.innerHTML = `<label>${title}<small>${sub}</small></label>`;

    const ctrl = document.createElement('div');
    ctrl.className = 'setting-ctrl';

    const sel = document.createElement('select');
    sel.add(new Option('None', 'none'));
    for (let i = 0; i < 16; i++) sel.add(new Option(isBank ? `3-Pos A${i}` : `A${i}`, `A${i}`));
    const maxBtn = isBank ? 31 : 32;
    for (let i = 0; i < maxBtn; i++) sel.add(new Option(isBank ? `B${i}/B${i + 1}` : `B${i}`, `B${i}`));
    sel.value = this.cfg[bindKey] || 'none';
    sel.addEventListener('change', (e) => { this.cfg[bindKey] = e.target.value; this.onNotify(); });

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Learn';
    btn.addEventListener('click', () => this.startLearn(isBank ? 'bank' : 'hold', btn));

    const lbl = document.createElement('label');
    lbl.style.cssText = 'flex-direction:row;align-items:center;gap:0.25rem;font-size:0.72rem;color:var(--dim);';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = Boolean(this.cfg[invKey]);
    chk.addEventListener('change', (e) => { this.cfg[invKey] = e.target.checked; this.onNotify(); });
    lbl.append(chk, 'Inv');

    ctrl.append(sel, btn, lbl);
    row.appendChild(ctrl);
    return row;
  }

  render() {
    const group = document.createElement('div');
    group.className = 'setting-group';
    group.innerHTML = '<h3>Radio / TX Setup (USB HID)</h3>';

    const mon = document.createElement('pre');
    mon.id = 'txRawMonitor';
    mon.style.cssText = 'font-family:var(--font-mono);font-size:0.68rem;line-height:1.4;white-space:pre-wrap;color:var(--accent);background:var(--bg);border:1px solid var(--border);border-radius:4px;padding:0.5rem 0.6rem;margin:0 0 0.5rem;';
    mon.textContent = 'Waiting for USB HID — move a stick or flip a switch...';
    group.appendChild(mon);

    TX_CHANNELS.forEach(([key, label]) => {
      const row = document.createElement('div');
      row.className = 'setting-row';
      row.innerHTML = `<label>${label}</label>`;

      const ctrl = document.createElement('div');
      ctrl.className = 'setting-ctrl';

      const sel = document.createElement('select');
      for (let i = 0; i < 16; i++) sel.add(new Option(`A${i}`, String(i)));
      sel.value = String(this.cfg.txMap[key]);
      sel.addEventListener('change', (e) => { this.cfg.txMap[key] = Number(e.target.value); this.onNotify(); });

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Learn';
      btn.addEventListener('click', () => this.startLearn(key, btn));

      const lbl = document.createElement('label');
      lbl.style.cssText = 'flex-direction:row;align-items:center;gap:0.25rem;font-size:0.72rem;color:var(--dim);';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = Boolean(this.cfg.txInv[key]);
      chk.addEventListener('change', (e) => { this.cfg.txInv[key] = e.target.checked; this.onNotify(); });
      lbl.append(chk, 'Inv');

      ctrl.append(sel, btn, lbl);
      row.appendChild(ctrl);
      group.appendChild(row);
    });

    group.appendChild(this.buildSwitchRow('Throttle Hold', 'Autorotation cut switch', 'holdBinding', 'invHold', false));
    group.appendChild(this.buildSwitchRow('RPM Bank Switch', '1850 / 2150 / 2450', 'bankBinding', 'invBank', true));
    return group;
  }
}
