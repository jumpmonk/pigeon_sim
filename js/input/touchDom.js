export function buildTouchOverlayDom(cb, onZero) {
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

  const syncRingSize = () => {
    const isPortrait = window.innerHeight > window.innerWidth;
    const size = isPortrait ? 165 : 236;
    const centerSize = isPortrait ? 27 : 38;
    root.querySelectorAll('.gimbal-ring').forEach((r) => {
      r.style.width = `${size}px`;
      r.style.height = `${size}px`;
    });
    root.querySelectorAll('.gimbal-center-ring').forEach((c) => {
      c.style.width = `${centerSize}px`;
      c.style.height = `${centerSize}px`;
    });
  };
  syncRingSize();
  window.addEventListener('resize', syncRingSize);
  window.addEventListener('orientationchange', () => setTimeout(syncRingSize, 60));

  document.getElementById('mHoldBtn')?.addEventListener('pointerdown', (e) => { e.stopPropagation(); cb.onToggleHold?.(); });
  document.getElementById('mResetBtn')?.addEventListener('pointerdown', (e) => { e.stopPropagation(); cb.onReset?.(); });
  document.getElementById('mCamBtn')?.addEventListener('pointerdown', (e) => { e.stopPropagation(); cb.onToggleCamera?.(); });
  document.getElementById('mZeroBtn')?.addEventListener('pointerdown', (e) => { e.stopPropagation(); onZero(); });
  document.getElementById('mMenuBtn')?.addEventListener('pointerdown', (e) => { e.stopPropagation(); cb.onOpenMenu?.(); });

  return {
    root,
    toast: document.getElementById('touchToast'),
    holdBtn: document.getElementById('mHoldBtn'),
    zeroBtn: document.getElementById('mZeroBtn'),
    rightZone: document.getElementById('tzR'),
    fsBtn: document.getElementById('mFsBtn')
  };
}
