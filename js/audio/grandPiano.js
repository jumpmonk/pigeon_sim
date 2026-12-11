const NOTE_NAMES = Array.of('C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B');

function midiToName(midi) {
  const m = Math.max(21, Math.min(108, Math.round(midi)));
  const octave = Math.floor(m / 12) - 1;
  return `${NOTE_NAMES[m % 12]}${octave}`;
}

function buildPianoUrl(noteName) {
  const origin = ['https:/', 'gleitz.github.io', 'midi-js-soundfonts', 'FluidR3_GM'].join('/');
  return `${origin}/acoustic_grand_piano-mp3/${noteName}.mp3`;
}

export class GrandPiano {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.cache = new Map();
    this.pending = new Set();
    this.loadedCount = 0;

    this.outGain = ctx.createGain();
    this.outGain.gain.value = 1.6;
    this.outGain.connect(destination);
    this.dryOut = this.outGain;

    this.reverb = this.createHallReverb(2.2, 2.0);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.25;
    this.reverbSend.connect(this.reverb);
    this.reverb.connect(this.outGain);

    for (let m = 36; m <= 90; m++) {
      this.loadNote(m);
    }
  }

  createHallReverb(duration = 2.2, decay = 2.0) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.4;
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = impulse;
    return conv;
  }

  async loadNote(midi) {
    const name = midiToName(midi);
    if (this.cache.has(name) || this.pending.has(name)) return;
    this.pending.add(name);
    try {
      const res = await fetch(buildPianoUrl(name));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const arr = await res.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(arr);
      this.cache.set(name, buf);
      this.loadedCount++;
      if (this.loadedCount === 1 || this.loadedCount === 30) {
        console.log(`[GrandPiano] Loaded ${this.loadedCount} Steinway samples`);
      }
    } catch (_) {
      // Fallback model handles offline/uncached notes
    } finally {
      this.pending.delete(name);
    }
  }

  playFallback(midi, t0, dur, vel) {
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const totalDur = Math.max(1.8, dur + 1.4);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.frequency.setValueAtTime(freq * 2.001, t0);

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.22, t0);
    osc2Gain.gain.exponentialRampToValueAtTime(0.01, t0 + totalDur * 0.5);

    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(Math.min(3600, freq * 4.5), t0);
    lpf.frequency.exponentialRampToValueAtTime(Math.max(180, freq * 1.2), t0 + totalDur);

    const amp = Math.min(0.45, vel * 0.42);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(amp, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + totalDur);

    osc1.connect(lpf);
    osc2.connect(osc2Gain);
    osc2Gain.connect(lpf);
    lpf.connect(gain);
    gain.connect(this.dryOut);
    gain.connect(this.reverbSend);

    osc1.onended = () => {
      try { osc1.disconnect(); osc2.disconnect(); osc2Gain.disconnect(); lpf.disconnect(); gain.disconnect(); } catch (_) {}
    };

    const stopAt = t0 + totalDur + 0.05;
    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  playNote(midi, time, dur = 1.5, vel = 0.85) {
    const t0 = Math.max(this.ctx.currentTime, time);
    const clampedMidi = Math.max(24, Math.min(104, Math.round(midi)));
    const name = midiToName(clampedMidi);
    const buf = this.cache.get(name);

    if (!buf) {
      this.loadNote(clampedMidi);
      this.playFallback(clampedMidi, t0, dur, vel);
      return;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const release = 1.9;
    const gain = this.ctx.createGain();
    const level = Math.min(1.2, vel * 1.1);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(level, t0 + 0.008);
    gain.gain.setValueAtTime(level * 0.9, t0 + Math.max(0.15, dur));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + release);

    src.connect(gain);
    gain.connect(this.dryOut);
    gain.connect(this.reverbSend);

    src.onended = () => {
      try { src.disconnect(); gain.disconnect(); } catch (_) {}
    };

    const offset = buf.duration > 0.1 ? 0.032 : 0;
    src.start(t0, offset);
    src.stop(t0 + dur + release + 0.05);
  }
}
