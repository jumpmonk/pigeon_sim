const NOTE_NAMES = Array.of('C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B');

function midiToName(midi) {
  const m = Math.max(21, Math.min(108, Math.round(midi)));
  const octave = Math.floor(m / 12) - 1;
  return `${NOTE_NAMES[m % 12]}${octave}`;
}

function buildFontUrl(instrument, noteName, font = 'FluidR3_GM') {
  const origin = ['https:/', 'gleitz.github.io', 'midi-js-soundfonts', font].join('/');
  return `${origin}/${instrument}-mp3/${noteName}.mp3`;
}

export class SampleBank {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.cache = new Map();
    this.pending = new Set();
    this.loadedCount = 0;

    this.reverb = this.createRoomReverb(1.5, 2.4);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.26;
    this.reverbSend.connect(this.reverb);
    this.reverb.connect(destination);
    this.dryOut = destination;
  }

  createRoomReverb(duration = 1.5, decay = 2.4) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.42;
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = impulse;
    return conv;
  }

  async loadNote(instrument, midi, font = 'FluidR3_GM') {
    const name = midiToName(midi);
    const key = `${font}:${instrument}:${name}`;
    if (this.cache.has(key) || this.pending.has(key)) return;
    this.pending.add(key);

    try {
      const res = await fetch(buildFontUrl(instrument, name, font));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const arr = await res.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(arr);
      this.cache.set(key, buf);
      this.loadedCount++;
      if (this.loadedCount === 1 || this.loadedCount % 25 === 0) {
        console.log(`[SampleBank] Loaded ${this.loadedCount} real instrument samples (${instrument})`);
      }
    } catch (_) {
      // Fallback synth handles offline/unloaded notes
    } finally {
      this.pending.delete(key);
    }
  }

  preloadRange(instrument, minMidi, maxMidi, font = 'FluidR3_GM') {
    for (let m = minMidi; m <= maxMidi; m++) {
      this.loadNote(instrument, m, font);
    }
  }

  play(instrument, midi, time, dur = 0.5, vel = 0.55, targetOut = null, font = 'FluidR3_GM') {
    const rounded = Math.max(21, Math.min(108, Math.round(midi)));
    const key = `${font}:${instrument}:${midiToName(rounded)}`;
    const buf = this.cache.get(key);

    if (!buf) {
      this.loadNote(instrument, rounded, font);
      return false;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const gain = this.ctx.createGain();
    const out = targetOut || this.dryOut;
    const release = 0.32;

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vel, time + 0.01);
    gain.gain.setValueAtTime(vel, time + Math.max(0.05, dur));
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur + release);

    src.connect(gain);
    gain.connect(out);
    gain.connect(this.reverbSend);

    src.onended = () => {
      try { src.disconnect(); gain.disconnect(); } catch (_) {}
    };

    // Trim ~32ms MP3 encoder padding so attacks hit cleanly on the beat
    const offset = buf.duration > 0.1 ? 0.032 : 0;
    src.start(time, offset);
    src.stop(time + dur + release + 0.04);
    return true;
  }

  playExpressiveSax(midi, time, dur = 0.5, vel = 0.55, targetOut = null, opts = {}) {
    const rounded = Math.max(21, Math.min(108, Math.round(midi)));
    const font = opts.font || 'MusyngKite';
    const key = `${font}:tenor_sax:${midiToName(rounded)}`;
    const buf = this.cache.get(key);

    if (!buf) {
      this.loadNote('tenor_sax', rounded, font);
      return false;
    }

    const t0 = Math.max(this.ctx.currentTime, time);
    const legato = Boolean(opts.legato);
    const vibratoDepth = Number(opts.vibrato) || 0;
    const brightness = Math.max(0.25, Math.min(1.0, Number(opts.brightness) ?? 0.65));

    // Variable ADSR parameters per note articulation
    const attack = Math.max(0.008, Number(opts.attack) || (legato ? 0.034 : 0.015));
    const decay = Math.max(0.02, Number(opts.decay) || (dur > 0.45 ? 0.14 : 0.075));
    const sustain = Math.max(0.45, Math.min(1.25, Number(opts.sustain) || (dur > 0.45 ? 1.12 : 0.86)));
    const release = Math.max(0.06, Number(opts.release) || (dur > 0.45 ? 0.38 : 0.14));

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    // Expressive pitch contour: human scoop up into note + subtle fall-off on held release
    const scoopCents = Number(opts.scoopCents) || 0;
    const fallCents = Number(opts.fallCents) || 0;
    const baseDetune = (Math.random() - 0.5) * 6; // subtle organic tuning drift (±3 cents)
    if (scoopCents !== 0) {
      src.detune.setValueAtTime(baseDetune + scoopCents, t0);
      src.detune.exponentialRampToValueAtTime(baseDetune || 0.1, t0 + Math.min(0.085, dur * 0.35));
    } else {
      src.detune.setValueAtTime(baseDetune, t0);
    }
    if (fallCents !== 0 && dur > 0.35) {
      src.detune.setValueAtTime(baseDetune, t0 + dur * 0.82);
      src.detune.linearRampToValueAtTime(baseDetune - Math.abs(fallCents), t0 + dur + release * 0.7);
    }

    // Gentle delayed vibrato on held notes (4.8..5.5 Hz, blooming naturally)
    let vibOsc = null;
    let vibGain = null;
    if (vibratoDepth > 0 && dur > 0.30) {
      vibOsc = this.ctx.createOscillator();
      vibGain = this.ctx.createGain();
      vibOsc.type = 'sine';
      vibOsc.frequency.setValueAtTime(4.8 + Math.random() * 0.7, t0);
      vibGain.gain.setValueAtTime(0, t0);
      vibGain.gain.linearRampToValueAtTime(0, t0 + 0.16);
      vibGain.gain.linearRampToValueAtTime(vibratoDepth, t0 + Math.min(dur, 0.46));
      vibOsc.connect(vibGain);
      vibGain.connect(src.detune);
      vibOsc.start(t0);
    }

    // Big tenor chest resonance (310 Hz low-mid warmth + 820 Hz horn body)
    const bodyWarmth = this.ctx.createBiquadFilter();
    bodyWarmth.type = 'peaking';
    bodyWarmth.frequency.setValueAtTime(310, t0);
    bodyWarmth.Q.setValueAtTime(1.05, t0);
    bodyWarmth.gain.setValueAtTime(5.5, t0);

    // Warm subtone-to-bright reed filter driven by flight energy & phrase contour
    const toneFilter = this.ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    const startCut = 1100 + brightness * 2500;
    const peakCut = 1550 + brightness * 3600;
    toneFilter.frequency.setValueAtTime(startCut, t0);
    toneFilter.frequency.linearRampToValueAtTime(peakCut, t0 + Math.min(0.30, dur * 0.58));
    toneFilter.Q.setValueAtTime(0.85, t0);

    const gain = this.ctx.createGain();
    const out = targetOut || this.dryOut;
    const peakEnd = t0 + attack;
    const decayEnd = Math.min(t0 + dur, peakEnd + decay);
    const noteEnd = Math.max(decayEnd + 0.015, t0 + dur);

    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(vel, peakEnd);
    gain.gain.linearRampToValueAtTime(vel * sustain, decayEnd);
    gain.gain.setValueAtTime(vel * sustain * 0.94, noteEnd);
    gain.gain.exponentialRampToValueAtTime(0.001, noteEnd + release);

    const verbSend = this.ctx.createGain();
    verbSend.gain.setValueAtTime(0.45, t0);

    src.connect(bodyWarmth);
    bodyWarmth.connect(toneFilter);
    toneFilter.connect(gain);
    gain.connect(out);
    gain.connect(verbSend);
    verbSend.connect(this.reverb);

    src.onended = () => {
      try {
        if (vibOsc) { vibOsc.stop(); vibOsc.disconnect(); vibGain.disconnect(); }
        src.disconnect(); bodyWarmth.disconnect(); toneFilter.disconnect(); gain.disconnect(); verbSend.disconnect();
      } catch (_) {}
    };

    const offset = buf.duration > 0.22 ? (legato ? 0.088 : 0.032) : 0;
    src.start(t0, offset);
    src.stop(noteEnd + release + 0.04);

    return (cutTime = this.ctx.currentTime) => {
      try {
        const tCut = Math.max(t0, cutTime);
        gain.gain.cancelScheduledValues(tCut);
        gain.gain.setTargetAtTime(0.0001, tCut, 0.012);
        src.stop(tCut + 0.045);
      } catch (_) {}
    };
  }
}
