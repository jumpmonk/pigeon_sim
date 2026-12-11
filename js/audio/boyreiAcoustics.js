const KORA_SCALE = Array.of(0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24);
const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class BoyreiKoraAcoustics {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.rootMidi = 60;
    this.lastPluckTime = 0;
    this.lastGlissTime = 0;
    this.stringIdx = 0;
    this.prevPitch = 0;
    this.dryOut = destination;

    this.wallDelay = ctx.createDelay(1.0);
    this.wallDelay.delayTime.value = 0.28;
    this.wallFeedback = ctx.createGain();
    this.wallFeedback.gain.value = 0.34;
    this.wallFilter = ctx.createBiquadFilter();
    this.wallFilter.type = 'bandpass';
    this.wallFilter.frequency.value = 1150;
    this.wallFilter.Q.value = 1.1;
    this.wallWet = ctx.createGain();
    this.wallWet.gain.value = 0.08;

    this.wallDelay.connect(this.wallFilter);
    this.wallFilter.connect(this.wallFeedback);
    this.wallFeedback.connect(this.wallDelay);
    this.wallFilter.connect(this.wallWet);
    this.wallWet.connect(destination);
  }

  pluckString(midi, startTime, velocity = 0.14) {
    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const freq = midiToFreq(midi);

    osc.type = 'triangle';
    harm.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    harm.frequency.setValueAtTime(freq * 2, startTime);

    const harmGain = this.ctx.createGain();
    harmGain.gain.setValueAtTime(0.28, startTime);
    harmGain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.14);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 5.5, startTime);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.4, startTime + 0.55);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(velocity, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.65);

    osc.connect(filter);
    harm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.dryOut);
    gain.connect(this.wallDelay);

    osc.start(startTime);
    harm.start(startTime);
    osc.stop(startTime + 0.7);
    harm.stop(startTime + 0.7);
  }

  triggerGlissando(ascending, inverted, intensity = 1) {
    const now = this.ctx.currentTime;
    const octaveShift = inverted ? 12 : 0;
    const startIdx = ascending ? 1 : KORA_SCALE.length - 2;
    const dir = ascending ? 1 : -1;
    for (let i = 0; i < 5; i++) {
      const idx = Math.max(0, Math.min(KORA_SCALE.length - 1, startIdx + i * dir));
      this.pluckString(this.rootMidi + KORA_SCALE.at(idx) + octaveShift, now + i * 0.036, Math.min(0.16, 0.08 + intensity * 0.07));
    }
  }

  update(heli, sticks, regionId = 'gorge') {
    const now = performance.now();
    const ctxTime = this.ctx.currentTime;
    const speedMph = heli.airspeed * 2.23694;
    const aglFt = heli.agl * 3.28084;

    const proximity = Math.max(0, 1 - Math.min(1, aglFt / 45));
    this.wallDelay.delayTime.setTargetAtTime(regionId === 'sahel' ? 0.24 : 0.32, ctxTime, 0.12);
    this.wallWet.gain.setTargetAtTime(0.05 + proximity * 0.42, ctxTime, 0.08);
    this.wallFeedback.gain.setTargetAtTime(0.24 + proximity * 0.32, ctxTime, 0.1);

    const pitchDelta = sticks.pitch - this.prevPitch;
    this.prevPitch = sticks.pitch;
    if (Math.abs(pitchDelta) > 0.32 && now - this.lastGlissTime > 260) {
      this.lastGlissTime = now;
      this.triggerGlissando(pitchDelta > 0, !heli.upright, Math.abs(pitchDelta));
      return;
    }

    if (speedMph > 22) {
      const speedNorm = Math.min(1, (speedMph - 22) / 55);
      const intervalMs = Math.max(85, 290 - speedNorm * 195);
      if (now - this.lastPluckTime >= intervalMs) {
        this.lastPluckTime = now;
        this.stringIdx = (this.stringIdx + (heli.vy >= -0.5 ? 1 : -1) + KORA_SCALE.length) % KORA_SCALE.length;
        const midi = this.rootMidi + KORA_SCALE.at(this.stringIdx) + (heli.upright ? 0 : 12);
        this.pluckString(midi, ctxTime, 0.06 + speedNorm * 0.09);
      }
    }
  }
}
