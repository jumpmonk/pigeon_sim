import { PhysicalModels } from './physicalModels.js';

const SCALE_INTERVALS = Array.of(0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24);

export class KoraSynth {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.rootMidi = 60;
    this.noteIdx = 0;
    this.lastPluck = 0;
    this.lastGliss = 0;
    this.prevPitch = 0;

    this.panner = ctx.createStereoPanner();
    this.panner.connect(destination);
    this.models = new PhysicalModels(ctx, this.panner);
  }

  setScale(id) {
    this.rootMidi = id === 'jarabi' ? 65 : 60;
  }

  update(heli, sticks) {
    const now = performance.now();
    const ctxTime = this.ctx.currentTime;
    const speedMph = heli.airspeed * 2.23694;
    const aglFt = heli.agl * 3.28084;

    this.panner.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, sticks.roll * 0.85)), ctxTime, 0.05);
    const proximity = Math.max(0, 1 - Math.min(1, aglFt / 45));
    this.models.reverbSend.gain.setTargetAtTime(0.16 + proximity * 0.36, ctxTime, 0.08);

    const pitchDelta = sticks.pitch - this.prevPitch;
    this.prevPitch = sticks.pitch;
    if (Math.abs(pitchDelta) > 0.32 && now - this.lastGliss > 240) {
      this.lastGliss = now;
      const octave = heli.upright ? 0 : 12;
      const dir = pitchDelta > 0 ? 1 : -1;
      const start = dir > 0 ? 1 : SCALE_INTERVALS.length - 2;
      for (let i = 0; i < 5; i++) {
        const idx = Math.max(0, Math.min(SCALE_INTERVALS.length - 1, start + i * dir));
        this.models.playKoraString(this.rootMidi + SCALE_INTERVALS[idx] + octave, ctxTime + i * 0.035, 0.95, 0.26, this.panner);
      }
      return;
    }

    const energy = Math.max(speedMph / 65, Math.hypot(sticks.yaw, sticks.roll) * 0.85);
    if (energy > 0.25 && !heli.grounded) {
      const intervalMs = Math.max(85, 270 - Math.min(1, energy) * 180);
      if (now - this.lastPluck >= intervalMs) {
        this.lastPluck = now;
        const step = heli.vy >= -0.5 ? 1 : -1;
        this.noteIdx = (this.noteIdx + step + SCALE_INTERVALS.length) % SCALE_INTERVALS.length;
        const octave = heli.upright ? 0 : 12;
        this.models.playKoraString(this.rootMidi + SCALE_INTERVALS[this.noteIdx] + octave, ctxTime, 0.85, 0.18 + Math.min(0.14, energy * 0.12), this.panner);
      }
    }
  }
}
