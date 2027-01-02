import { saveConfig } from '../core/config.js';
import { buildMobileMenuModal } from './mobileMenuDom.js';

const MOBILE_DEFAULTS = { touchTiltDeg: 28, touchExpo: 78, touchSensitivity: 1.0, thermalVisibility: 100 };
const CANOPY_MODEL_IDS = new Set(['pro700', 'pro700_nitro', 'pro580', 'pro580_nitro']);
const MIRROR_SELECTS = [
  ['modelSel', 'mModelSel', 'heliModel'],
  ['regionSel', 'mRegionSel', 'region'],
  ['presetSel', 'mPresetSel', 'preset'],
  ['audioSel', 'mAudioSel', 'audioMode'],
  ['scaleSel', 'mScaleSel', 'scaleId']
];

function getEffectiveCanopy(modelId, rawCanopy) {
  if (rawCanopy === 'nerve') return 'nerve';
  if (rawCanopy === 'stock' || rawCanopy === 'q580') return 'stock';
  return (modelId === 'pro580' || modelId === 'pro580_nitro') ? 'nerve' : 'stock';
}

export class MobileMenu {
  constructor(cfg, cb) {
    this.cfg = cfg;
    this.cb = cb;
    const built = buildMobileMenuModal();
    this.modal = built.modal;
    this.syncLayout = built.syncLayout;
    this.bindControls();
  }

  syncCanopyAndLighting() {
    const canopyRow = document.getElementById('mCanopyRow');
    const canopySel = document.getElementById('mCanopySel');
    const modelId = this.cfg.heliModel || 'pro700';
    const showCanopy = CANOPY_MODEL_IDS.has(modelId);
    if (canopyRow) canopyRow.style.display = showCanopy ? 'flex' : 'none';
    if (canopySel && showCanopy) canopySel.value = getEffectiveCanopy(modelId, this.cfg.canopyStyle);
    const thermRng = document.getElementById('mThermRange');
    const thermVal = document.getElementById('mThermVal');
    const curTherm = this.cfg.thermalVisibility ?? 100;
    if (thermRng) thermRng.value = String(curTherm);
    if (thermVal) thermVal.textContent = curTherm + '%';
    const lightSel = document.getElementById('mLightSel');
    if (lightSel && this.cfg.lightingMode) lightSel.value = this.cfg.lightingMode;
  }

  bindControls() {
    const sticksBtn = document.getElementById('mModeSticksBtn');
    const tiltBtn = document.getElementById('mModeTiltBtn');
    const syncModeBtns = (isTilt) => {
      sticksBtn?.classList.toggle('active-ok', !isTilt);
      tiltBtn?.classList.toggle('active-ok', isTilt);
    };
    sticksBtn?.addEventListener('click', async () => { await this.cb.onTiltModeChange?.(false); syncModeBtns(false); });
    tiltBtn?.addEventListener('click', async () => { const ok = await this.cb.onTiltModeChange?.(true); syncModeBtns(Boolean(ok)); });

    const bindRange = (rngId, valId, key, suffix, scale, fn) => {
      const rng = document.getElementById(rngId);
      const val = document.getElementById(valId);
      const cur = this.cfg[key] ?? MOBILE_DEFAULTS[key];
      rng.value = String(cur);
      val.textContent = Math.round(cur * scale) + suffix;
      rng.addEventListener('input', () => {
        const next = Number(rng.value);
        val.textContent = Math.round(next * scale) + suffix;
        this.cfg[key] = next;
        saveConfig(this.cfg);
        fn?.(next);
      });
      return { rng, val };
    };

    const tiltCtrl = bindRange('mTiltRange', 'mTiltVal', 'touchTiltDeg', '°', 1, (v) => this.cb.onTiltDegChange?.(v));
    const expoCtrl = bindRange('mExpoRange', 'mExpoVal', 'touchExpo', '%', 1, (v) => this.cb.onExpoChange?.(v / 100));
    const sensCtrl = bindRange('mSensRange', 'mSensVal', 'touchSensitivity', '%', 100, (v) => this.cb.onSensitivityChange?.(v));
    const thermCtrl = bindRange('mThermRange', 'mThermVal', 'thermalVisibility', '%', 1, (v) => this.cb.onThermalVisChange?.(v));

    document.getElementById('mCanopySel')?.addEventListener('change', (e) => this.cb.onCanopyChange?.(e.target.value));
    document.getElementById('mLightSel')?.addEventListener('change', (e) => this.cb.onLightingChange?.(e.target.value));

    MIRROR_SELECTS.forEach(([srcId, dstId, key]) => {
      const src = document.getElementById(srcId);
      const dst = document.getElementById(dstId);
      if (!src || !dst) return;
      dst.innerHTML = src.innerHTML;
      if (this.cfg[key]) dst.value = this.cfg[key];
      dst.addEventListener('change', () => {
        src.value = dst.value;
        src.dispatchEvent(new Event('change'));
        if (key === 'heliModel') this.syncCanopyAndLighting();
      });
    });
    this.syncCanopyAndLighting();

    document.getElementById('mResetDefaultsBtn')?.addEventListener('click', () => {
      Object.assign(this.cfg, MOBILE_DEFAULTS);
      saveConfig(this.cfg);
      tiltCtrl.rng.value = String(MOBILE_DEFAULTS.touchTiltDeg);
      tiltCtrl.val.textContent = MOBILE_DEFAULTS.touchTiltDeg + '°';
      this.cb.onTiltDegChange?.(MOBILE_DEFAULTS.touchTiltDeg);
      expoCtrl.rng.value = String(MOBILE_DEFAULTS.touchExpo);
      expoCtrl.val.textContent = MOBILE_DEFAULTS.touchExpo + '%';
      this.cb.onExpoChange?.(MOBILE_DEFAULTS.touchExpo / 100);
      sensCtrl.rng.value = String(MOBILE_DEFAULTS.touchSensitivity);
      sensCtrl.val.textContent = Math.round(MOBILE_DEFAULTS.touchSensitivity * 100) + '%';
      this.cb.onSensitivityChange?.(MOBILE_DEFAULTS.touchSensitivity);
      thermCtrl.rng.value = String(MOBILE_DEFAULTS.thermalVisibility);
      thermCtrl.val.textContent = MOBILE_DEFAULTS.thermalVisibility + '%';
      this.cb.onThermalVisChange?.(MOBILE_DEFAULTS.thermalVisibility);
    });

    document.getElementById('mCloseBtn')?.addEventListener('click', () => this.close());
    document.getElementById('mAdvBtn')?.addEventListener('click', () => { this.close(); this.cb.onOpenAdvanced?.(); });
    document.getElementById('mHelpBtn')?.addEventListener('click', () => { this.close(); this.cb.onOpenHelp?.(); });
  }

  open() {
    MIRROR_SELECTS.forEach(([s, d]) => {
      const se = document.getElementById(s);
      const de = document.getElementById(d);
      if (se && de) de.value = se.value;
    });
    this.syncCanopyAndLighting();
    this.syncLayout();
    this.modal?.classList.remove('hidden');
  }

  close() { this.modal?.classList.add('hidden'); }
}
