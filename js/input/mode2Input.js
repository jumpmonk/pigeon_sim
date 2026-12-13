export class Mode2Input {
  constructor(cfg, callbacks) {
    this.cfg = cfg;
    this.cb = callbacks;
    this.keys = new Set();
    this.sticks = { col: 0, yaw: 0, pitch: 0, roll: 0 };
    this.lastPadHold = null;
    this.lastPadBankBtn = false;
    this.lastBankSlot = -1;
    this.bankCycle = 2;
    this.lastPadLabel = '';
    this.bindKeyboard();
  }

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === ' ') this.cb.onToggleHold();
        else if (k === 'r') this.cb.onReset();
        else if (k === 'm') this.cb.onToggleAudio();
        else if (k === 'f') this.cb.onToggleDrawer();
        else if (k === 'c') this.cb.onToggleCamera?.();
        else if (k === '?' || k === '/' || k === 'h') this.cb.onToggleHelp?.();
        else if (k === '1') { this.bankCycle = 0; this.cb.onSetBank(1850); }
        else if (k === '2') { this.bankCycle = 1; this.cb.onSetBank(2150); }
        else if (k === '3') { this.bankCycle = 2; this.cb.onSetBank(2300); }
      }
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  getActiveGamepad() {
    if (!navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected && (pads[i].axes?.length || 0) >= 2) return pads[i];
    }
    return null;
  }

  applyRadioProfileCurve(v) {
    if (this.cfg.radioProfile !== 'vbar') return v;
    // Counteract Mikado VBar Control's built-in ~22% FBL center softening so sim expo doesn't double-stack
    const mag = Math.abs(v);
    const antiExpo = 0.22;
    const linearized = mag * (1 + antiExpo) - Math.pow(mag, 3) * antiExpo;
    return Math.sign(v) * Math.min(1, Math.max(0, linearized));
  }

  applyDeadzone(v) {
    const dz = Number(this.cfg.deadzone) || 0.04;
    if (Math.abs(v) < dz) return 0;
    return ((Math.abs(v) - dz) / (1 - dz)) * Math.sign(v);
  }

  shapeCollective(raw) {
    const dir = this.cfg.colInv ? -raw : raw;
    const lo = Number(this.cfg.colMin ?? -0.68);
    const hi = Number(this.cfg.colMax ?? 0.68);
    const mid = (lo + hi) * 0.5;
    const halfSpan = Math.max(0.15, (hi - lo) * 0.5);
    const norm = Math.max(-1, Math.min(1, (dir - mid) / halfSpan));
    return this.applyRadioProfileCurve(this.applyDeadzone(norm));
  }

  shapeAxis(raw, inv, peakKey) {
    const absRaw = Math.abs(raw);
    const curPeak = Number(this.cfg[peakKey]) || 0.55;
    if (absRaw > curPeak && absRaw <= 1.05) {
      this.cfg[peakKey] = Number(absRaw.toFixed(3));
    }
    const scale = 1.0 / Math.max(0.35, Number(this.cfg[peakKey]) || 0.55);
    const v = Math.max(-1, Math.min(1, (inv ? -raw : raw) * scale));
    return this.applyRadioProfileCurve(this.applyDeadzone(v));
  }

  poll(dt) {
    const pad = this.getActiveGamepad();
    if (pad) {
      const label = `TX: ${pad.id.slice(0, 24)}`;
      if (label !== this.lastPadLabel) {
        this.lastPadLabel = label;
        this.cb.onTxStatus(label);
      }
      const ax = pad.axes || [];
      this.sticks.col = this.shapeCollective(ax[this.cfg.colAxis] ?? 0);
      this.sticks.yaw = this.shapeAxis(ax[this.cfg.yawAxis] ?? 0, this.cfg.yawInv, 'yawPeak');
      this.sticks.pitch = this.shapeAxis(ax[this.cfg.pitchAxis] ?? 0, this.cfg.pitchInv, 'pitchPeak');
      this.sticks.roll = this.shapeAxis(ax[this.cfg.rollAxis] ?? 0, this.cfg.rollInv, 'rollPeak');

      const banks = Array.of(1850, 2150, 2300);
      if (this.cfg.bankType === 'axis' && this.cfg.bankIndex >= 0) {
        const rawB = ax[this.cfg.bankIndex] ?? 0;
        const val = this.cfg.bankInv ? -rawB : rawB;
        const slot = val < -0.35 ? 0 : val > 0.35 ? 2 : 1;
        if (slot !== this.lastBankSlot) {
          this.lastBankSlot = slot;
          this.cb.onSetBank(banks[slot]);
        }
      } else if (this.cfg.bankType === 'button' && this.cfg.bankIndex >= 0) {
        const bBtn = pad.buttons?.[this.cfg.bankIndex];
        const pressed = Boolean(bBtn && (bBtn.pressed || bBtn.value > 0.5));
        if (pressed && !this.lastPadBankBtn) {
          this.bankCycle = (this.bankCycle + 1) % banks.length;
          this.cb.onSetBank(banks[this.bankCycle]);
        }
        this.lastPadBankBtn = pressed;
      }

      if (this.cfg.holdType !== 'none' && this.cfg.holdIndex >= 0) {
        let rawHold = false;
        if (this.cfg.holdType === 'axis') {
          rawHold = (ax[this.cfg.holdIndex] ?? 0) > 0.25;
        } else {
          const hBtn = pad.buttons?.[this.cfg.holdIndex];
          rawHold = Boolean(hBtn && (hBtn.pressed || hBtn.value > 0.5));
        }
        const holdActive = this.cfg.holdInv ? !rawHold : rawHold;
        if (holdActive !== this.lastPadHold) {
          this.lastPadHold = holdActive;
          this.cb.onSetHold(holdActive);
        }
      }

      return this.sticks;
    }

    if (this.lastPadLabel !== 'TX: Keyboard Mode') {
      this.lastPadLabel = 'TX: Keyboard Mode';
      this.cb.onTxStatus('TX: Keyboard Mode');
    }

    const step = (cur, target, rate) => cur + (target - cur) * Math.min(1, dt * rate);
    const tCol = (this.keys.has('w') ? 1 : 0) - (this.keys.has('s') ? 1 : 0);
    const tYaw = (this.keys.has('a') ? 1 : 0) - (this.keys.has('d') ? 1 : 0);
    const tPitch = (this.keys.has('arrowup') ? 1 : 0) - (this.keys.has('arrowdown') ? 1 : 0);
    const tRoll = (this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('arrowleft') ? 1 : 0);

    this.sticks.col = step(this.sticks.col, tCol, 8.5);
    this.sticks.yaw = step(this.sticks.yaw, tYaw, 14);
    this.sticks.pitch = step(this.sticks.pitch, tPitch, 14);
    this.sticks.roll = step(this.sticks.roll, tRoll, 14);
    return this.sticks;
  }
}
