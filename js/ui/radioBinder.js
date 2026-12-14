import { saveConfig } from '../core/config.js';

export class RadioBinder {
  constructor(panel) {
    this.panel = panel;
    this.target = null;
    this.baseAxes = [];
    this.baseBtns = [];
    this.calibrating = false;
  }

  getActivePad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected && (pads[i].axes?.length || 0) >= 2) return pads[i];
    }
    return null;
  }

  toggleCalibration() {
    this.calibrating = !this.calibrating;
    if (this.calibrating) {
      this.target = null;
      const cfg = this.panel.cfg;
      cfg.colMin = -0.15; cfg.colMax = 0.15;
      cfg.yawPeak = 0.15; cfg.pitchPeak = 0.15; cfg.rollPeak = 0.15;
    } else {
      const c = this.panel.cfg;
      const defPeak = c.radioProfile === "vbar" ? 0.72 : 0.85;
      c.colMin = c.colMin < -0.25 ? c.colMin : -defPeak;
      c.colMax = c.colMax > 0.25 ? c.colMax : defPeak;
      c.yawPeak = c.yawPeak > 0.25 ? c.yawPeak : defPeak;
      c.pitchPeak = c.pitchPeak > 0.25 ? c.pitchPeak : defPeak;
      c.rollPeak = c.rollPeak > 0.25 ? c.rollPeak : defPeak;
      c.radioConfigured = true;
      saveConfig(c);
      this.panel.onChange(this.panel.cfg);
    }
    this.panel.render();
  }

  start(target) {
    this.calibrating = false;
    const pad = this.getActivePad();
    if (!pad) return;
    this.target = target;
    this.baseAxes = Array.from(pad.axes || []);
    this.baseBtns = Array.from(pad.buttons || [], (b) => b.pressed || b.value > 0.5);
    this.panel.render();
  }

  cancel() {
    this.target = null;
    this.panel.render();
  }

  finish() {
    this.target = null;
    this.panel.cfg.radioConfigured = true;
    saveConfig(this.panel.cfg);
    this.panel.onChange(this.panel.cfg);
    this.panel.render();
  }

  captureColEndpoint(which) {
    const pad = this.getActivePad();
    if (!pad) return;
    const raw = pad.axes?.[this.panel.cfg.colAxis] ?? 0;
    const dir = this.panel.cfg.colInv ? -raw : raw;
    if (which === 'min') {
      this.panel.cfg.colMin = Number(dir.toFixed(3));
    } else {
      this.panel.cfg.colMax = Number(dir.toFixed(3));
    }
    this.panel.cfg.radioConfigured = true;
    saveConfig(this.panel.cfg);
    this.panel.onChange(this.panel.cfg);
    this.panel.render();
  }

  pollBind(pad) {
    if (!pad || (!this.target && !this.calibrating)) return;
    const axes = pad.axes || [];
    const cfg = this.panel.cfg;
    if (this.calibrating) {
      const rCol = axes[cfg.colAxis] ?? 0;
      const colDir = cfg.colInv ? -rCol : rCol;
      cfg.colMin = Number(Math.min(cfg.colMin ?? -0.15, colDir).toFixed(3));
      cfg.colMax = Number(Math.max(cfg.colMax ?? 0.15, colDir).toFixed(3));
      Array.of("yaw", "pitch", "roll").forEach((k) => {
        const v = Math.abs(axes[cfg[`${k}Axis`]] ?? 0);
        if (v > (cfg[`${k}Peak`] || 0.15)) cfg[`${k}Peak`] = Number(v.toFixed(3));
      });
      return;
    }
    const btns = pad.buttons || [];

    if (this.target === 'hold' || this.target === 'bank') {
      const isHold = this.target === 'hold';
      const otherType = isHold ? cfg.bankType : cfg.holdType;
      const otherIdx = isHold ? cfg.bankIndex : cfg.holdIndex;
      for (let i = 0; i < btns.length; i++) {
        if (otherType === 'button' && otherIdx === i) continue;
        const pressed = btns[i].pressed || btns[i].value > 0.5;
        if (pressed !== this.baseBtns[i]) {
          if (isHold) { cfg.holdType = 'button'; cfg.holdIndex = i; cfg.holdInv = !pressed; }
          else { cfg.bankType = 'button'; cfg.bankIndex = i; }
          return this.finish();
        }
      }
      for (let i = 0; i < axes.length; i++) {
        if (otherType === 'axis' && otherIdx === i) continue;
        const cur = axes[i] ?? 0;
        const base = this.baseAxes[i] ?? 0;
        if (Math.abs(cur - base) > 0.35) {
          if (isHold) { cfg.holdType = 'axis'; cfg.holdIndex = i; cfg.holdInv = cur < base; }
          else { cfg.bankType = 'axis'; cfg.bankIndex = i; cfg.bankInv = cur < base; }
          return this.finish();
        }
      }
      return;
    }

    for (let i = 0; i < axes.length; i++) {
      const cur = axes[i] ?? 0;
      const base = this.baseAxes[i] ?? 0;
      if (Math.abs(cur - base) > 0.40) {
        cfg[`${this.target}Axis`] = i;
        const wantsNegativePhysics = this.target === 'yaw' || this.target === 'pitch';
        cfg[`${this.target}Inv`] = wantsNegativePhysics ? cur > base : cur < base;
        if (this.target === 'col') {
          const peak = Math.max(0.25, Math.abs(cur));
          cfg.colMin = Number((-peak).toFixed(3));
          cfg.colMax = Number(peak.toFixed(3));
        }
        return this.finish();
      }
    }
  }

  pollMonitor() {
    const p = this.panel;
    if (!p.drawer || p.drawer.classList.contains('hidden') || p.activePage !== 'radio') return;
    const pad = this.getActivePad();

    if (p.txStatusEl) {
      if (pad) {
        p.txStatusEl.textContent = 'CONNECTED';
        p.txStatusEl.className = 'status-pill ok';
        if (p.txSubEl) p.txSubEl.textContent = `${pad.id} (${pad.axes?.length || 0} axes, ${pad.buttons?.length || 0} btns)`;
      } else {
        p.txStatusEl.textContent = 'NO TX';
        p.txStatusEl.className = 'status-pill on';
      }
    }

    if (!pad) return;
    this.pollBind(pad);

    const axes = pad.axes || [];
    if (p.monEls) {
      Array.of('col', 'yaw', 'pitch', 'roll').forEach((k) => {
        const raw = axes[p.cfg[`${k}Axis`]] ?? 0;
        let shaped = 0;
        if (k === 'col') {
          const dir = p.cfg.colInv ? -raw : raw;
          const lo = Number(p.cfg.colMin ?? -0.68);
          const hi = Number(p.cfg.colMax ?? 0.68);
          shaped = Math.max(-1, Math.min(1, (dir - (lo + hi) * 0.5) / Math.max(0.15, (hi - lo) * 0.5)));
          if (p.colRawEl) {
            p.colRawEl.textContent = `Raw: ${dir >= 0 ? '+' : ''}${Math.round(dir * 100)}% (Range ${Math.round(lo * 100)}%..+${Math.round(hi * 100)}%)`;
          }
        } else {
          const scale = 1.0 / Math.max(0.35, Number(p.cfg[`${k}Peak`]) || 0.55);
          const uiSign = (k === 'yaw' || k === 'pitch') ? -1 : 1;
          shaped = Math.max(-1, Math.min(1, (p.cfg[`${k}Inv`] ? -raw : raw) * uiSign * scale));
        }
        if (p.cfg.radioProfile === 'vbar') {
          const mag = Math.abs(shaped);
          shaped = Math.sign(shaped) * Math.min(1, mag * 1.22 - Math.pow(mag, 3) * 0.22);
        }
        const el = p.monEls[k];
        if (el) {
          el.bar.style.width = `${Math.abs(shaped) * 50}%`;
          el.bar.style.left = shaped >= 0 ? '50%' : `${50 - Math.abs(shaped) * 50}%`;
          el.val.textContent = `${shaped >= 0 ? '+' : ''}${Math.round(shaped * 100)}%`;
        }
      });
    }

    if (p.holdStateEl && p.cfg.holdType !== 'none' && (p.cfg.holdIndex ?? -1) >= 0) {
      let rawHold = false;
      if (p.cfg.holdType === 'axis') rawHold = (axes[p.cfg.holdIndex] ?? 0) > 0.25;
      else {
        const hBtn = pad.buttons?.[p.cfg.holdIndex];
        rawHold = Boolean(hBtn && (hBtn.pressed || hBtn.value > 0.5));
      }
      const active = p.cfg.holdInv ? !rawHold : rawHold;
      p.holdStateEl.textContent = active ? 'HOLD ON' : 'OFF';
      p.holdStateEl.className = `status-pill ${active ? 'on' : ''}`;
    }

    if (p.bankStateEl) {
      const banks = Array.of(2150, 2450, 2700);
      if (p.cfg.bankType === 'axis' && (p.cfg.bankIndex ?? -1) >= 0) {
        const rawB = axes[p.cfg.bankIndex] ?? 0;
        const val = p.cfg.bankInv ? -rawB : rawB;
        const slot = val < -0.35 ? 0 : val > 0.35 ? 2 : 1;
        p.bankStateEl.textContent = `B${slot + 1} • ${banks[slot]}`;
      } else {
        p.bankStateEl.textContent = `${p.cfg.rpm} RPM`;
      }
    }
  }
}
