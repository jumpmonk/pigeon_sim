export class HudController {
  constructor() {
    this.rpm = document.getElementById('hudRpm');
    this.col = document.getElementById('hudCol');
    this.alt = document.getElementById('hudAlt');
    this.spd = document.getElementById('hudSpd');
    this.vsi = document.getElementById('hudVsi');
    this.banner = document.getElementById('statusBanner');

    this.lastMsg = '';
    this.msgShownAt = 0;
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

    const msg = heli.statusMsg || '';
    if (msg !== this.lastMsg) {
      this.lastMsg = msg;
      this.msgShownAt = msg ? performance.now() : 0;
    }

    if (msg) {
      const elapsed = performance.now() - this.msgShownAt;
      if (elapsed >= 2500) {
        heli.statusMsg = '';
        this.lastMsg = '';
        this.msgShownAt = 0;
        this.banner.classList.add('hidden');
        this.banner.classList.remove('fading', 'crashed');
      } else {
        this.banner.textContent = msg;
        this.banner.classList.remove('hidden');
        this.banner.classList.toggle('crashed', heli.crashed);
        this.banner.classList.toggle('fading', elapsed >= 2000);
      }
    } else {
      this.banner.classList.add('hidden');
      this.banner.classList.remove('fading', 'crashed');
    }
  }
}
