import { PRESETS, getPresetValues, saveConfig, resetConfig } from '../core/config.js';
import { PAGES } from './tuningSchema.js';
import { buildRadioPage } from './radioPage.js';
import { buildTuningPage } from './tuningPage.js';
import { RadioBinder } from './radioBinder.js';
import { hasUnsavedRadioChanges } from '../core/radioProfiles.js';

export class SettingsPanel {
  constructor(cfg, onChange, actions = {}) {
    this.cfg = cfg;
    this.onChange = onChange;
    this.actions = actions;
    this.drawer = document.getElementById('tuningDrawer');
    this.body = document.getElementById('drawerBody');
    this.presetSel = document.getElementById('presetSel');
    this.saveMsgEl = document.getElementById('saveMsg');
    const validPages = new Set(PAGES.map((p) => p.id));
    this.activePage = validPages.has(cfg.lastTuningPage) ? cfg.lastTuningPage : 'radio';
    this.binder = new RadioBinder(this);
    this.autoPromptedRadio = false;

    this.buildTabs();
    this.bindEvents();
    this.syncPresetDropdown();
    this.render();
    // pollMonitor driven by main.js frame loop
  }

  get bindTarget() {
    return this.binder.target;
  }

  startBind(target) {
    this.binder.start(target);
  }

  cancelBind() {
    this.binder.cancel();
  }

  checkAutoRadioSetup() {
    if (this.cfg.radioConfigured || this.autoPromptedRadio) return;
    if (!this.binder.getActivePad()) return;
    this.autoPromptedRadio = true;
    this.activePage = 'radio';
    this.cfg.lastTuningPage = 'radio';
    const welcome = document.getElementById('welcomeOverlay');
    if (welcome && !welcome.classList.contains('hidden')) welcome.classList.add('hidden');
    if (this.drawer?.classList.contains('hidden')) {
      this.drawer.classList.remove('hidden');
    }
    this.render();
  }

  pollMonitor() {
    this.checkAutoRadioSetup();
    this.syncRadioLock();
    this.binder.pollMonitor();
  }

  startMonitorLoop() {
    const tick = () => {
      this.checkAutoRadioSetup();
      this.syncRadioLock();
      this.binder.pollMonitor();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  syncRadioLock() {
    const open = this.drawer && !this.drawer.classList.contains('hidden');
    window.__heliRadioTuningActive = Boolean(open && this.activePage === 'radio');
  }

  buildTabs() {
    const header = this.drawer.querySelector('.drawer-header');
    if (!header || this.drawer.querySelector('.drawer-tabs')) return;
    const nav = document.createElement('nav');
    nav.className = 'drawer-tabs';
    PAGES.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tab-btn';
      btn.dataset.page = p.id;
      btn.textContent = p.label;
      btn.addEventListener('click', () => {
        const wasRadio = this.activePage === 'radio' && p.id !== 'radio';
        this.activePage = p.id;
        this.cfg.lastTuningPage = p.id;
        saveConfig(this.cfg);
        this.binder.target = null;
        this.render();
        if (wasRadio) this.actions?.onResetFlight?.();
      });
      nav.appendChild(btn);
    });
    header.insertAdjacentElement('afterend', nav);
  }

  bindEvents() {
    document.getElementById('tuningBtn')?.addEventListener('click', () => this.toggle());
    document.getElementById('closeDrawerBtn')?.addEventListener('click', () => this.close());
    document.getElementById('resetDefaultsBtn')?.addEventListener('click', () => {
      if (this.activePage === 'heli') {
        const targetPreset = PRESETS[this.cfg.preset] ? this.cfg.preset : 'smack';
        this.cfg.preset = targetPreset;
        Object.assign(this.cfg, getPresetValues(targetPreset));
        saveConfig(this.cfg);
      } else {
        const fresh = resetConfig(this.cfg);
        Object.assign(this.cfg, fresh);
      }
      this.syncPresetDropdown();
      this.render();
      this.onChange(this.cfg);
    });
    this.presetSel?.addEventListener('change', (e) => {
      const key = e.target.value;
      if (PRESETS[key]) {
        this.cfg.preset = key;
        Object.assign(this.cfg, getPresetValues(key));
        saveConfig(this.cfg);
        this.render();
        this.onChange(this.cfg);
      }
      e.target.blur();
    });
  }

  toggle() {
    if (!this.drawer) return;
    if (this.drawer.classList.contains('hidden')) {
      this.drawer.classList.remove('hidden');
      this.render();
    } else {
      this.close();
    }
  }

  close() {
    if (!this.drawer) return;
    if (this.activePage === 'radio' && this.binder.getActivePad() && !this.cfg.radioConfigured) {
      this.cfg.radioConfigured = true;
      saveConfig(this.cfg);
    }
    this.binder.target = null;
    this.drawer.classList.add('hidden');
    const wasRadio = this.activePage === 'radio';
    window.__heliRadioTuningActive = false;
    if (wasRadio) this.actions?.onResetFlight?.();
  }

  syncPresetDropdown() {
    if (this.presetSel) this.presetSel.value = PRESETS[this.cfg.preset] ? this.cfg.preset : 'user';
  }

  updateField(id, val, isFlightTuning = false) {
    this.cfg[id] = val;
    if (this.activePage === 'radio' && this.binder.getActivePad()) {
      this.cfg.radioConfigured = true;
    }
    if (isFlightTuning) {
      this.cfg.preset = 'user';
      this.syncPresetDropdown();
    }
    saveConfig(this.cfg);
    this.syncRadioDirtyBadge();
    this.onChange(this.cfg);
  }

  syncRadioDirtyBadge() {
    const dirty = hasUnsavedRadioChanges(this.cfg);
    if (this.profileDirtyPill) {
      this.profileDirtyPill.className = `status-pill ${dirty ? "on" : "ok"}`;
      this.profileDirtyPill.textContent = dirty ? "Unsaved Changes" : "Saved ✓";
    }
    if (this.profileSaveBtn) {
      this.profileSaveBtn.className = `btn-mini ${dirty ? "active-warn" : "active-ok"}`;
    }
    if (this.saveMsgEl) {
      if (this.activePage === "radio") {
        this.saveMsgEl.textContent = dirty ? "Unsaved radio profile changes" : "Radio profile saved ✓";
        this.saveMsgEl.style.color = dirty ? "var(--accent-amber)" : "var(--accent-green)";
      } else {
        this.saveMsgEl.textContent = "Saved automatically";
        this.saveMsgEl.style.color = "var(--accent-green)";
      }
    }
  }

  render() {
    this.syncRadioLock();
    this.drawer.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.page === this.activePage);
    });
    this.body.innerHTML = '';
    this.monEls = null;
    this.holdStateEl = null;
    this.bankStateEl = null;
    this.opt1StateEl = null;
    if (this.activePage === 'radio') buildRadioPage(this);
    else buildTuningPage(this);
    this.syncRadioDirtyBadge();
  }
}
