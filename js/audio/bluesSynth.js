import { PhysicalModels } from './physicalModels.js';

const PROGRESSION = [
  { chord: 'Eb7',    root: 39, tones: Array.of(55, 61, 63, 67), scale: Array.of(0, 3, 4, 5, 6, 7, 10, 12) },
  { chord: 'Eb7',    root: 39, tones: Array.of(55, 61, 63, 67), scale: Array.of(0, 3, 4, 5, 6, 7, 10, 12) },
  { chord: 'Eb7',    root: 39, tones: Array.of(55, 61, 63, 67), scale: Array.of(0, 3, 4, 5, 6, 7, 10, 12) },
  { chord: 'Eb7',    root: 39, tones: Array.of(55, 61, 63, 67), scale: Array.of(0, 3, 4, 5, 6, 7, 10, 12) },
  { chord: 'Ab7',    root: 44, tones: Array.of(54, 60, 63, 68), scale: Array.of(0, 3, 5, 6, 7, 10, 12) },
  { chord: 'Ab7',    root: 44, tones: Array.of(54, 60, 63, 68), scale: Array.of(0, 3, 5, 6, 7, 10, 12) },
  { chord: 'Eb7',    root: 39, tones: Array.of(55, 61, 63, 67), scale: Array.of(0, 3, 4, 5, 6, 7, 10, 12) },
  { chord: 'Eb7',    root: 39, tones: Array.of(55, 61, 63, 67), scale: Array.of(0, 3, 4, 5, 6, 7, 10, 12) },
  { chord: 'G-7/C7', root: 43, tones: Array.of(53, 58, 62, 67), scale: Array.of(0, 2, 3, 5, 7, 9, 10, 12) },
  { chord: 'Bb7/Ab', root: 46, tones: Array.of(56, 62, 65, 70), scale: Array.of(0, 2, 4, 5, 7, 9, 10, 12) },
  { chord: 'Eb7/C7', root: 39, tones: Array.of(55, 61, 64, 67), scale: Array.of(0, 3, 4, 5, 6, 7, 10, 12) },
  { chord: 'B7/Bb7', root: 46, tones: Array.of(56, 62, 66, 70), scale: Array.of(0, 1, 4, 6, 7, 10, 12) }
];

const HEAD_RIFF = [
  { midi: 58, beatOffset: 0.5, dur: 0.42 },
  { midi: 61, beatOffset: 1.0, dur: 0.50 },
  { midi: 63, beatOffset: 1.5, dur: 0.42 },
  { midi: 66, beatOffset: 2.0, dur: 0.50 },
  { midi: 65, beatOffset: 2.5, dur: 0.42 },
  { midi: 63, beatOffset: 3.0, dur: 0.65 }
];

export class BluesSynth {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.barIdx = 0;
    this.beatIdx = 0;
    this.lastBeatTime = 0;
    this.lastLeadTime = 0;
    this.leadStep = 0;
    this.prevPitch = 0;
    this.lastTripletTime = 0;

    this.panner = ctx.createStereoPanner();
    this.panner.connect(destination);
    this.models = new PhysicalModels(ctx, this.panner);
    this.rideBuf = this.createRideBuffer();
  }

  createRideBuffer() {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * 0.42);
    const buf = this.ctx.createBuffer(1, len, rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4);
    }
    return buf;
  }

  playRide(time, accent = 1.0) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.rideBuf;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6000, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.042 * accent, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.34);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.panner);
    gain.connect(this.models.reverbSend);

    src.onended = () => { try { src.disconnect(); hp.disconnect(); gain.disconnect(); } catch (_) {} };
    src.start(time);
    src.stop(time + 0.36);
  }

  triggerBarRiff(bar, ctxTime, beatSec) {
    const shift = bar.root - 39;
    HEAD_RIFF.forEach((n) => {
      const swungOffset = (n.beatOffset % 1 === 0.5) ? n.beatOffset + 0.16 : n.beatOffset;
      this.models.playRhodes(n.midi + shift, ctxTime + swungOffset * beatSec, n.dur * beatSec, 0.17, this.panner);
    });
  }

  update(heli, sticks) {
    const now = performance.now();
    const ctxTime = this.ctx.currentTime;
    const speedMph = heli.airspeed * 2.23694;
    const aglFt = heli.agl * 3.28084;

    this.panner.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, sticks.roll * 0.85)), ctxTime, 0.05);
    const proximity = Math.max(0, 1 - Math.min(1, aglFt / 45));
    this.models.reverbSend.gain.setTargetAtTime(0.16 + proximity * 0.32, ctxTime, 0.08);

    const bpm = 96 + Math.min(36, speedMph * 0.75);
    const beatSec = 60 / bpm;
    const beatMs = beatSec * 1000;
    const bar = PROGRESSION[this.barIdx];

    if (!heli.grounded && now - this.lastBeatTime >= beatMs) {
      this.lastBeatTime = now;
      const walkOffsets = Array.of(0, 4, 7, 10);
      const bassNote = bar.root + walkOffsets[this.beatIdx % 4];
      this.models.playUprightBass(bassNote, ctxTime, beatSec * 0.95, 0.44, this.panner);

      const isBackbeat = this.beatIdx === 1 || this.beatIdx === 3;
      this.playRide(ctxTime, isBackbeat ? 1.15 : 0.85);
      if (isBackbeat) this.playRide(ctxTime + beatSec * 0.66, 0.65);

      if (this.beatIdx === 0) {
        if (bar.chord === 'Eb7' || bar.chord === 'Ab7') {
          this.triggerBarRiff(bar, ctxTime, beatSec);
        } else {
          bar.tones.forEach((t) => this.models.playRhodes(t, ctxTime, beatSec * 1.7, 0.14, this.panner));
        }
      } else if (this.beatIdx === 2 && Math.abs(heli.collectiveDeg) > 4) {
        const swingTime = ctxTime + beatSec * 0.66;
        bar.tones.forEach((t) => this.models.playRhodes(t, swingTime, beatSec * 0.85, 0.12, this.panner));
      }

      this.beatIdx = (this.beatIdx + 1) % 4;
      if (this.beatIdx === 0) this.barIdx = (this.barIdx + 1) % PROGRESSION.length;
    }

    // Tenor Sax base register = Eb3 (MIDI 51), +1 octave when inverted
    const pitchDelta = sticks.pitch - this.prevPitch;
    this.prevPitch = sticks.pitch;
    if (Math.abs(pitchDelta) > 0.30 && now - this.lastTripletTime > 260) {
      this.lastTripletTime = now;
      const octave = heli.upright ? 0 : 12;
      const dir = pitchDelta > 0 ? 1 : -1;
      const tripSec = beatSec / 3;
      for (let i = 0; i < 6; i++) {
        const idx = (this.leadStep + i * dir + bar.scale.length * 4) % bar.scale.length;
        const midi = 51 + bar.scale[idx] + octave;
        this.models.playTenorSax(midi, ctxTime + i * tripSec, tripSec * 1.05, 0.19, this.panner);
      }
      return;
    }

    const energy = Math.max(speedMph / 60, Math.hypot(sticks.yaw, sticks.roll) * 0.9);
    if (energy > 0.24 && !heli.grounded) {
      const eighthMs = Math.max(115, (beatMs * 0.5) - Math.min(85, energy * 70));
      if (now - this.lastLeadTime >= eighthMs) {
        this.lastLeadTime = now;
        const step = heli.vy >= -0.4 ? 1 : -1;
        this.leadStep = (this.leadStep + step + bar.scale.length) % bar.scale.length;
        const octave = heli.upright ? 0 : 12;
        const swingDelay = (this.leadStep % 2 === 1) ? (eighthMs / 1000) * 0.28 : 0;
        const midi = 51 + bar.scale[this.leadStep] + octave;
        this.models.playTenorSax(midi, ctxTime + swingDelay, (eighthMs / 1000) * 1.25, 0.14 + Math.min(0.08, energy * 0.08), this.panner);
      }
    }
  }
}
