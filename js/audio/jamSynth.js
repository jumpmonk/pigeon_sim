import { GrandPiano } from './grandPiano.js';

export class JamSynth {
  constructor(ctx, destination, fftAnalyzer) {
    this.ctx = ctx;
    this.fft = fftAnalyzer;
    this.panner = ctx.createStereoPanner();
    this.panner.connect(destination);
    this.piano = new GrandPiano(ctx, this.panner);

    // Left-hand bass cursor (C2=36 .. G3=55)
    this.bassMidi = 48;
    this.lastBassTime = 0;

    // Right-hand melody cursor (C4=60 .. C6=84)
    this.melodyMidi = 72;
    this.lastMelodyTime = 0;

    // Chordal pad & cluster timers
    this.prevColZone = 0;
    this.lastPadTime = 0;
    this.lastClusterTime = 0;
  }

  // Pulls any target MIDI note onto the nearest pitch class detected in the live audio FFT
  snapToLiveHarmony(targetMidi, minMidi, maxMidi, pool) {
    const clamped = Math.max(minMidi, Math.min(maxMidi, Math.round(targetMidi)));
    const oct = Math.floor(clamped / 12) * 12;
    let bestNote = clamped;
    let bestDist = Infinity;

    for (let o = -12; o <= 12; o += 12) {
      for (let i = 0; i < pool.length; i++) {
        const cand = oct + o + pool[i];
        if (cand < minMidi || cand > maxMidi) continue;
        const dist = Math.abs(cand - clamped);
        if (dist < bestDist) {
          bestDist = dist;
          bestNote = cand;
        }
      }
    }
    return bestNote;
  }

  playStrideBass(harmonic, dir, intensity, ctxTime) {
    const stepSize = intensity > 0.72 ? 4 : 2;
    const rawNext = Math.max(36, Math.min(55, this.bassMidi + dir * stepSize));
    // Anchor bass to top 3 strongest chord tones (root / 5th / 3rd)
    const bassPool = harmonic.activePitchClasses.slice(0, 3);
    this.bassMidi = this.snapToLiveHarmony(rawNext, 36, 55, bassPool);

    const vel = 0.52 + intensity * 0.34;
    this.piano.playNote(this.bassMidi, ctxTime, 1.35, Math.min(1.0, vel * 1.25));

    if (intensity > 0.58) {
      const upperTone = this.snapToLiveHarmony(this.bassMidi + 12, 48, 64, bassPool);
      this.piano.playNote(upperTone, ctxTime + 0.19, 0.85, vel * 0.75);
    }
  }

  playHarmonyPad(harmonic, colStick, ctxTime) {
    const isHigh = colStick >= 0;
    const baseOct = isHigh ? 60 : 48;
    const tones = harmonic.activePitchClasses.slice(0, 4);
    const vel = 0.28 + Math.abs(colStick) * 0.28;

    tones.forEach((pc, idx) => {
      const midi = baseOct + pc + (idx === 3 ? 12 : 0);
      this.piano.playNote(midi, ctxTime + idx * 0.018, 2.1, Math.min(0.95, vel * 1.35));
    });
  }

  playMelodyStep(harmonic, dir, intensity, ctxTime) {
    const leap = intensity > 0.78 ? 5 : intensity > 0.48 ? 3 : 2;
    const rawNext = this.melodyMidi + dir * leap;
    this.melodyMidi = this.snapToLiveHarmony(rawNext, 60, 84, harmonic.activePitchClasses);

    const vel = 0.44 + intensity * 0.36;
    if (intensity > 0.48) {
      // Subtle chromatic approach note into the magnetically snapped target
      this.piano.playNote(this.melodyMidi - dir, ctxTime, 0.1, vel * 0.68);
      this.piano.playNote(this.melodyMidi, ctxTime + 0.032, 1.45, Math.min(1.0, vel * 1.25));
    } else {
      this.piano.playNote(this.melodyMidi, ctxTime, 1.45, Math.min(1.0, vel * 1.25));
    }
  }

  playHarmonicCluster(harmonic, pitchStick, ctxTime) {
    const vel = 0.36 + Math.abs(pitchStick) * 0.30;
    const anchor = pitchStick < 0
      ? Math.min(82, this.melodyMidi + 2)
      : Math.max(58, this.melodyMidi - 5);

    const snapped = this.snapToLiveHarmony(anchor, 58, 82, harmonic.activePitchClasses);
    const secondTone = this.snapToLiveHarmony(snapped + 3, 58, 84, harmonic.activePitchClasses);
    Array.of(snapped, snapped + 1, secondTone).forEach((m) => {
      this.piano.playNote(m, ctxTime, 1.25, Math.min(0.95, vel * 1.25));
    });
  }

  update(heli, sticks) {
    const now = performance.now();
    const ctxTime = this.ctx.currentTime;
    const harmonic = this.fft.update();

    this.panner.pan.setTargetAtTime(Math.max(-0.65, Math.min(0.65, sticks.roll * 0.55)), ctxTime, 0.06);

    // 1. Left Stick Rudder -> Stride Bass locked to track's active harmony
    const rudderMag = Math.abs(sticks.yaw);
    if (rudderMag > 0.14) {
      const strideInterval = Math.max(150, 410 - rudderMag * 240);
      if (now - this.lastBassTime >= strideInterval) {
        this.lastBassTime = now;
        this.playStrideBass(harmonic, Math.sign(sticks.yaw), rudderMag, ctxTime);
      }
    }

    // 2. Left Stick Collective -> Steinway Chordal Pads from live FFT spectrum
    const colMag = Math.abs(sticks.col);
    const colZone = colMag < 0.16 ? 0 : Math.round(sticks.col * 3);
    if (colZone !== 0 && (colZone !== this.prevColZone || now - this.lastPadTime >= 900)) {
      this.prevColZone = colZone;
      this.lastPadTime = now;
      this.playHarmonyPad(harmonic, sticks.col, ctxTime);
    } else if (colZone === 0) {
      this.prevColZone = 0;
    }

    // 3. Right Stick Aileron -> Steinway Melody with Dynamic Harmonic Magnet
    const ailMag = Math.abs(sticks.roll);
    if (ailMag > 0.14) {
      const melInterval = Math.max(115, 350 - ailMag * 220);
      if (now - this.lastMelodyTime >= melInterval) {
        this.lastMelodyTime = now;
        this.playMelodyStep(harmonic, Math.sign(sticks.roll), ailMag, ctxTime);
      }
    }

    // 4. Right Stick Elevator -> Harmonic Accent Clusters
    const elevMag = Math.abs(sticks.pitch);
    if (elevMag > 0.22) {
      const clustInterval = Math.max(200, 480 - elevMag * 260);
      if (now - this.lastClusterTime >= clustInterval) {
        this.lastClusterTime = now;
        this.playHarmonicCluster(harmonic, sticks.pitch, ctxTime);
      }
    }
  }
}
