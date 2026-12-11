import { PRESETS, saveConfig, resetConfig } from '../core/config.js';
import { PAGES } from './tuningSchema.js';
import { buildRadioPage } from './radioPage.js';
import { buildTuningPage } from './tuningPage.js';
import { RadioBinder } from './radioBinder.js';

export class SettingsPanel {
  constructor(cfg, onChange, actions = {}) {
    this.cfg = cfg;
    this.onChange = onChange;
    this.actions = actions;
    this.drawer = document.getElementById('tuningDrawer');
    this.body = document.getElementById('drawerBody');
    this.presetSel = document.getElementById('presetSel');
    this.activePage = 'radio';
    this.binder = new RadioBinder(this);

    this.buildTabs();
    this.bindEvents();
    this.syncPresetDropdown();
    this.render();
    this.startMonitorLoop();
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

  pollMonitor() {
    this.syncRadioLock();
    this.binder.pollMonitor();
  }

  startMonitorLoop() {
    const tick = () => {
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
        this.activePage = p.id;
        this.binder.target = null;
        this.render();
      });
      nav.appendChild(btn);
    });
    header.insertAdjacentElement('afterend', nav);
  }

  bindEvents() {
    document.getElementById('tuningBtn')?.addEventListener('click', () => this.toggle());
    document.getElementById('closeDrawerBtn')?.addEventListener('click', () => this.close());
    document.getElementById('resetDefaultsBtn')?.addEventListener('click', () => {
      const fresh = resetConfig(this.cfg);
      Object.assign(this.cfg, fresh);
      this.syncPresetDropdown();
      this.render();
      this.onChange(this.cfg);
    });
    this.presetSel?.addEventListener('change', (e) => {
      const key = e.target.value;
      if (PRESETS[key]) {
        this.cfg.preset = key;
        Object.assign(this.cfg, PRESETS[key].values);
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
    this.binder.target = null;
    this.drawer.classList.add('hidden');
    window.__heliRadioTuningActive = false;
  }

  syncPresetDropdown() {
    if (this.presetSel) this.presetSel.value = PRESETS[this.cfg.preset] ? this.cfg.preset : 'user';
  }

  updateField(id, val, isFlightTuning = false) {
    this.cfg[id] = val;
    if (isFlightTuning) {
      this.cfg.preset = 'user';
      this.syncPresetDropdown();
    }
    saveConfig(this.cfg);
    this.onChange(this.cfg);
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
    if (this.activePage === 'radio') buildRadioPage(this);
    else buildTuningPage(this);
  }
}
