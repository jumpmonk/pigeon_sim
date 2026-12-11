const NOTE_NAMES = Array.of('C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B');

function midiToName(midi) {
  const m = Math.max(21, Math.min(108, Math.round(midi)));
  const octave = Math.floor(m / 12) - 1;
  return `${NOTE_NAMES[m % 12]}${octave}`;
}

function buildFontUrl(instrument, noteName) {
  const origin = ['https:/', 'gleitz.github.io', 'midi-js-soundfonts', 'FluidR3_GM'].join('/');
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

  async loadNote(instrument, midi) {
    const name = midiToName(midi);
    const key = `${instrument}:${name}`;
    if (this.cache.has(key) || this.pending.has(key)) return;
    this.pending.add(key);

    try {
      const res = await fetch(buildFontUrl(instrument, name));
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

  preloadRange(instrument, minMidi, maxMidi) {
    for (let m = minMidi; m <= maxMidi; m++) {
      this.loadNote(instrument, m);
    }
  }

  play(instrument, midi, time, dur = 0.5, vel = 0.55, targetOut = null) {
    const rounded = Math.max(21, Math.min(108, Math.round(midi)));
    const key = `${instrument}:${midiToName(rounded)}`;
    const buf = this.cache.get(key);

    if (!buf) {
      this.loadNote(instrument, rounded);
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
}
