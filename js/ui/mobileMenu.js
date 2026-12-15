import { saveConfig } from '../core/config.js';

const MOBILE_DEFAULTS = {
  touchTiltDeg: 28,
  touchExpo: 78,
  touchSensitivity: 1.0
};

export class MobileMenu {
  constructor(cfg, cb) {
    this.cfg = cfg;
    this.cb = cb;
    this.init();
  }

  init() {
    const modal = document.createElement('div');
    modal.className = 'mobile-modal hidden';
    modal.style.cssText = 'position:fixed;inset:0;width:100vw;height:100dvh;touch-action:auto;';
    modal.innerHTML = `
      <div class="mobile-modal-card" style="touch-action:pan-y;">
        <div class="mobile-modal-head"><h2>PIGEON SIM • Setup</h2><button type="button" id="mCloseBtn" class="touch-pill">Done</button></div>
        <div class="mobile-modal-body" style="touch-action:pan-y;-webkit-overflow-scrolling:touch;">
          <div class="m-field"><span>Control Interface</span>
            <div class="m-actions-row">
              <button type="button" id="mModeSticksBtn" class="btn-mini active-ok">Dual Sticks</button>
              <button type="button" id="mModeTiltBtn" class="btn-mini">Tilt Cyclic + Left Stick</button>
            </div>
          </div>
          <label class="m-field"><span>Tilt Full-Throw Angle (<strong id="mTiltVal">28°</strong>)</span>
            <input type="range" id="mTiltRange" min="15" max="45" step="1" value="28" />
          </label>
          <label class="m-field"><span>Touch Expo / Center Precision (<strong id="mExpoVal">78%</strong>)</span>
            <input type="range" id="mExpoRange" min="0" max="90" step="2" value="78" />
          </label>
          <label class="m-field"><span>Stick Max Throw (<strong id="mSensVal">100%</strong>)</span>
            <input type="range" id="mSensRange" min="0.6" max="1.3" step="0.05" value="1.0" />
          </label>
          <label class="m-field"><span>Airframe Model</span><select id="mModelSel"></select></label>
          <label class="m-field"><span>Flying Site</span><select id="mRegionSel"></select></label>
          <label class="m-field"><span>Flight Mode</span><select id="mPresetSel"></select></label>
          <label class="m-field"><span>Audio Output</span><select id="mAudioSel"></select></label>
          <label class="m-field"><span>Interactive Music</span><select id="mScaleSel"></select></label>
          <div class="m-actions-row">
            <button type="button" id="mResetDefaultsBtn" class="btn-mini">Reset Defaults</button>
            <button type="button" id="mAdvBtn" class="btn-mini">Advanced Tuning</button>
            <button type="button" id="mHelpBtn" class="btn-mini">Quick Guide</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    this.modal = modal;

    const syncOrientationLayout = () => {
      modal.style.width = `${window.innerWidth}px`;
      modal.style.height = `${window.innerHeight}px`;
    };
    window.addEventListener('resize', syncOrientationLayout);
    window.addEventListener('orientationchange', () => setTimeout(syncOrientationLayout, 80));

    const sticksBtn = document.getElementById('mModeSticksBtn');
    const tiltBtn = document.getElementById('mModeTiltBtn');
    const syncModeBtns = (isTilt) => {
      sticksBtn?.classList.toggle('active-ok', !isTilt);
      tiltBtn?.classList.toggle('active-ok', isTilt);
    };

    sticksBtn?.addEventListener('click', async () => {
      await this.cb.onTiltModeChange?.(false);
      syncModeBtns(false);
    });
    tiltBtn?.addEventListener('click', async () => {
      const ok = await this.cb.onTiltModeChange?.(true);
      syncModeBtns(Boolean(ok));
    });

    const tiltRng = document.getElementById('mTiltRange'), tiltVal = document.getElementById('mTiltVal');
    const savedTilt = this.cfg.touchTiltDeg ?? MOBILE_DEFAULTS.touchTiltDeg;
    tiltRng.value = String(savedTilt);
    tiltVal.textContent = `${savedTilt}°`;
    tiltRng.addEventListener('input', () => {
      const next = Number(tiltRng.value);
      tiltVal.textContent = `${next}°`;
      this.cfg.touchTiltDeg = next;
      saveConfig(this.cfg);
      this.cb.onTiltDegChange?.(next);
    });

    [['modelSel', 'mModelSel', 'heliModel'], ['regionSel', 'mRegionSel', 'region'],
     ['presetSel', 'mPresetSel', 'preset'], ['audioSel', 'mAudioSel', 'audioMode'],
     ['scaleSel', 'mScaleSel', 'scaleId']].forEach(([srcId, dstId, key]) => {
      const src = document.getElementById(srcId), dst = document.getElementById(dstId);
      if (!src || !dst) return;
      dst.innerHTML = src.innerHTML;
      if (this.cfg[key]) dst.value = this.cfg[key];
      dst.addEventListener('change', () => { src.value = dst.value; src.dispatchEvent(new Event('change')); });
    });

    const expRng = document.getElementById('mExpoRange'), expVal = document.getElementById('mExpoVal');
    const savedExp = this.cfg.touchExpo ?? MOBILE_DEFAULTS.touchExpo;
    expRng.value = String(savedExp);
    expVal.textContent = `${savedExp}%`;
    expRng.addEventListener('input', () => {
      const next = Number(expRng.value);
      expVal.textContent = `${next}%`;
      this.cfg.touchExpo = next;
      saveConfig(this.cfg);
      this.cb.onExpoChange?.(next / 100);
    });

    const rng = document.getElementById('mSensRange'), val = document.getElementById('mSensVal');
    const saved = Number(this.cfg.touchSensitivity) || MOBILE_DEFAULTS.touchSensitivity;
    rng.value = String(saved);
    val.textContent = `${Math.round(saved * 100)}%`;
    rng.addEventListener('input', () => {
      const next = Number(rng.value);
      val.textContent = `${Math.round(next * 100)}%`;
      this.cfg.touchSensitivity = next;
      saveConfig(this.cfg);
      this.cb.onSensitivityChange?.(next);
    });

    document.getElementById('mResetDefaultsBtn')?.addEventListener('click', () => {
      Object.assign(this.cfg, MOBILE_DEFAULTS);
      saveConfig(this.cfg);

      tiltRng.value = String(MOBILE_DEFAULTS.touchTiltDeg);
      tiltVal.textContent = `${MOBILE_DEFAULTS.touchTiltDeg}°`;
      this.cb.onTiltDegChange?.(MOBILE_DEFAULTS.touchTiltDeg);

      expRng.value = String(MOBILE_DEFAULTS.touchExpo);
      expVal.textContent = `${MOBILE_DEFAULTS.touchExpo}%`;
      this.cb.onExpoChange?.(MOBILE_DEFAULTS.touchExpo / 100);

      rng.value = String(MOBILE_DEFAULTS.touchSensitivity);
      val.textContent = `${Math.round(MOBILE_DEFAULTS.touchSensitivity * 100)}%`;
      this.cb.onSensitivityChange?.(MOBILE_DEFAULTS.touchSensitivity);
    });

    document.getElementById('mCloseBtn')?.addEventListener('click', () => this.close());
    document.getElementById('mAdvBtn')?.addEventListener('click', () => { this.close(); this.cb.onOpenAdvanced?.(); });
    document.getElementById('mHelpBtn')?.addEventListener('click', () => { this.close(); this.cb.onOpenHelp?.(); });
  }

  open() {
    [['modelSel', 'mModelSel'], ['regionSel', 'mRegionSel'], ['presetSel', 'mPresetSel'], ['audioSel', 'mAudioSel'], ['scaleSel', 'mScaleSel']]
      .forEach(([s, d]) => { const se = document.getElementById(s), de = document.getElementById(d); if (se && de) de.value = se.value; });
    this.modal.style.width = `${window.innerWidth}px`;
    this.modal.style.height = `${window.innerHeight}px`;
    this.modal?.classList.remove('hidden');
  }
  close() { this.modal?.classList.add('hidden'); }
}
