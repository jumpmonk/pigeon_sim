export class HudController {
  constructor() {
    this.rpm = document.getElementById('hudRpm');
    this.col = document.getElementById('hudCol');
    this.alt = document.getElementById('hudAlt');
    this.spd = document.getElementById('hudSpd');
    this.vsi = document.getElementById('hudVsi');
    this.banner = document.getElementById('statusBanner');
  }

  update(heli) {
    this.rpm.textContent = `${Math.round(heli.rpm)} RPM`;
    const sign = heli.collectiveDeg >= 0 ? '+' : '';
    this.col.textContent = `${sign}${heli.collectiveDeg.toFixed(1)}°`;
    this.alt.textContent = `${Math.max(0, Math.round(heli.agl * 3.28084))} ft`;
    this.spd.textContent = `${Math.round(heli.airspeed * 2.23694)} mph`;

    const vsiFps = heli.vy * 3.28084;
    const vSign = vsiFps >= 0 ? '+' : '';
    this.vsi.textContent = `${vSign}${vsiFps.toFixed(1)} ft/s`;

    if (heli.statusMsg) {
      this.banner.textContent = heli.statusMsg;
      this.banner.classList.remove('hidden');
      this.banner.classList.toggle('crashed', heli.crashed);
    } else {
      this.banner.classList.add('hidden');
      this.banner.classList.remove('crashed');
    }
  }
}
