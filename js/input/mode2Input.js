import { saveConfig } from '../core/config.js';

const BANK_RPMS = Array.of(1750, 2150, 2450);

function applyExpo(v, expo) {
  const e = Math.max(-0.95, Math.min(0.95, Number(expo) || 0));
  return v * (1 - e) + v * v * v * e;
}

function getGamepadState(pad) {
  return {
    axes: Array.from(pad?.axes || []),
    buttons: Array.from(pad?.buttons || [], (b) =>
      typeof b === 'number' ? b : (b?.value ?? (b?.pressed ? 1 : 0))
    )
  };
}

export class Mode2Input {
  constructor(cfg, callbacks) {
    this.cfg = cfg;
    this.cb = callbacks;
    this.keys = new Set();
    this.sticks = { col: 0, yaw: 0, pitch: 0, roll: 0 };
    this.bindingTarget = null;
    this.bindBaseline = null;
    this.calibratingAll = false;
    this.prevHoldPressed = false;
    this.prevBankPressed = false;
    this.bankIndex = 1;
    this.lastPadIndex = -1;
    this.setupKeyboard();
  }

  getActiveGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : Array.of();
    if (this.lastPadIndex >= 0 && pads[this.lastPadIndex]?.connected) return pads[this.lastPadIndex];
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]?.connected) { this.lastPadIndex = i; return pads[i]; }
    }
    return null;
  }

  startBinding(target) {
    const pad = this.getActiveGamepad();
    this.bindingTarget = target;
    this.bindBaseline = pad ? getGamepadState(pad) : null;
  }

  startFullCalibration() {
    this.calibratingAll = true;
    this.cfg.colMin = -0.05; this.cfg.colMax = 0.05;
    this.cfg.yawPeak = 0.1; this.cfg.pitchPeak = 0.1; this.cfg.rollPeak = 0.1;
  }

  stopFullCalibration() {
    this.calibratingAll = false;
    saveConfig(this.cfg);
  }

  captureColEndpoint(isMax) {
    const pad = this.getActiveGamepad();
    if (!pad) return false;
    const raw = getGamepadState(pad).axes[this.cfg.colAxis] ?? 0;
    if (isMax) this.cfg.colMax = raw; else this.cfg.colMin = raw;
    saveConfig(this.cfg);
    return true;
  }

  processBinding(pad) {
    if (!this.bindingTarget || !this.bindBaseline) return;
    const cur = getGamepadState(pad);
    const t = this.bindingTarget;

    if (t === 'hold' || t === 'bank') {
      for (let b = 0; b < cur.buttons.length; b++) {
        if ((cur.buttons[b] ?? 0) > 0.65 && (this.bindBaseline.buttons[b] ?? 0) < 0.35) {
          this.cfg[`${t}Type`] = 'button'; this.cfg[`${t}Index`] = b; this.cfg[`${t}Inv`] = false;
          this.bindingTarget = null; saveConfig(this.cfg); return;
        }
      }
    }

    let bestAxis = -1, bestDelta = 0.38, bestSignedDelta = 0;
    for (let a = 0; a < cur.axes.length; a++) {
      const signed = (cur.axes[a] ?? 0) - (this.bindBaseline.axes[a] ?? 0);
      const d = Math.abs(signed);
      if (d > bestDelta) { bestDelta = d; bestAxis = a; bestSignedDelta = signed; }
    }
    if (bestAxis >= 0) {
      if (t === 'hold' || t === 'bank') {
        this.cfg[`${t}Type`] = 'axis'; this.cfg[`${t}Index`] = bestAxis; const wantsNeg = t === 'yaw' || t === 'pitch'; this.cfg[`${t}Inv`] = wantsNeg ? bestSignedDelta > 0 : bestSignedDelta < 0;
      } else {
        this.cfg[`${t}Axis`] = bestAxis;
        const wantsNeg = t === 'yaw' || t === 'pitch'; this.cfg[`${t}Inv`] = wantsNeg ? bestSignedDelta > 0 : bestSignedDelta < 0;
      }
      this.bindingTarget = null;
      saveConfig(this.cfg);
    }
  }

  readSwitch(pad, prefix) {
    const type = this.cfg[`${prefix}Type`], idx = this.cfg[`${prefix}Index`], inv = this.cfg[`${prefix}Inv`];
    if (type === 'none' || idx < 0) return false;
    const raw = type === 'axis' ? (pad.axes[idx] ?? 0) > 0.25 : Boolean(pad.buttons[idx]?.pressed || (pad.buttons[idx]?.value ?? 0) > 0.5);
    return inv ? !raw : raw;
  }

  normalizeAxis(raw, peak, deadzone) {
    const v = raw / Math.max(0.15, peak);
    const clamped = Math.max(-1, Math.min(1, v));
    const mag = Math.abs(clamped);
    if (mag <= deadzone) return 0;
    return Math.sign(clamped) * ((mag - deadzone) / (1 - deadzone));
  }

  poll(dt) {
    const pad = this.getActiveGamepad();
    if (pad) {
      const st = getGamepadState(pad);
      this.processBinding(pad);
      const rCol = st.axes[this.cfg.colAxis] ?? 0, rYaw = st.axes[this.cfg.yawAxis] ?? 0;
      const rPitch = st.axes[this.cfg.pitchAxis] ?? 0, rRoll = st.axes[this.cfg.rollAxis] ?? 0;

      if (this.calibratingAll) {
        this.cfg.colMin = Math.min(this.cfg.colMin, rCol); this.cfg.colMax = Math.max(this.cfg.colMax, rCol);
        this.cfg.yawPeak = Math.max(this.cfg.yawPeak, Math.abs(rYaw));
        this.cfg.pitchPeak = Math.max(this.cfg.pitchPeak, Math.abs(rPitch));
        this.cfg.rollPeak = Math.max(this.cfg.rollPeak, Math.abs(rRoll));
      }

      const span = Math.max(0.2, this.cfg.colMax - this.cfg.colMin);
      let colNorm = ((rCol - this.cfg.colMin) / span) * 2 - 1;
      if (this.cfg.colInv) colNorm = -colNorm;
      colNorm = Math.max(-1, Math.min(1, colNorm));
      if (Math.abs(colNorm) <= this.cfg.deadzone * 0.6) colNorm = 0;

      const dz = this.cfg.deadzone;
      const yawDz = Math.abs(colNorm) > 0.78 ? Math.min(0.14, dz * 1.8) : dz;
      let yawNorm = this.normalizeAxis(rYaw, this.cfg.yawPeak, yawDz) * (this.cfg.yawInv ? -1 : 1);
      let pitchNorm = this.normalizeAxis(rPitch, this.cfg.pitchPeak, dz) * (this.cfg.pitchInv ? -1 : 1);
      let rollNorm = this.normalizeAxis(rRoll, this.cfg.rollPeak, dz) * (this.cfg.rollInv ? -1 : 1);

      this.sticks.col = applyExpo(colNorm, this.cfg.collectiveExpo / 100);
      this.sticks.yaw = applyExpo(yawNorm, this.cfg.yawExpo / 100);
      this.sticks.pitch = applyExpo(pitchNorm, this.cfg.cyclicExpo / 100);
      this.sticks.roll = applyExpo(rollNorm, this.cfg.cyclicExpo / 100);

      const holdNow = this.readSwitch(pad, 'hold');
      if (holdNow !== this.prevHoldPressed) { this.prevHoldPressed = holdNow; this.cb.onSetHold(holdNow); }

      const bankNow = this.readSwitch(pad, 'bank');
      if (bankNow && !this.prevBankPressed) {
        this.bankIndex = (this.bankIndex + 1) % BANK_RPMS.length;
        this.cb.onSetBank(BANK_RPMS[this.bankIndex]);
      }
      this.prevBankPressed = bankNow;

      this.cb.onTxStatus(`TX: ${pad.id.slice(0, 26)}`);
      return this.sticks;
    }

    this.cb.onTxStatus('TX: Keyboard Mode');
    const rate = 5.5 * dt;
    const tCol = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const tYaw = (this.keys.has('KeyA') ? 1 : 0) - (this.keys.has('KeyD') ? 1 : 0);
    const tPitch = (this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('ArrowDown') ? 1 : 0);
    const tRoll = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);

    this.sticks.col += (tCol - this.sticks.col) * Math.min(1, rate);
    this.sticks.yaw += (tYaw - this.sticks.yaw) * Math.min(1, rate);
    this.sticks.pitch += (tPitch - this.sticks.pitch) * Math.min(1, rate);
    this.sticks.roll += (tRoll - this.sticks.roll) * Math.min(1, rate);
    return this.sticks;
  }

  setupKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'Space') this.cb.onToggleHold();
      if (e.code === 'KeyR') this.cb.onReset();
      if (e.code === 'KeyM') this.cb.onToggleAudio();
      if (e.code === 'KeyF') this.cb.onToggleDrawer();
      if (e.code === 'KeyC') this.cb.onToggleCamera?.();
      if (e.key === '?' || e.code === 'KeyH') this.cb.onToggleHelp?.();
      if (e.code === 'Digit1') this.cb.onSetBank(1750);
      if (e.code === 'Digit2') this.cb.onSetBank(2150);
      if (e.code === 'Digit3') this.cb.onSetBank(2450);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }
}
