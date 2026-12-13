import { TiltCyclic } from './tiltCyclic.js';

export class TouchSticks {
  constructor(cb) {
    this.cb = cb;
    this.sticks = { col: 0, yaw: 0, pitch: 0, roll: 0 };
    this.sensitivity = 1.0;
    this.expo = 0.65;
    this.deadzone = 0.03;
    this.radius = 118;
    this.tiltMode = false;
    this.tilt = new TiltCyclic();
    this.left = { id: null, ox: 0, oy: 0 };
    this.right = { id: null, ox: 0, oy: 0 };
    this.init();
  }

  isActive() {
    return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  }

  getSticks() {
    if (this.tiltMode && this.tilt.enabled) {
      this.sticks.roll = this.tilt.roll;
      this.sticks.pitch = this.tilt.pitch;
    }
    return this.sticks;
  }

  async setTiltMode(enabled) {
    if (enabled) {
      const ok = await this.tilt.enable();
      if (!ok) {
        this.showToast('Motion sensor permission denied in Safari');
        return false;
      }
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
  setExpo(v) {
    this.expo = Math.max(0, Math.min(0.85, Number(v) ?? 0.65));
    this.tilt.setExpo(this.expo);
  }
  setTiltMaxDeg(deg) { this.tilt.setMaxTiltDeg(deg); }
  setHoldActive(a) { this.holdBtn?.classList.toggle('active', Boolean(a)); }
  setHidden(h) { this.root?.classList.toggle('hidden', Boolean(h)); }

  shapeAxis(norm) {
    const mag = Math.abs(norm);
    if (mag <= this.deadzone) return 0;
    const dzNorm = (mag - this.deadzone) / (1 - this.deadzone);
    const curved = dzNorm * (1 - this.expo) + Math.pow(dzNorm, 3) * this.expo;
    return Math.sign(norm) * Math.min(1, curved * this.sensitivity);
  }

  showToast(msg) {
    if (!this.toast) return;
    this.toast.textContent = msg;
    this.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.classList.add('hidden'), 5000);
  }

  init() {
    const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
    const root = document.createElement('div');
    root.className = 'touch-overlay';
    root.innerHTML = `
      <div class="touch-top-actions">
        <button type="button" id="mHoldBtn" class="touch-pill">Hold</button>
        <button type="button" id="mResetBtn" class="touch-pill">Reset</button>
        <button type="button" id="mCamBtn" class="touch-pill">Cam</button>
        <button type="button" id="mZeroBtn" class="touch-pill hidden">Zero</button>
        <button type="button" id="mMenuBtn" class="touch-pill">Setup</button>
        ${isStandalone ? '' : '<button type="button" id="mFsBtn" class="touch-pill">Full</button>'}
      </div>
      <div id="touchToast" class="touch-toast hidden"></div>
      <div id="tzL" class="touch-zone left"><div id="grL" class="gimbal-ring"><div class="gimbal-cross-v"></div><div class="gimbal-cross-h"></div><div class="gimbal-center-ring"></div><div id="gdL" class="gimbal-dot"></div></div></div>
      <div id="tzR" class="touch-zone right"><div id="grR" class="gimbal-ring"><div class="gimbal-cross-v"></div><div class="gimbal-cross-h"></div><div class="gimbal-center-ring"></div><div id="gdR" class="gimbal-dot"></div></div></div>`;
    document.querySelector('.viewport-wrap')?.appendChild(root);
    this.root = root;
    this.toast = document.getElementById('touchToast');
    this.holdBtn = document.getElementById('mHoldBtn');
    this.zeroBtn = document.getElementById('mZeroBtn');
    this.rightZone = document.getElementById('tzR');

    this.holdBtn?.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.cb.onToggleHold?.(); });
    document.getElementById('mResetBtn')?.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.cb.onReset?.(); });
    document.getElementById('mCamBtn')?.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.cb.onToggleCamera?.(); });
    this.zeroBtn?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.tilt.calibrateCenter();
      this.showToast('Cyclic neutral angle calibrated');
    });
    document.getElementById('mMenuBtn')?.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.cb.onOpenMenu?.(); });

    const fsBtn = document.getElementById('mFsBtn');
    fsBtn?.addEventListener('pointerdown', async (e) => {
      e.stopPropagation();
      const el = document.documentElement;
      if (el.requestFullscreen) {
        try { await el.requestFullscreen(); fsBtn.style.display = 'none'; return; } catch (_) {}
      }
      this.showToast('iOS Fullscreen: Rotate Portrait → Share → Add to Home Screen, or Page Menu → Hide Toolbar');
    });

    this.bindZone(document.getElementById('tzL'), document.getElementById('grL'), this.left, document.getElementById('gdL'), (nx, ny) => {
      this.sticks.yaw = -nx;
      this.sticks.col = -ny;
    });
    this.bindZone(this.rightZone, document.getElementById('grR'), this.right, document.getElementById('gdR'), (nx, ny) => {
      if (this.tiltMode) return;
      this.sticks.roll = nx;
      this.sticks.pitch = -ny;
    });
  }

  bindZone(el, ringEl, st, dot, onMove) {
    if (!el) return;
    const move = (cx, cy) => {
      const dx = cx - st.ox, dy = cy - st.oy, d = Math.hypot(dx, dy);
      const s = d > this.radius ? this.radius / d : 1;
      const x = dx * s, y = dy * s;
      if (dot) dot.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
      onMove(this.shapeAxis(x / this.radius), this.shapeAxis(y / this.radius));
    };
    el.addEventListener('pointerdown', (e) => {
      if (st.id !== null) return;
      e.preventDefault(); el.setPointerCapture(e.pointerId);
      st.id = e.pointerId;
      const rect = ringEl?.getBoundingClientRect();
      const rcx = rect ? rect.left + rect.width * 0.5 : e.clientX;
      const rcy = rect ? rect.top + rect.height * 0.5 : e.clientY;
      if (rect && Math.hypot(e.clientX - rcx, e.clientY - rcy) <= rect.width * 0.55) {
        st.ox = rcx;
        st.oy = rcy;
      } else {
        st.ox = e.clientX;
        st.oy = e.clientY;
      }
      move(e.clientX, e.clientY);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === st.id) { e.preventDefault(); move(e.clientX, e.clientY); } });
    const end = (e) => {
      if (e.pointerId !== st.id) return;
      st.id = null;
      if (dot) dot.style.transform = 'translate(-50%, -50%)';
      onMove(0, 0);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }
}
