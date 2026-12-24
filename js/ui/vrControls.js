import { saveConfig } from '../core/config.js';

export function initVrControls({ cfg, renderer, heli, getSettings }) {
  renderer.setStereoMode(cfg.stereoMode);
  renderer.setStereoIpd(cfg.stereoIpdMm);

  const vrBtn = document.getElementById('vrBtn');
  const mVrBtn = document.getElementById('mVrBtn');

  const syncVrUi = (presenting = false) => {
    const isSbs = cfg.stereoMode === 'sbs';
    const label = presenting
      ? 'Exit VR'
      : renderer.vrRig?.xrSupported
        ? 'Enter VR'
        : isSbs ? '3D: SBS' : 'VR / 3D';
    const active = presenting || isSbs;

    if (vrBtn) {
      vrBtn.textContent = label;
      vrBtn.classList.toggle('active-ok', active);
    }
    if (mVrBtn) {
      mVrBtn.textContent = presenting ? 'Exit VR' : isSbs ? 'SBS' : 'VR';
      mVrBtn.classList.toggle('active', active);
    }
  };

  const toggleVrOrStereo = async () => {
    if (renderer.vrRig?.xrSupported) {
      try {
        await renderer.vrRig.toggleXrSession();
      } catch (err) {
        heli.statusMsg = `WebXR Error: ${err?.message || err}`;
      }
      return;
    }
    cfg.stereoMode = cfg.stereoMode === 'sbs' ? 'off' : 'sbs';
    saveConfig(cfg);
    renderer.setStereoMode(cfg.stereoMode);
    syncVrUi(false);
    const settings = getSettings?.();
    if (settings?.activePage === 'env') settings.render();
  };

  renderer.vrRig?.detectSupport((presenting) => syncVrUi(presenting));
  vrBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    vrBtn.blur();
    toggleVrOrStereo();
  });

  syncVrUi(false);
  return { syncVrUi, toggleVrOrStereo };
}
