export function buildMobileMenuModal() {
  const modal = document.createElement('div');
  modal.className = 'mobile-modal hidden';
  modal.style.cssText = 'position:fixed;inset:0;width:100vw;height:100dvh;touch-action:auto;';
  modal.innerHTML = [
    '<div class="mobile-modal-card" style="touch-action:pan-y;">',
    '  <div class="mobile-modal-head"><h2>PIGEON SIM • Setup</h2><button type="button" id="mCloseBtn" class="touch-pill">Done</button></div>',
    '  <div class="mobile-modal-body" style="touch-action:pan-y;-webkit-overflow-scrolling:touch;">',
    '    <div class="m-field"><span>Control Interface</span>',
    '      <div class="m-actions-row">',
    '        <button type="button" id="mModeSticksBtn" class="btn-mini active-ok">Dual Sticks</button>',
    '        <button type="button" id="mModeTiltBtn" class="btn-mini">Tilt Cyclic + Left Stick</button>',
    '      </div>',
    '    </div>',
    '    <label class="m-field"><span>Tilt Full-Throw Angle (<strong id="mTiltVal">28°</strong>)</span>',
    '      <input type="range" id="mTiltRange" min="15" max="45" step="1" value="28" />',
    '    </label>',
    '    <label class="m-field"><span>Touch Expo / Center Precision (<strong id="mExpoVal">78%</strong>)</span>',
    '      <input type="range" id="mExpoRange" min="0" max="90" step="2" value="78" />',
    '    </label>',
    '    <label class="m-field"><span>Stick Max Throw (<strong id="mSensVal">100%</strong>)</span>',
    '      <input type="range" id="mSensRange" min="0.6" max="1.3" step="0.05" value="1.0" />',
    '    </label>',
    '    <label class="m-field"><span>Airframe Model</span><select id="mModelSel"></select></label>',
    '    <label class="m-field" id="mCanopyRow"><span>Canopy Style</span>',
    '      <select id="mCanopySel"><option value="stock">Stock</option><option value="nerve">Nerve</option></select>',
    '    </label>',
    '    <label class="m-field"><span>Flying Site</span><select id="mRegionSel"></select></label>',
    '    <label class="m-field"><span>Thermal Visibility (<strong id="mThermVal">100%</strong>)</span>',
    '      <input type="range" id="mThermRange" min="0" max="100" step="5" value="100" />',
    '    </label>',
    '    <label class="m-field"><span>Lighting</span>',
    '      <select id="mLightSel"><option value="day">Daylight</option><option value="night">Dusk / Night</option><option value="spotlight">Spotlight Night</option></select>',
    '    </label>',
    '    <label class="m-field"><span>Flight Mode</span><select id="mPresetSel"></select></label>',
    '    <label class="m-field"><span>Audio Output</span><select id="mAudioSel"></select></label>',
    '    <label class="m-field"><span>Interactive Music</span><select id="mScaleSel"></select></label>',
    '    <div class="m-actions-row">',
    '      <button type="button" id="mResetDefaultsBtn" class="btn-mini">Reset Defaults</button>',
    '      <button type="button" id="mAdvBtn" class="btn-mini">Advanced Tuning</button>',
    '      <button type="button" id="mHelpBtn" class="btn-mini">Quick Guide</button>',
    '    </div>',
    '  </div>',
    '</div>'
  ].join('\n');

  document.body.appendChild(modal);

  const syncLayout = () => {
    modal.style.width = window.innerWidth + 'px';
    modal.style.height = window.innerHeight + 'px';
  };
  window.addEventListener('resize', syncLayout);
  window.addEventListener('orientationchange', () => setTimeout(syncLayout, 80));

  return { modal, syncLayout };
}
