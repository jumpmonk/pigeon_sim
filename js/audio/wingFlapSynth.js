function createFeatherAirBuffer(ctx, seconds = 1.5) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, lp1 = 0, lp2 = 0, lp3 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.996 * b0 + w * 0.04;
    b1 = 0.978 * b1 + w * 0.05;
    b2 = 0.925 * b2 + w * 0.06;
    const pink = (b0 + b1 + b2) * 1.8;
    lp1 += (pink - lp1) * 0.13;
    lp2 += (lp1 - lp2) * 0.13;
    lp3 += (lp2 - lp3) * 0.13;
    data[i] = Math.max(-1, Math.min(1, lp3 * 1.4));
  }
  return buf;
}

const BIRD_PROFILES = {
  pigeon: { freq: 245, q: 0.62, dur: 0.145, gain: 0.11 },
  pigeon_2: { freq: 245, q: 0.62, dur: 0.145, gain: 0.11 },
  pigeon_pair: { freq: 245, q: 0.62, dur: 0.145, gain: 0.105 },
  pigeon_flock: { freq: 245, q: 0.62, dur: 0.145, gain: 0.072 },
  osprey: { freq: 165, q: 0.58, dur: 0.275, gain: 0.135 },
  osprey_swifts: { freq: 175, q: 0.58, dur: 0.275, gain: 0.14 },
  harpy: { freq: 132, q: 0.55, dur: 0.325, gain: 0.155 }
};

export class WingFlapSynth {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.dest = destination;
    this.airBuf = createFeatherAirBuffer(ctx, 1.5);
    this.prevModPhase = -1;
    this.prevCompPhases = [];
    this.lastModel = '';
  }

  reset() {
    this.prevModPhase = -1;
    this.prevCompPhases = [];
    this.lastModel = '';
  }

  triggerStroke(profile, intensity, distAtten, speedNorm, pitchScale = 1.0) {
    const now = this.ctx.currentTime;
    const dur = (profile.dur / Math.max(0.8, pitchScale)) * (0.94 + Math.random() * 0.12);
    const peakGain = Math.min(0.18, profile.gain * intensity * distAtten);
    if (peakGain < 0.002) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.airBuf;
    const offset = Math.random() * Math.max(0.1, this.airBuf.duration - dur - 0.05);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const baseHz = profile.freq * pitchScale * (0.95 + Math.random() * 0.10) * (0.95 + intensity * 0.14 + speedNorm * 0.06);
    bp.frequency.setValueAtTime(baseHz * 0.80, now);
    bp.frequency.exponentialRampToValueAtTime(baseHz * 1.08, now + dur * 0.50);
    bp.frequency.exponentialRampToValueAtTime(baseHz * 0.74, now + dur);
    bp.Q.setValueAtTime(profile.q, now);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(baseHz * 1.65, now);

    const env = this.ctx.createGain();
    const attackEnd = now + dur * 0.48;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain * 0.30, now + dur * 0.22);
    env.gain.linearRampToValueAtTime(peakGain, attackEnd);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(lp);
    lp.connect(env);
    env.connect(this.dest);

    src.onended = () => {
      try { src.disconnect(); bp.disconnect(); lp.disconnect(); env.disconnect(); } catch (_) {}
    };
    src.start(now, offset);
    src.stop(now + dur + 0.02);
  }

  checkBeatAndTrigger(beat, prevVal, profile, px, py, pz, speedNorm, pitchScale = 1.0) {
    if (!beat) return -1;
    const amp = Math.max(0, Math.min(1.4, Number(beat.amp) || 0));
    if (amp < 0.12) return -1;

    const TWO_PI = Math.PI * 2;
    const modPhase = (((Number(beat.phase) || 0) - 0.35) % TWO_PI + TWO_PI) % TWO_PI;
    if (prevVal >= 0 && modPhase < prevVal && prevVal - modPhase > Math.PI) {
      const dist = Math.max(2.0, Math.hypot(beat.x - px, beat.y - py, beat.z - pz));
      const distAtten = 1 / (1 + Math.max(0, dist - 5.0) * 0.036);
      const intensity = Math.min(1.15, 0.38 + amp * 0.65);
      this.triggerStroke(profile, intensity, distAtten, speedNorm, pitchScale);
    }
    return modPhase;
  }

  update(heli) {
    if (!this.ctx || !heli || heli.isHeliModel) {
      this.reset();
      return;
    }
    const profile = BIRD_PROFILES[heli.heliModel];
    if (!profile || heli.grounded || heli.crashed) {
      this.prevModPhase = -1;
      this.prevCompPhases = [];
      return;
    }
    if (this.lastModel !== heli.heliModel) {
      this.lastModel = heli.heliModel;
      this.prevModPhase = -1;
      this.prevCompPhases = [];
    }

    const px = heli.pilotPos?.x ?? 0;
    const py = heli.pilotPos?.y ?? 1.85;
    const pz = heli.pilotPos?.z ?? 2.0;
    const speedNorm = Math.min(1.0, (heli.airspeed || 0) / 18.0);

    if (heli.wingBeat && !heli.hold) {
      this.prevModPhase = this.checkBeatAndTrigger(
        { ...heli.wingBeat, x: heli.x, y: heli.y, z: heli.z },
        this.prevModPhase,
        profile,
        px, py, pz,
        speedNorm,
        1.0
      );
    } else {
      this.prevModPhase = -1;
    }

    const comps = Array.isArray(heli.companionBeats) ? heli.companionBeats : [];
    for (let i = 0; i < comps.length; i++) {
      const cb = comps[i];
      const pitchScale = 1.0 / Math.max(0.82, Math.min(1.15, Number(cb.scale) || 1.0));
      this.prevCompPhases[i] = this.checkBeatAndTrigger(
        cb,
        this.prevCompPhases[i] ?? -1,
        profile,
        px, py, pz,
        speedNorm,
        pitchScale
      );
    }
    if (this.prevCompPhases.length > comps.length) {
      this.prevCompPhases.length = comps.length;
    }
  }
}
