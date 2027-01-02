import { getBankRpmsForModel, evaluateBankSlot } from '../ui/bankCapture.js';
import { evaluateHoldSlot } from '../ui/holdCapture.js';
import { evaluateOpt1Slot } from '../ui/opt1Capture.js';

export class Mode2Input {
  constructor(cfg, callbacks) {
    this.cfg = cfg;
    this.cb = callbacks;
    this.keys = new Set();
    this.sticks = { col: 0, yaw: 0, pitch: 0, roll: 0 };
    this.calibratingAll = false;
    this.prevHoldState = '';
    this.lastHoldSlot = -1;
    this.bankIndex = -1;
    this.opt1Slot = -1;
    this.lastPadIndex = -1;
    this.setupKeyboard();
    window.addEventListener('gamepadconnected', () => {
      this._initialPadSynced = true;
      this.syncSwitchesNow();
    });
  }

  getActiveGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    if (this.lastPadIndex >= 0 && pads[this.lastPadIndex]?.connected && (pads[this.lastPadIndex].axes?.length || 0) >= 2) {
      return pads[this.lastPadIndex];
    }
    const connected = [];
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]?.connected && (pads[i].axes?.length || 0) >= 2) connected.push({ pad: pads[i], idx: i });
    }
    if (!connected.length) return null;
    connected.sort((a, b) => (b.pad.axes?.length || 0) - (a.pad.axes?.length || 0));
    this.lastPadIndex = connected[0].idx;
    return connected[0].pad;
  }

  readLegacyHold(pad) {
    const type = this.cfg.holdType, idx = this.cfg.holdIndex, inv = this.cfg.holdInv;
    const has3PosHold = Array.isArray(this.cfg.holdStates) && this.cfg.holdStates.some(Boolean);
    if (has3PosHold || type === 'none' || idx < 0) return false;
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

  syncHoldBaselineOnly() {
    const pad = this.getActiveGamepad();
    if (!pad) return;
    const hSlot = evaluateHoldSlot(pad, this.cfg);
    const holdActive = hSlot >= 0 ? hSlot !== 0 : this.readLegacyHold(pad);
    const bailoutReady = hSlot >= 0 ? hSlot === 1 : holdActive;
    this.prevHoldState = `${holdActive}:${bailoutReady}`;
  }

  syncBankSwitchNow() {
    const pad = this.getActiveGamepad();
    if (!pad) return false;
    const nextOpt1Slot = evaluateOpt1Slot(pad, this.cfg);
    if (nextOpt1Slot !== -1) {
      this.opt1Slot = nextOpt1Slot;
      this.cb.onSetOpt1?.(nextOpt1Slot === 1);
    }

    if (String(this.cfg.heliModel || "").startsWith("dlg_15m")) return false;
    const nextBankSlot = evaluateBankSlot(pad, this.cfg);
    if (nextBankSlot !== -1) {
      this.bankIndex = nextBankSlot;
      this.cb.onSetBank(getBankRpmsForModel(this.cfg.heliModel)[this.bankIndex]);
      return true;
    }
    return false;
  }

  syncSwitchesNow() {
    const pad = this.getActiveGamepad();
    if (!pad) return;
    const hSlot = evaluateHoldSlot(pad, this.cfg);
    let holdActive = false;
    let bailoutReady = false;
    if (hSlot >= 0) {
      holdActive = hSlot !== 0;
      bailoutReady = hSlot === 1;
    } else {
      holdActive = this.readLegacyHold(pad);
      bailoutReady = holdActive;
    }
    this.prevHoldState = `${holdActive}:${bailoutReady}`;
    this.cb.onSetHold(holdActive, bailoutReady);

    const nextBankSlot = evaluateBankSlot(pad, this.cfg);
    if (nextBankSlot !== -1) {
      this.bankIndex = nextBankSlot;
      this.cb.onSetBank(getBankRpmsForModel(this.cfg.heliModel)[this.bankIndex]);
    }
  }

  poll(dt) {
    const pad = this.getActiveGamepad();
    if (pad) {
      const axes = pad.axes || [];
      const rCol = axes[this.cfg.colAxis] ?? 0, rYaw = axes[this.cfg.yawAxis] ?? 0;
      const rPitch = axes[this.cfg.pitchAxis] ?? 0, rRoll = axes[this.cfg.rollAxis] ?? 0;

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
      this.sticks.col = colNorm;
      this.sticks.yaw = this.normalizeAxis(rYaw, this.cfg.yawPeak, dz) * (this.cfg.yawInv ? -1 : 1);
      this.sticks.pitch = this.normalizeAxis(rPitch, this.cfg.pitchPeak, dz) * (this.cfg.pitchInv ? -1 : 1);
      this.sticks.roll = this.normalizeAxis(rRoll, this.cfg.rollPeak, dz) * (this.cfg.rollInv ? -1 : 1);

      const has3PosHold = Array.isArray(this.cfg.holdStates) && this.cfg.holdStates.some(Boolean);
      let hSlot = evaluateHoldSlot(pad, this.cfg);
      if (hSlot >= 0) {
        this.lastHoldSlot = hSlot;
      } else if (has3PosHold && this.lastHoldSlot >= 0) {
        // Latch previous detent across transient break-before-make ELRS Bluetooth switch transitions
        hSlot = this.lastHoldSlot;
      }
      let holdActive = false;
      let bailoutReady = false;
      if (hSlot >= 0) {
        holdActive = hSlot !== 0;
        bailoutReady = hSlot === 1;
      } else {
        holdActive = this.readLegacyHold(pad);
        bailoutReady = holdActive;
      }

      const stateSig = `${holdActive}:${bailoutReady}`;
      if (stateSig !== this.prevHoldState) {
        this.prevHoldState = stateSig;
        this.cb.onSetHold(holdActive, bailoutReady);
      }

      const nextOpt1Slot = evaluateOpt1Slot(pad, this.cfg);
      if (nextOpt1Slot !== -1 && nextOpt1Slot !== this.opt1Slot) {
        this.opt1Slot = nextOpt1Slot;
        this.cb.onSetOpt1?.(nextOpt1Slot === 1);
      }

      if (!String(this.cfg.heliModel || "").startsWith("dlg_15m")) {
        const nextBankSlot = evaluateBankSlot(pad, this.cfg);
        if (nextBankSlot !== -1 && nextBankSlot !== this.bankIndex) {
          this.bankIndex = nextBankSlot;
          this.cb.onSetBank(getBankRpmsForModel(this.cfg.heliModel)[this.bankIndex]);
        }
      }

      this.cb.onTxStatus(`TX: ${pad.id.slice(0, 26)}`);
      return this.sticks;
    }

    this.cb.onTxStatus('TX: Keyboard Mode');
    const rate = 6.5 * dt;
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
      if (e.code === 'KeyR') this.cb.onReset(e.shiftKey);
      if (e.code === 'KeyM') this.cb.onToggleAudio();
      if (e.code === 'KeyF') this.cb.onToggleDrawer();
      if (e.code === 'KeyC') this.cb.onToggleCamera?.();
      if (e.code === 'KeyN') this.cb.onCycleLighting?.();
      if (e.code === 'KeyL') this.cb.onToggleRecord?.();
      if (e.code === 'KeyP') this.cb.onToggleOpt1?.();
      if (e.key === '?' || e.code === 'KeyH') this.cb.onToggleHelp?.();
      if (e.code === 'Digit1') this.cb.onSetBank(getBankRpmsForModel(this.cfg.heliModel)[0]);
      if (e.code === 'Digit2') this.cb.onSetBank(getBankRpmsForModel(this.cfg.heliModel)[1]);
      if (e.code === 'Digit3') this.cb.onSetBank(getBankRpmsForModel(this.cfg.heliModel)[2]);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }
}
