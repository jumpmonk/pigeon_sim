import { DEFAULT_CONFIG, PRESETS, PRESET_KEYS, saveConfig } from '../core/config.js';
import { TxPanel } from './txPanel.js';

const SECTIONS = [
  {
    title: 'Rotor & Flybarless',
    items: [
      { id: 'rpm', type: 'select', label: 'Governor Headspeed', desc: 'Target main rotor RPM', options: [['1850', '1,850 RPM'], ['2150', '2,150 RPM'], ['2450', '2,450 RPM']] },
      { id: 'maxCollectiveDeg', type: 'range', label: 'Max Collective', desc: 'Blade pitch travel (±°)', min: 10, max: 15, step: 0.5, fmt: (v) => `±${Number(v).toFixed(1)}°` },
      { id: 'style', type: 'range', label: 'FBL Control Style', desc: 'Smooth damping vs crisp stops', min: 0, max: 100, step: 1, fmt: (v) => `${v}%` },
      { id: 'collectivePop', type: 'range', label: 'Collective Feed-Forward', desc: 'Transient pitch punch', min: 50, max: 200, step: 5, fmt: (v) => `${v}%` }
    ]
  },
  {
    title: 'Rates & Expo Curves',
    items: [
      { id: 'cyclicRate', type: 'range', label: 'Cyclic Max Rate', desc: 'Aileron / Elevator °/s', min: 240, max: 840, step: 15, fmt: (v) => `${v} °/s` },
      { id: 'yawRate', type: 'range', label: 'Tail Yaw Max Rate', desc: 'Rudder pirouette °/s', min: 240, max: 900, step: 15, fmt: (v) => `${v} °/s` },
      { id: 'collectiveExpo', type: 'range', label: 'Collective Expo', desc: '- boosts pop • + softens hover', min: -40, max: 60, step: 2, fmt: (v) => `${Number(v) > 0 ? '+' : ''}${v}%` },
      { id: 'cyclicExpo', type: 'range', label: 'Cyclic Expo', desc: 'Center stick softening', min: 0, max: 60, step: 1, fmt: (v) => `${v}%` },
      { id: 'yawExpo', type: 'range', label: 'Tail Yaw Expo', desc: 'Center rudder softening', min: 0, max: 60, step: 1, fmt: (v) => `${v}%` }
    ]
  },
  {
    title: 'Autorotation Tuning',
    items: [
      { id: 'autoDragScale', type: 'range', label: 'Rotor Inertia Bleed', desc: 'Blade drag in Hold', min: 50, max: 180, step: 5, fmt: (v) => `${v}%` },
      { id: 'flareGain', type: 'range', label: 'Cyclic Flare Gain', desc: 'Airspeed-to-RPM conversion', min: 40, max: 180, step: 5, fmt: (v) => `${v}%` },
      { id: 'windmillGain', type: 'range', label: 'Windmill Drive', desc: 'Negative pitch RPM buildup', min: 50, max: 180, step: 5, fmt: (v) => `${v}%` },
      { id: 'vrsPenalty', type: 'range', label: 'Vortex Ring State', desc: 'Settling-with-power penalty', min: 0, max: 180, step: 10, fmt: (v) => `${v}%` }
    ]
  },
  {
    title: 'Environment & Camera',
    items: [
      { id: 'lightingMode', type: 'select', label: 'Sky Lighting', desc: 'Daylight sun & clouds or dusk mode', options: [['day', 'Daylight (Sun & Clouds)'], ['night', 'Dusk / Night']] },
      { id: 'heliModel', type: 'select', label: 'Airframe Model', desc: '700-class canopy & frame style', options: [['pro700', 'Pro 700-Class (Q700 Orange / Carbon)'], ['classic', 'Classic Pod & Boom (Amber)']] },
      { id: 'cameraZoom', type: 'range', label: 'Pilot Zoom Level', desc: 'Optical FOV zoom multiplier', min: 0.6, max: 2.0, step: 0.1, fmt: (v) => `${Number(v).toFixed(1)}x` },
      { id: 'region', type: 'select', label: 'Topographic Region', desc: 'Ridge profile & weather station', options: [['gorge', 'Columbia Gorge, OR/WA'], ['sahel', 'Bandiagara Escarpment, Mali']] },
      { id: 'windMode', type: 'select', label: 'Wind Source', desc: 'Live Open-Meteo or fixed breeze', options: [['live', 'Live (Open-Meteo 80m)'], ['0', 'Calm (0 mph)'], ['12', 'Gorge Breeze (12 mph)'], ['22', 'Ridge Lift (22 mph)']] }
    ]
  }
];

export class SettingsPanel {
  constructor(cfg, onChange) {
    this.cfg = cfg;
    this.onChange = onChange;
    this.drawer = document.getElementById('tuningDrawer');
    this.body = document.getElementById('drawerBody');
    this.presetSel = document.getElementById('presetSel');
    this.saveMsg = document.getElementById('saveMsg');
    this.txPanel = new TxPanel(cfg, (m, persist = true) => this.notify(m, persist), () => this.render());

    document.getElementById('tuningBtn').addEventListener('click', () => this.toggle());
    document.getElementById('closeDrawerBtn').addEventListener('click', () => {
      this.txPanel.learning = null;
      this.drawer.classList.add('hidden');
    });
    document.getElementById('resetDefaultsBtn').addEventListener('click', () => {
      Object.assign(this.cfg, structuredClone(DEFAULT_CONFIG));
      this.render();
      this.notify('Reset to Smack 3D defaults');
    });

    this.presetSel.addEventListener('change', (e) => {
      const key = e.target.value;
      if (PRESETS[key]) {
        Object.assign(this.cfg, PRESETS[key].values, { preset: key });
        this.render();
        this.notify(`Loaded ${PRESETS[key].label}`);
      }
    });

    this.render();
  }

  toggle() {
    this.drawer.classList.toggle('hidden');
    if (this.drawer.classList.contains('hidden')) this.txPanel.learning = null;
  }

  pollMonitor() {
    if (!this.drawer.classList.contains('hidden')) this.txPanel.poll();
  }

  notify(msg = 'Saved automatically', persist = true) {
    this.saveMsg.textContent = msg;
    if (!persist) return;
    saveConfig(this.cfg);
    this.presetSel.value = this.cfg.preset || 'user';
    this.onChange(this.cfg);
  }

  render() {
    this.body.innerHTML = '';
    this.presetSel.value = this.cfg.preset || 'user';
    this.body.appendChild(this.txPanel.render());

    SECTIONS.forEach((sec) => {
      const group = document.createElement('div');
      group.className = 'setting-group';
      group.innerHTML = `<h3>${sec.title}</h3>`;

      sec.items.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'setting-row';
        row.innerHTML = `<label>${item.label}<small>${item.desc}</small></label>`;

        const ctrl = document.createElement('div');
        ctrl.className = 'setting-ctrl';

        if (item.type === 'select') {
          const sel = document.createElement('select');
          item.options.forEach(([val, txt]) => sel.add(new Option(txt, val)));
          sel.value = String(this.cfg[item.id]);
          sel.addEventListener('change', (e) => {
            this.cfg[item.id] = item.id === 'rpm' ? Number(e.target.value) : e.target.value;
            if (PRESET_KEYS.has(item.id)) this.cfg.preset = 'user';
            this.notify();
          });
          ctrl.appendChild(sel);
        } else {
          const inp = document.createElement('input');
          inp.type = 'range';
          inp.min = item.min;
          inp.max = item.max;
          inp.step = item.step;
          inp.value = String(this.cfg[item.id]);

          const val = document.createElement('span');
          val.className = 'setting-val';
          val.textContent = item.fmt(this.cfg[item.id]);

          inp.addEventListener('input', (e) => {
            const num = Number(e.target.value);
            this.cfg[item.id] = num;
            val.textContent = item.fmt(num);
            if (PRESET_KEYS.has(item.id)) this.cfg.preset = 'user';
            this.notify();
          });
          ctrl.append(inp, val);
        }

        row.appendChild(ctrl);
        group.appendChild(row);
      });

      this.body.appendChild(group);
    });
  }
}
