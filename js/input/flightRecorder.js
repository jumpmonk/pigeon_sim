export class FlightRecorder {
  constructor(maxSeconds = 90) {
    this.maxSeconds = maxSeconds;
    this.active = false;
    this.elapsed = 0;
    this.frames = [];
    this.meta = null;
    this.onStopPayload = null;
  }

  toggle(heli, cfg) {
    if (this.active) this.stop(heli);
    else this.start(heli, cfg);
    return this.active;
  }

  start(heli, cfg) {
    this.active = true;
    this.elapsed = 0;
    this.frames = [];
    this.meta = {
      recordedAt: new Date().toISOString(),
      maxSeconds: this.maxSeconds,
      fixedDt: 1 / 240,
      model: cfg.heliModel,
      canopy: cfg.canopyStyle || 'default',
      site: cfg.region,
      lightingMode: cfg.lightingMode || 'day',
      cameraMode: cfg.cameraMode || 'pilot',
      audioMode: cfg.audioMode || 'off',
      scaleId: cfg.scaleId || 'monk_everything',
      preset: cfg.preset,
      tuning: {
        rpm: cfg.rpm,
        style: cfg.style,
        maxCollectiveDeg: cfg.maxCollectiveDeg,
        collectivePop: cfg.collectivePop,
        cyclicRate: cfg.cyclicRate,
        yawRate: cfg.yawRate,
        collectiveExpo: cfg.collectiveExpo,
        cyclicExpo: cfg.cyclicExpo,
        yawExpo: cfg.yawExpo
      }
    };
    if (heli) heli.statusMsg = 'REC 0.0s / ' + this.maxSeconds + 's [Click Rec or L to stop]';
  }

  recordStep(dt, sticks, heli, windMph) {
    if (!this.active) return;
    this.elapsed += dt;
    this.frames.push({
      t: Number(this.elapsed.toFixed(5)),
      s: Array.of(
        Number(sticks.col.toFixed(4)),
        Number(sticks.yaw.toFixed(4)),
        Number(sticks.pitch.toFixed(4)),
        Number(sticks.roll.toFixed(4))
      ),
      p: Array.of(Number(heli.x.toFixed(3)), Number(heli.y.toFixed(3)), Number(heli.z.toFixed(3))),
      v: Array.of(Number(heli.vx.toFixed(3)), Number(heli.vy.toFixed(3)), Number(heli.vz.toFixed(3))),
      w: Array.of(Number(heli.wx.toFixed(4)), Number(heli.wy.toFixed(4)), Number(heli.wz.toFixed(4))),
      q: heli.q.map((n) => Number(n.toFixed(5))),
      m: heli.mastWorld.map((n) => Number(n.toFixed(4))),
      colDeg: Number(heli.collectiveDeg.toFixed(2)),
      rpm: Math.round(heli.rpm),
      up: heli.upright ? 1 : 0,
      gnd: heli.grounded ? 1 : 0,
      hold: heli.hold ? 1 : 0,
      wind: Number(windMph)
    });
    if (this.frames.length % 60 === 0 && heli) {
      heli.statusMsg = 'REC ' + this.elapsed.toFixed(1) + 's / ' + this.maxSeconds + 's [Click Rec or L to stop]';
    }
    if (this.elapsed >= this.maxSeconds) this.stop(heli);
  }

  stop(heli) {
    if (!this.active) return;
    this.active = false;
    if (this.frames.length < 2) {
      if (heli) heli.statusMsg = 'Recording discarded (too short)';
      return;
    }
    const payload = { meta: this.meta, frames: this.frames };
    if (typeof this.onStopPayload === 'function') {
      this.onStopPayload(payload);
      return;
    }
    this.downloadPayload(payload, heli);
  }

  downloadPayload(payload, heli, customName = '') {
    const slug = String(customName || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = slug ? slug + '.json' : 'pigeon-flight-' + stamp + '.json';
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    if (heli) heli.statusMsg = 'Exported ' + filename;
  }
}
