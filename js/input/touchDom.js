export function buildTouchOverlayDom(cb, onZero) {
  const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  const root = document.createElement('div');
  root.className = 'touch-overlay';
  root.innerHTML = `
    <div class="touch-top-actions" style="z-index:26;pointer-events:auto;">
      <button type="button" id="mHoldBtn" class="touch-pill">Hold</button>
      <button type="button" id="mResetBtn" class="touch-pill">Reset</button>
      <button type="button" id="mCamBtn" class="touch-pill">Cam</button>
      <button type="button" id="mVrBtn" class="touch-pill">VR</button>
      <button type="button" id="mZeroBtn" class="touch-pill hidden">Zero</button>
      <button type="button" id="mMenuBtn" class="touch-pill">Setup</button>
      ${isStandalone ? '' : '<button type="button" id="mFsBtn" class="touch-pill">Full</button>'}
    </div>
    <div id="touchToast" class="touch-toast hidden"></div>
    <div id="tzL" class="touch-zone left"><div id="grL" class="gimbal-ring"><div class="gimbal-cross-v"></div><div class="gimbal-cross-h"></div><div class="gimbal-center-ring"></div><div id="gdL" class="gimbal-dot"></div></div></div>
    <div id="tzR" class="touch-zone right"><div id="grR" class="gimbal-ring"><div class="gimbal-cross-v"></div><div class="gimbal-cross-h"></div><div class="gimbal-center-ring"></div><div id="gdR" class="gimbal-dot"></div></div></div>`;
  document.querySelector('.viewport-wrap')?.appendChild(root);

  const syncLayout = () => {
    const isPortrait = window.innerHeight > window.innerWidth;
    const size = isPortrait ? 165 : 236;
    const centerSize = isPortrait ? 27 : 38;
    root.style.width = `${window.innerWidth}px`;
    root.style.height = `${window.innerHeight}px`;
    root.querySelectorAll('.gimbal-ring').forEach((r) => {
      r.style.width = `${size}px`;
      r.style.height = `${size}px`;
    });
    root.querySelectorAll('.gimbal-center-ring').forEach((c) => {
      c.style.width = `${centerSize}px`;
      c.style.height = `${centerSize}px`;
    });
  };
  syncLayout();
  window.addEventListener('resize', syncLayout);
  window.addEventListener('orientationchange', () => setTimeout(syncLayout, 80));

  const bindTap = (id, fn) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    let lastTap = 0;
    const trigger = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      if (now - lastTap < 220) return;
      lastTap = now;
      fn();
    };
    btn.addEventListener('pointerdown', trigger);
    btn.addEventListener('click', trigger);
  };

  bindTap('mHoldBtn', () => cb.onToggleHold?.());
  bindTap('mResetBtn', () => cb.onReset?.());
  bindTap('mCamBtn', () => cb.onToggleCamera?.());
  bindTap('mVrBtn', () => cb.onToggleVr?.());
  bindTap('mZeroBtn', () => onZero());
  bindTap('mMenuBtn', () => cb.onOpenMenu?.());

  return {
    root,
    toast: document.getElementById('touchToast'),
    holdBtn: document.getElementById('mHoldBtn'),
    camBtn: document.getElementById('mCamBtn'),
    zeroBtn: document.getElementById('mZeroBtn'),
    rightZone: document.getElementById('tzR'),
    fsBtn: document.getElementById('mFsBtn')
  };
}
