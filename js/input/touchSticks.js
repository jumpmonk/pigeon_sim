import { TiltCyclic } from './tiltCyclic.js';
import { buildTouchOverlayDom } from './touchDom.js';
import { initMobileHomeTag } from '../ui/mobileHomeTag.js';

export class TouchSticks {
  constructor(cb) {
    initMobileHomeTag();
    this.cb = cb;
    this.sticks = { col: 0, yaw: 0, pitch: 0, roll: 0 };
    this.sensitivity = 1.0;
    this.expo = 0.78;
    this.deadzone = 0.03;
    this.radius = 118;
    this.tiltMode = false;
    this.tilt = new TiltCyclic();
    this.left = { id: null, ox: 0, oy: 0 };
    this.right = { id: null, ox: 0, oy: 0 };
    this.lockViewportZoom();
    this.init();
  }

  isActive() { return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0; }

  getSticks() {
    if (this.tiltMode && this.tilt.enabled) {
      this.sticks.roll = this.tilt.roll;
      this.sticks.pitch = this.tilt.pitch;
    }
    return this.sticks;
  }

  async setTiltMode(enabled) {
    if (enabled) {
      if (!(await this.tilt.enable())) { this.showToast('Motion sensor permission denied in Safari'); return false; }
      this.tiltMode = true;
      this.rightZone?.classList.add('hidden');
      this.zeroBtn?.classList.remove('hidden');
      this.showToast('Tilt Cyclic active • Hold phone naturally & tap Zero to center');
    } else {
      this.tiltMode = false;
      this.tilt.disable();
      this.rightZone?.classList.remove('hidden');
      this.zeroBtn?.classList.add('hidden');
      this.sticks.roll = 0;
      this.sticks.pitch = 0;
    }
    return this.tiltMode;
  }

  setSensitivity(v) { this.sensitivity = Math.max(0.5, Math.min(1.4, Number(v) || 1.0)); }
  setExpo(v) { this.expo = Math.max(0, Math.min(0.90, Number(v) ?? 0.78)); this.tilt.setExpo(this.expo); }
  setTiltMaxDeg(deg) { this.tilt.setMaxTiltDeg(deg); }
  setHoldActive(a, label = 'Hold') {
    if (!this.holdBtn) return;
    this.holdBtn.classList.toggle('active', Boolean(a));
    this.holdBtn.textContent = label;
  }
  setCameraMode(mode) {
    if (!this.camBtn) return;
    const isFollow = mode === 'follow';
    this.camBtn.classList.toggle('active', isFollow);
    this.camBtn.textContent = isFollow ? 'Follow' : 'Pilot';
  }
  setHidden(h) { this.root?.classList.toggle('hidden', Boolean(h)); }

  shapeAxis(norm) {
    const mag = Math.abs(norm);
    if (mag <= this.deadzone) return 0;
    const dzNorm = (mag - this.deadzone) / (1 - this.deadzone);
    return Math.sign(norm) * Math.min(1, (dzNorm * (1 - this.expo) + Math.pow(dzNorm, 3) * this.expo) * this.sensitivity);
  }

  showToast(msg) {
    if (!this.toast) return;
    this.toast.textContent = msg;
    this.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.classList.add('hidden'), 5000);
  }

  lockViewportZoom() {
    const block = (e) => { if (!e.target?.closest?.('.mobile-modal, .drawer, .help-modal')) e.preventDefault(); };
    document.addEventListener('gesturestart', block, { passive: false });
    document.addEventListener('gesturechange', block, { passive: false });
    document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) block(e); }, { passive: false });
  }

  resetAll() {
    this.left.id = null;
    this.right.id = null;
    this.sticks.col = 0;
    this.sticks.yaw = 0;
    this.sticks.pitch = 0;
    this.sticks.roll = 0;
    const dotL = document.getElementById('gdL');
    const dotR = document.getElementById('gdR');
    if (dotL) dotL.style.transform = 'translate(-50%, -50%)';
    if (dotR) dotR.style.transform = 'translate(-50%, -50%)';
  }

  init() {
    const ui = buildTouchOverlayDom(this.cb, () => { this.tilt.calibrateCenter(); this.showToast('Cyclic neutral angle calibrated'); });
    Object.assign(this, ui);
    this.fsBtn?.addEventListener('pointerdown', async (e) => {
      e.stopPropagation();
      try { await document.documentElement.requestFullscreen(); this.fsBtn.style.display = 'none'; return; } catch (_) {}
      this.showToast('iOS Fullscreen: Rotate Portrait → Share → Add to Home Screen, or Page Menu → Hide Toolbar');
    });
    this.bindZone(document.getElementById('tzL'), document.getElementById('grL'), this.left, document.getElementById('gdL'), (nx, ny) => { this.sticks.yaw = -nx * 0.65; this.sticks.col = -ny; });
    this.bindZone(this.rightZone, document.getElementById('grR'), this.right, document.getElementById('gdR'), (nx, ny) => { if (!this.tiltMode) { this.sticks.roll = nx; this.sticks.pitch = -ny; } });

    window.addEventListener('blur', () => this.resetAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.resetAll(); });
  }

  bindZone(el, ringEl, st, dot, onMove) {
    if (!el) return;
    const move = (cx, cy) => {
      const w = ringEl?.getBoundingClientRect().width;
      const rad = w > 20 ? w * 0.5 : (window.matchMedia('(orientation: portrait)').matches ? 82.5 : this.radius);
      const dx = cx - st.ox, dy = cy - st.oy, d = Math.hypot(dx, dy), s = d > rad ? rad / d : 1;
      const x = dx * s, y = dy * s;
      if (dot) dot.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
      onMove(this.shapeAxis(x / rad), this.shapeAxis(y / rad));
    };
    const release = (e) => {
      if (e && st.id !== null && e.pointerId !== undefined && e.pointerId !== st.id) return;
      st.id = null;
      if (dot) dot.style.transform = 'translate(-50%, -50%)';
      onMove(0, 0);
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (st.id !== null) release();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      st.id = e.pointerId;
      const rect = ringEl?.getBoundingClientRect();
      const rcx = rect ? rect.left + rect.width * 0.5 : e.clientX, rcy = rect ? rect.top + rect.height * 0.5 : e.clientY;
      const near = rect && Math.hypot(e.clientX - rcx, e.clientY - rcy) <= rect.width * 0.55;
      st.ox = near ? rcx : e.clientX; st.oy = near ? rcy : e.clientY;
      move(e.clientX, e.clientY);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === st.id) {
        if (e.buttons === 0 && e.pressure === 0) { release(e); return; }
        e.preventDefault();
        move(e.clientX, e.clientY);
      }
    });
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
  }
}
