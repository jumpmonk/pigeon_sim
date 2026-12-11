import { NOMINAL_RPM } from '../physics/aero.js';

export class HudController {
  constructor() {
    this.rpm = document.getElementById('hudRpm');
    this.col = document.getElementById('hudCol');
    this.alt = document.getElementById('hudAlt');
    this.spd = document.getElementById('hudSpd');
    this.vsi = document.getElementById('hudVsi');
    this.att = document.getElementById('hudAtt');
    this.banner = document.getElementById('statusBanner');
  }

  update(heli) {
    const holdTag = heli.hold ? ' [HOLD]' : '';
    this.rpm.textContent = `${Math.round(heli.rpm)} RPM${holdTag}`;
    this.rpm.style.color = heli.rpm < NOMINAL_RPM * 0.5
      ? '#c96a6a'
      : (heli.hold || heli.rpm < NOMINAL_RPM * 0.72)
      ? '#d99b52'
      : '#e6e8ed';

    this.col.textContent = `${heli.collectiveDeg >= 0 ? '+' : ''}${heli.collectiveDeg.toFixed(1)}°`;
    this.alt.textContent = `${Math.round(heli.agl * 3.28084)} ft`;
    this.spd.textContent = `${Math.round(heli.airspeed * 2.23694)} mph`;
    this.vsi.textContent = `${(heli.vy * 3.28084).toFixed(1)} ft/s`;
    this.att.textContent = heli.upright ? 'UPRIGHT' : 'INVERTED';

    if (heli.statusMsg) {
      this.banner.textContent = heli.statusMsg;
      this.banner.classList.remove('hidden');
      this.banner.classList.toggle('crashed', heli.crashed);
    } else {
      this.banner.classList.add('hidden');
    }
  }
}
