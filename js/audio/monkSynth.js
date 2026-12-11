import { GrandPiano } from './grandPiano.js';
import { FORM_BARS } from './monkForm.js';

const BPM = 80;
const BEAT_MS = (60 / BPM) * 1000;

export class MonkSynth {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.panner = ctx.createStereoPanner();
    this.panner.connect(destination);
    this.piano = new GrandPiano(ctx, this.panner);

    this.barIdx = 0;
    this.beatIdx = 0;
    this.lastBeatTime = 0;

    this.strideMidi = 46;
    this.lastStrideTime = 0;

    this.melodyMidi = 70;
    this.lastMelodyTime = 0;

    this.prevColZone = 0;
    this.lastPadTime = 0;
    this.lastClusterTime = 0;
  }

  nearestInPool(target, pool, minMidi, maxMidi) {
    let best = pool[0];
    let bestDist = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const d = Math.abs(pool[i] - target);
      if (d < bestDist) {
        bestDist = d;
        best = pool[i];
      }
    }
    return Math.max(minMidi, Math.min(maxMidi, best));
  }

  quantizeMelody(targetMidi, bar) {
    const clamped = Math.max(60, Math.min(84, Math.round(targetMidi)));
    const oct = Math.floor(clamped / 12) * 12;
    let bestNote = clamped;
    let bestDiff = Infinity;
    for (let o = -12; o <= 12; o += 12) {
      for (let i = 0; i < bar.scale.length; i++) {
        const cand = oct + o + bar.scale[i];
        if (cand < 60 || cand > 84) continue;
        const diff = Math.abs(cand - clamped);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestNote = cand;
        }
      }
    }
    return bestNote;
  }

  playStrideStep(bar, dir, intensity, ctxTime) {
    const stepSize = intensity > 0.72 ? 4 : 2;
    const rawTarget = this.strideMidi + dir * stepSize;
    const bounded = Math.max(36, Math.min(55, rawTarget));
    this.strideMidi = this.nearestInPool(bounded, bar.bass, 36, 55);

    const vel = 0.42 + intensity * 0.30;
    this.piano.playNote(this.strideMidi, ctxTime, 1.35, Math.min(1.0, vel * 1.35), this.panner);

    if (intensity > 0.58) {
      const inner = bar.padLo[1] || (this.strideMidi + 10);
      this.piano.playNote(inner, ctxTime + 0.19, 0.85, vel * 0.78, this.panner);
    }
  }

  playChordPad(bar, colStick, ctxTime) {
    const voicing = colStick >= 0 ? bar.padHi : bar.padLo;
    const vel = 0.22 + Math.abs(colStick) * 0.24;
    voicing.forEach((midi, idx) => {
      this.piano.playNote(midi, ctxTime + idx * 0.018, 2.2, Math.min(0.95, vel * 1.45), this.panner);
    });
  }

  playMonkMelody(bar, dir, intensity, ctxTime) {
    const leap = intensity > 0.78 ? 6 : intensity > 0.48 ? 3 : 2;
    this.melodyMidi = this.quantizeMelody(this.melodyMidi + dir * leap, bar);

    const vel = 0.36 + intensity * 0.32;
    if (intensity > 0.45) {
      this.piano.playNote(this.melodyMidi - 1, ctxTime, 0.09, vel * 0.72, this.panner);
      this.piano.playNote(this.melodyMidi, ctxTime + 0.032, 1.5, Math.min(1.0, vel * 1.35), this.panner);
    } else {
      this.piano.playNote(this.melodyMidi, ctxTime, 1.5, Math.min(1.0, vel * 1.35), this.panner);
    }
  }

  playMonkCluster(pitchStick, ctxTime) {
    const vel = 0.30 + Math.abs(pitchStick) * 0.28;
    const anchor = pitchStick < 0
      ? Math.min(82, this.melodyMidi + 2)
      : Math.max(58, this.melodyMidi - 5);

    Array.of(anchor, anchor + 1, anchor + 6).forEach((m) => {
      this.piano.playNote(m, ctxTime, 1.3, Math.min(0.95, vel * 1.35), this.panner);
    });
  }

  update(heli, sticks) {
    const now = performance.now();
    const ctxTime = this.ctx.currentTime;
    this.panner.pan.setTargetAtTime(Math.max(-0.65, Math.min(0.65, sticks.roll * 0.55)), ctxTime, 0.06);

    if (now - this.lastBeatTime >= BEAT_MS) {
      this.lastBeatTime = now;
      this.beatIdx = (this.beatIdx + 1) % 4;
      if (this.beatIdx === 0) {
        this.barIdx = (this.barIdx + 1) % FORM_BARS.length;
      }
    }

    const bar = FORM_BARS[this.barIdx];

    const rudderMag = Math.abs(sticks.yaw);
    if (rudderMag > 0.14) {
      const strideInterval = Math.max(155, 420 - rudderMag * 250);
      if (now - this.lastStrideTime >= strideInterval) {
        this.lastStrideTime = now;
        this.playStrideStep(bar, Math.sign(sticks.yaw), rudderMag, ctxTime);
      }
    }

    const colMag = Math.abs(sticks.col);
    const colZone = colMag < 0.16 ? 0 : Math.round(sticks.col * 3);
    if (colZone !== 0 && (colZone !== this.prevColZone || now - this.lastPadTime >= BEAT_MS * 2)) {
      this.prevColZone = colZone;
      this.lastPadTime = now;
      this.playChordPad(bar, sticks.col, ctxTime);
    } else if (colZone === 0) {
      this.prevColZone = 0;
    }

    const ailMag = Math.abs(sticks.roll);
    if (ailMag > 0.14) {
      const melInterval = Math.max(120, 360 - ailMag * 230);
      if (now - this.lastMelodyTime >= melInterval) {
        this.lastMelodyTime = now;
        this.playMonkMelody(bar, Math.sign(sticks.roll), ailMag, ctxTime);
      }
    }

    const elevMag = Math.abs(sticks.pitch);
    if (elevMag > 0.22) {
      const clustInterval = Math.max(210, 520 - elevMag * 290);
      if (now - this.lastClusterTime >= clustInterval) {
        this.lastClusterTime = now;
        this.playMonkCluster(sticks.pitch, ctxTime);
      }
    }
  }
}
