function setSmooth(p, v, t, tc) { if (!p) return; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); }
const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class BoyreiGuitar {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.activeNodes = Array.of();
    this.baseRootMidi = 48;
    this.brightness = 1.0;
    this.gustDetune = 0;

    this.masterFilter = ctx.createBiquadFilter();
    this.masterFilter.type = 'lowpass';
    this.masterFilter.frequency.value = 3400;

    this.masterPanner = ctx.createStereoPanner();
    this.echoDelay = ctx.createDelay(1.0);
    this.echoDelay.delayTime.value = 0.24;

    this.echoFeedback = ctx.createGain();
    this.echoFeedback.gain.value = 0.28;

    const echoTone = ctx.createBiquadFilter();
    echoTone.type = 'lowpass';
    echoTone.frequency.value = 1400;

    this.echoWet = ctx.createGain();
    this.echoWet.gain.value = 0.15;

    this.echoDelay.connect(echoTone);
    echoTone.connect(this.echoFeedback);
    this.echoFeedback.connect(this.echoDelay);
    echoTone.connect(this.echoWet);

    this.busGain = ctx.createGain();
    this.busGain.gain.value = 1;

    this.masterFilter.connect(this.masterPanner);
    this.masterFilter.connect(this.echoDelay);
    this.echoWet.connect(this.busGain);
    this.masterPanner.connect(this.busGain);
    this.busGain.connect(destination);

    this.initDrone();
  }

  initDrone() {
    const now = this.ctx.currentTime;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      data[i] = (last + 0.04 * w) / 1.04;
      last = data[i];
      data[i] *= 2.5;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 380;
    this.windFilter.Q.value = 3.2;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.setValueAtTime(0.03, now);

    noise.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterPanner);
    noise.start();

    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 520;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.045, now);

    this.droneOscs = Array.of(0, 4, 7, 12).map((semi, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx === 1 || idx === 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(this.baseRootMidi + semi), now);
      osc.connect(this.droneFilter);
      osc.start();
      return { osc, baseSemitones: semi, idx };
    });

    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.masterPanner);
  }

  applyModulation(state, isDragging = false) {
    const now = this.ctx.currentTime;
    this.brightness = 0.4 + state.altitude * 2.0;
    const cutoff = 450 + Math.pow(state.altitude, 1.5) * 6200;
    setSmooth(this.masterFilter.frequency, cutoff, now, 0.05);

    const echoLevel = state.canyonEcho || 0.1;
    setSmooth(this.echoWet.gain, echoLevel, now, 0.1);
    setSmooth(this.echoFeedback.gain, 0.18 + echoLevel * 0.45, now, 0.1);

    setSmooth(this.masterPanner.pan, Math.cos(state.windAngle) * 0.85, now, 0.05);
    const rotorWobble = (state.rotorTurbulence || 0) * Math.sin(now * 14) * 16;
    this.gustDetune = (state.windSpeed - 12) * 0.35 + rotorWobble;

    setSmooth(this.droneFilter.frequency, 280 + state.altitude * 950, now, 0.08);
    const dirNorm = Math.sin(state.windAngle);
    const modalColor = dirNorm > 0.35 ? 10 : dirNorm < -0.35 ? 3 : 4;
    const rootShift = Math.round(Math.cos(state.windAngle) * 2);

    this.droneOscs.forEach(({ osc, baseSemitones, idx }) => {
      const interval = idx === 1 ? modalColor : baseSemitones;
      setSmooth(osc.frequency, midiToFreq(this.baseRootMidi + interval + rootShift), now, 0.22);
    });

    const speedRatio = Math.min(1, state.windSpeed / 42);
    setSmooth(this.windGain.gain, isDragging ? 0.05 + speedRatio * 0.1 : 0.025 + speedRatio * 0.04, now, 0.08);
    setSmooth(this.droneGain.gain, isDragging ? 0.055 + speedRatio * 0.04 : 0.04 + speedRatio * 0.02, now, 0.08);
    setSmooth(this.windFilter.frequency, 260 + state.altitude * 680, now, 0.08);
  }

  playThermalChime(midi, startTime, thermalStrength) {
    if (thermalStrength < 0.22) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi + 12), startTime);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(Math.min(0.14, thermalStrength * 0.16), startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.95);
    osc.connect(gain);
    gain.connect(this.echoDelay);
    osc.start(startTime);
    osc.stop(startTime + 1.0);
  }

  pluck(midi, startTime, durationSec) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const freq = midiToFreq(midi);

    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq, startTime);
    osc1.detune.setValueAtTime(this.gustDetune, startTime);
    osc2.detune.setValueAtTime(-this.gustDetune * 0.6, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 5 * this.brightness, startTime);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.3, startTime + durationSec);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(0.22, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec + 0.15);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterFilter);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + durationSec + 0.2);
    osc2.stop(startTime + durationSec + 0.2);
    this.activeNodes.push(osc1, osc2, gain);
  }

  scheduleNote(note, song, startTime, eighthSec, windSpeedMph = 12, thermalStrength = 0) {
    const capo = song.capo || 0;
    const baseMidi = song.openMidi[note.s] + note.f + capo;
    const dur = note.d * eighthSec;

    if (thermalStrength > 0.25 && (note.s >= 5 || note.d >= 2)) {
      this.playThermalChime(baseMidi, startTime, thermalStrength);
    }

    const gustEmbellish = note.m === undefined && note.s <= 2 && note.d >= 2 && windSpeedMph > 22;
    if (note.m !== undefined || gustEmbellish) {
      const upperFret = note.m !== undefined ? note.m : note.f + 2;
      const mordentMidi = song.openMidi[note.s] + upperFret + capo;
      const grace = eighthSec * 0.22;
      this.pluck(baseMidi, startTime, grace);
      this.pluck(mordentMidi, startTime + grace, grace);
      this.pluck(baseMidi, startTime + grace * 2, dur - grace * 2);
    } else {
      this.pluck(baseMidi, startTime, dur);
    }
  }

  stopAll() {
    this.activeNodes.forEach((n) => {
      try { if (typeof n.stop === 'function') n.stop(); n.disconnect(); } catch (_) {}
    });
    this.activeNodes = Array.of();
  }
}
