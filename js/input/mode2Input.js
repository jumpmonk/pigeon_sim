const BANK_RPMS = Array.of(1850, 2150, 2450);

export class Mode2Input {
  constructor(cfg, callbacks) {
    this.cfg = cfg;
    this.cb = callbacks;
    this.keys = new Set();
    this.sticks = { col: 0, yaw: 0, pitch: 0, roll: 0 };
    this.lastBankIdx = -1;
    this.gpConnected = false;

    window.addEventListener('gamepadconnected', (e) => {
      this.gpConnected = true;
      this.cb.onTxStatus?.(`TX: ${e.gamepad.id.slice(0, 22)}`);
    });

    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) {
        e.target.blur();
      }
      this.keys.add(e.code);
      if (e.code === 'Space') { e.preventDefault(); this.cb.onToggleHold?.(); }
      if (e.code === 'KeyR') this.cb.onReset?.();
      if (e.code === 'KeyM') this.cb.onToggleAudio?.();
      if (e.code === 'KeyF') this.cb.onToggleDrawer?.();
      if (e.code === 'Digit1') this.cb.onSetBank?.(BANK_RPMS[0]);
      if (e.code === 'Digit2') this.cb.onSetBank?.(BANK_RPMS[1]);
      if (e.code === 'Digit3') this.cb.onSetBank?.(BANK_RPMS[2]);
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  getActiveGamepad() {
    if (!navigator.getGamepads) return null;
    const gps = Array.from(navigator.getGamepads()).filter((g) => g && g.connected && g.axes.length >= 4);
    if (gps.length === 0) return null;
    return gps.sort((a, b) => b.axes.length - a.axes.length)[0];
  }

  readAxis(axes, key) {
    const raw = axes[this.cfg.txMap[key]] ?? 0;
    const signed = this.cfg.txInv[key] ? -raw : raw;
    const dz = 0.06;
    if (Math.abs(signed) <= dz) return 0;
    const norm = (Math.abs(signed) - dz) / (1 - dz);
    return Math.sign(signed) * Math.min(1.0, norm);
  }

  poll(dt) {
    const gp = this.getActiveGamepad();
    if (gp) {
      if (!this.gpConnected) {
        this.gpConnected = true;
        this.cb.onTxStatus?.(`TX: ${gp.id.slice(0, 22)}`);
      }
      this.sticks.col = this.readAxis(gp.axes, 'col');
      this.sticks.yaw = this.readAxis(gp.axes, 'yaw');
      this.sticks.pitch = this.readAxis(gp.axes, 'pitch');
      this.sticks.roll = this.readAxis(gp.axes, 'roll');

      if (this.cfg.holdBinding !== 'none') {
        const type = this.cfg.holdBinding.charAt(0);
        const idx = Number(this.cfg.holdBinding.slice(1));
        if (type === 'A') {
          const val = gp.axes[idx] ?? 0;
          this.cb.onSetHold?.(this.cfg.invHold ? val < -0.3 : val > 0.3);
        } else if (type === 'B') {
          const pressed = Boolean(gp.buttons[idx]?.pressed);
          this.cb.onSetHold?.(this.cfg.invHold ? !pressed : pressed);
        }
      }

      if (this.cfg.bankBinding && this.cfg.bankBinding !== 'none') {
        let bankIdx = -1;
        if (this.cfg.bankBinding.startsWith('A')) {
          const idx = Number(this.cfg.bankBinding.slice(1));
          const raw = gp.axes[idx] ?? 0;
          const val = this.cfg.invBank ? -raw : raw;
          bankIdx = val < -0.33 ? 0 : val > 0.33 ? 2 : 1;
        } else if (this.cfg.bankBinding.startsWith('B')) {
          const idx = Number(this.cfg.bankBinding.slice(1));
          const p1 = Boolean(gp.buttons[idx]?.pressed);
          const p2 = Boolean(gp.buttons[idx + 1]?.pressed);
          bankIdx = this.cfg.invBank ? (p2 ? 0 : p1 ? 2 : 1) : (p1 ? 0 : p2 ? 2 : 1);
        }
        if (bankIdx !== -1 && bankIdx !== this.lastBankIdx) {
          this.lastBankIdx = bankIdx;
          this.cb.onSetBank?.(BANK_RPMS[bankIdx]);
        }
      }
      return this.sticks;
    }

    const rate = Math.min(1, dt * 16);
    const targetCol = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const targetYaw = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const targetPitch = (this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0);
    const targetRoll = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);

    this.sticks.col += (targetCol - this.sticks.col) * rate;
    this.sticks.yaw += (targetYaw - this.sticks.yaw) * rate;
    this.sticks.pitch += (targetPitch - this.sticks.pitch) * rate;
    this.sticks.roll += (targetRoll - this.sticks.roll) * rate;
    return this.sticks;
  }
}
