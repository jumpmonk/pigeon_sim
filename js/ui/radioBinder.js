import { saveConfig } from '../core/config.js';
import { BANK_RPMS, evaluateBankSlot, captureBankSlot } from './bankCapture.js';
import { evaluateHoldSlot, captureHoldSlot } from './holdCapture.js';
import { evaluateOpt1Slot, captureOpt1Slot } from './opt1Capture.js';

export class RadioBinder {
  constructor(panel) {
    this.panel = panel;
    this.target = null;
    this.baseAxes = [];
    this.calibrating = false;
  }

  getActivePad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const connected = [];
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]?.connected && (pads[i].axes?.length || 0) >= 2) connected.push(pads[i]);
    }
    return connected.sort((a, b) => (b.axes?.length || 0) - (a.axes?.length || 0))[0] || null;
  }

  captureBankState(slotIndex) {
    captureBankSlot(this.getActivePad(), this.panel.cfg, slotIndex);
    saveConfig(this.panel.cfg);
    this.panel.onChange(this.panel.cfg);
    this.panel.render();
  }

  captureOpt1State(slotIndex) {
    captureOpt1Slot(this.getActivePad(), this.panel.cfg, slotIndex);
    saveConfig(this.panel.cfg);
    this.panel.onChange(this.panel.cfg);
    this.panel.render();
  }

  captureHoldState(slotIndex) {
    captureHoldSlot(this.getActivePad(), this.panel.cfg, slotIndex);
    saveConfig(this.panel.cfg);
    this.panel.onChange(this.panel.cfg);
    this.panel.render();
  }

  toggleCalibration() {
    this.calibrating = !this.calibrating;
    const c = this.panel.cfg;
    if (this.calibrating) {
      this.target = null;
      c.colMin = -0.15; c.colMax = 0.15; c.yawPeak = 0.15; c.pitchPeak = 0.15; c.rollPeak = 0.15;
    } else {
      c.colMin = c.colMin < -0.25 ? c.colMin : -0.85;
      c.colMax = c.colMax > 0.25 ? c.colMax : 0.85;
      c.yawPeak = c.yawPeak > 0.25 ? c.yawPeak : 0.85;
      c.pitchPeak = c.pitchPeak > 0.25 ? c.pitchPeak : 0.85;
      c.rollPeak = c.rollPeak > 0.25 ? c.rollPeak : 0.85;
      c.radioConfigured = true;
      saveConfig(c);
      this.panel.onChange(c);
    }
    this.panel.render();
  }

  start(target) {
    this.calibrating = false;
    const pad = this.getActivePad();
    if (!pad) return;
    this.target = target;
    this.baseAxes = Array.from(pad.axes || []);
    this.panel.render();
  }

  cancel() { this.target = null; this.panel.render(); }

  finish() {
    this.target = null;
    this.panel.cfg.radioConfigured = true;
    saveConfig(this.panel.cfg);
    this.panel.onChange(this.panel.cfg);
    this.panel.render();
  }

  pollBind(pad) {
    if (!pad || (!this.target && !this.calibrating)) return;
    const axes = pad.axes || [], cfg = this.panel.cfg;
    if (this.calibrating) {
      const colDir = cfg.colInv ? -(axes[cfg.colAxis] ?? 0) : (axes[cfg.colAxis] ?? 0);
      cfg.colMin = Number(Math.min(cfg.colMin ?? -0.15, colDir).toFixed(3));
      cfg.colMax = Number(Math.max(cfg.colMax ?? 0.15, colDir).toFixed(3));
      ['yaw', 'pitch', 'roll'].forEach((k) => {
        const v = Math.abs(axes[cfg[`${k}Axis`]] ?? 0);
        if (v > (cfg[`${k}Peak`] || 0.15)) cfg[`${k}Peak`] = Number(v.toFixed(3));
      });
      return;
    }

    for (let i = 0; i < axes.length; i++) {
      const cur = axes[i] ?? 0, base = this.baseAxes[i] ?? 0;
      if (Math.abs(cur - base) > 0.40) {
        cfg[`${this.target}Axis`] = i;
        cfg[`${this.target}Inv`] = (this.target === 'yaw' || this.target === 'pitch') ? cur > base : cur < base;
        if (this.target === 'col') {
          const peak = Math.max(0.25, Math.abs(cur));
          cfg.colMin = Number((-peak).toFixed(3)); cfg.colMax = Number(peak.toFixed(3));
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
      p.txStatusEl.textContent = pad ? 'CONNECTED' : 'NO TX';
      p.txStatusEl.className = `status-pill ${pad ? 'ok' : 'on'}`;
      if (pad && p.txSubEl) {
        const activeBtns = [];
        (pad.buttons || []).forEach((b, i) => { if (b?.pressed || (b?.value ?? 0) > 0.5) activeBtns.push(`B${i}`); });
        const activeAxes = Array.from(pad.axes || []).map((v, i) => `A${i}:${v >= 0 ? '+' : ''}${v.toFixed(2)}`).join(' ');
        p.txSubEl.textContent = `${pad.id} • Btns: ${activeBtns.length ? activeBtns.join(',') : 'None'} • ${activeAxes}`;
      }
    }
    if (!pad) return;
    this.pollBind(pad);

    const axes = pad.axes || [];
    if (p.monEls) {
      ['col', 'yaw', 'pitch', 'roll'].forEach((k) => {
        const raw = axes[p.cfg[`${k}Axis`]] ?? 0;
        let shaped = 0;
        if (k === 'col') {
          const dir = p.cfg.colInv ? -raw : raw, lo = Number(p.cfg.colMin ?? -0.68), hi = Number(p.cfg.colMax ?? 0.68);
          shaped = Math.max(-1, Math.min(1, (dir - (lo + hi) * 0.5) / Math.max(0.15, (hi - lo) * 0.5)));
          if (p.colRawEl) p.colRawEl.textContent = `Raw: ${dir >= 0 ? '+' : ''}${Math.round(dir * 100)}% (${Math.round(lo * 100)}%..+${Math.round(hi * 100)}%)`;
        } else {
          const scale = 1.0 / Math.max(0.35, Number(p.cfg[`${k}Peak`]) || 0.55);
          shaped = Math.max(-1, Math.min(1, (p.cfg[`${k}Inv`] ? -raw : raw) * ((k === 'yaw' || k === 'pitch') ? -1 : 1) * scale));
        }
        const el = p.monEls[k];
        if (el) {
          el.bar.style.width = `${Math.abs(shaped) * 50}%`;
          el.bar.style.left = shaped >= 0 ? '50%' : `${50 - Math.abs(shaped) * 50}%`;
          el.val.textContent = `${shaped >= 0 ? '+' : ''}${Math.round(shaped * 100)}%`;
        }
      });
    }

    if (p.holdStateEl) {
      const hSlot = evaluateHoldSlot(pad, p.cfg);
      if (hSlot >= 0) {
        const labels = ['FLY', 'AUTO', 'OFF'];
        p.holdStateEl.textContent = labels[hSlot];
        p.holdStateEl.className = `status-pill ${hSlot === 0 ? 'ok' : 'on'}`;
      } else if (p.cfg.holdType !== 'none' && (p.cfg.holdIndex ?? -1) >= 0) {
        const rawHold = p.cfg.holdType === 'axis' ? (axes[p.cfg.holdIndex] ?? 0) > 0.25 : Boolean(pad.buttons?.[p.cfg.holdIndex]?.pressed || (pad.buttons?.[p.cfg.holdIndex]?.value ?? 0) > 0.5);
        const active = p.cfg.holdInv ? !rawHold : rawHold;
        p.holdStateEl.textContent = active ? 'HOLD ON' : 'FLY';
        p.holdStateEl.className = `status-pill ${active ? 'on' : 'ok'}`;
      }
    }

    if (p.opt1StateEl) {
      const oSlot = evaluateOpt1Slot(pad, p.cfg);
      const isOn = oSlot >= 0 ? oSlot === 1 : p.cfg.opt1State === 'on';
      p.opt1StateEl.textContent = isOn ? 'ON' : 'OFF';
      p.opt1StateEl.className = `status-pill ${isOn ? 'ok' : ''}`.trim();
    }

    if (p.bankStateEl) {
      const slot = evaluateBankSlot(pad, p.cfg);
      p.bankStateEl.textContent = slot >= 0 ? `B${slot + 1} • ${BANK_RPMS[slot]}` : `${p.cfg.rpm} RPM`;
      p.bankStateEl.className = `status-pill ${slot >= 0 ? 'ok' : ''}`;
    }
  }
}
