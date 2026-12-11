import { GrandPiano } from './grandPiano.js';
import { SampleBank } from './sampleBank.js';
import { MINGUS_BARS, COUNTER_LINE, CLAP_STEPS_6_4 } from './mingusForm.js';

// Dotted-quarter = 86 BPM -> quarter note = 129 BPM in 6/4
const QUARTER_MS = (60 / 129) * 1000;
const QUARTER_SEC = QUARTER_MS / 1000;

export class MingusSynth {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.panner = ctx.createStereoPanner();
    this.panner.connect(destination);

    this.piano = new GrandPiano(ctx, this.panner);
    this.samples = new SampleBank(ctx, this.panner);
    this.clapBuf = this.createClapBuffer();
    this.rideBuf = this.createRideBuffer();

    this.barIdx = 0;
    this.beatInBar = 0; // 0..5 (6/4 meter: 1-2-3-4-5-6)
    this.lastBeatTime = 0;

    // Left-hand bass cursor (F1=29 to F3=53)
    this.bassMidi = 41;
    this.lastBassTime = 0;

    // Right-hand melody cursor (F3=53 to F6=89)
    this.melodyMidi = 65;
    this.lastMelodyTime = 0;

    // Collective chordal pad state
    this.prevColZone = 0;
    this.lastPadTime = 0;

    // Elevator cluster state
    this.lastClusterTime = 0;

    this.samples.preloadRange('acoustic_bass', 29, 55);
  }

  createClapBuffer() {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * 0.17);
    const buf = this.ctx.createBuffer(1, len, rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / rate;
      const burst = (t < 0.011 || (t > 0.018 && t < 0.030)) ? 1.0 : Math.exp(-(t - 0.030) * 28);
      data[i] = (Math.random() * 2 - 1) * burst;
    }
    return buf;
  }

  createRideBuffer() {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * 0.35);
    const buf = this.ctx.createBuffer(1, len, rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.6);
    }
    return buf;
  }

  playHandclap(time, accent = 1.0) {
    const t0 = Math.max(this.ctx.currentTime, time);
    const src = this.ctx.createBufferSource();
    src.buffer = this.clapBuf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t0);
    bp.Q.setValueAtTime(1.0, t0);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.36 * accent, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.panner);
    gain.connect(this.piano.reverbSend);

    src.onended = () => { try { src.disconnect(); bp.disconnect(); gain.disconnect(); } catch (_) {} };
    src.start(t0);
    src.stop(t0 + 0.17);
  }

  playWaltzRide(time, accent = 1.0) {
    const t0 = Math.max(this.ctx.currentTime, time);
    const src = this.ctx.createBufferSource();
    src.buffer = this.rideBuf;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6200, t0);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045 * accent, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.panner);

    src.onended = () => { try { src.disconnect(); hp.disconnect(); gain.disconnect(); } catch (_) {} };
    src.start(t0);
    src.stop(t0 + 0.30);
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
    const clamped = Math.max(53, Math.min(89, Math.round(targetMidi)));
    const oct = Math.floor(clamped / 12) * 12;
    let bestNote = clamped;
    let bestDiff = Infinity;
    for (let o = -12; o <= 12; o += 12) {
      for (let i = 0; i < bar.scale.length; i++) {
        const cand = oct + o + bar.scale[i];
        if (cand < 53 || cand > 89) continue;
        const diff = Math.abs(cand - clamped);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestNote = cand;
        }
      }
    }
    return bestNote;
  }

  playBassStep(bar, dir, intensity, ctxTime) {
    const stepSize = intensity > 0.72 ? 4 : 2;
    const bounded = Math.max(29, Math.min(53, this.bassMidi + dir * stepSize));
    this.bassMidi = this.nearestInPool(bounded, bar.riff, 29, 53);

    const vel = 0.65 + intensity * 0.35;
    if (!this.samples.play('acoustic_bass', this.bassMidi, ctxTime, 1.15, vel, this.panner)) {
      this.piano.playNote(this.bassMidi, ctxTime, 1.15, vel);
    }
    this.piano.playNote(this.bassMidi, ctxTime, 1.15, vel * 0.6);

    if (intensity > 0.55) {
      const answer = bar.fifth || (this.bassMidi + 7);
      this.piano.playNote(answer, ctxTime + QUARTER_SEC * 1.5, 0.7, vel * 0.65);
    }
  }

  playChordPad(bar, colStick, ctxTime) {
    const isHigh = colStick >= 0;
    const shift = isHigh ? 0 : -12;
    const vel = 0.32 + Math.abs(colStick) * 0.30;

    bar.tones.forEach((midi, idx) => {
      this.piano.playNote(midi + shift, ctxTime + idx * 0.015, 2.2, vel);
    });

    if (isHigh && this.barIdx >= 16) {
      const cNote = COUNTER_LINE[this.barIdx % COUNTER_LINE.length];
      this.piano.playNote(cNote, ctxTime + 0.04, 2.4, vel * 1.15);
    }
  }

  playGospelMelody(bar, dir, intensity, ctxTime) {
    const leap = intensity > 0.78 ? 5 : intensity > 0.48 ? 3 : 2;
    this.melodyMidi = this.quantizeMelody(this.melodyMidi + dir * leap, bar);

    const vel = 0.48 + intensity * 0.38;
    if (intensity > 0.45) {
      this.piano.playNote(this.melodyMidi - 1, ctxTime, 0.12, vel * 0.75);
      this.piano.playNote(this.melodyMidi, ctxTime + 0.032, 1.45, vel);
    } else {
      this.piano.playNote(this.melodyMidi, ctxTime, 1.45, vel);
    }
  }

  playGospelCluster(pitchStick, ctxTime) {
    const vel = 0.40 + Math.abs(pitchStick) * 0.32;
    const anchor = pitchStick < 0
      ? Math.min(84, this.melodyMidi + 3)
      : Math.max(55, this.melodyMidi - 4);

    Array.of(anchor, anchor + 2, anchor + 7).forEach((m) => {
      this.piano.playNote(m, ctxTime, 1.25, vel);
    });
    this.playHandclap(ctxTime, 1.1);
  }

  update(heli, sticks) {
    const now = performance.now();
    const ctxTime = this.ctx.currentTime;
    this.panner.pan.setTargetAtTime(Math.max(-0.65, Math.min(0.65, sticks.roll * 0.55)), ctxTime, 0.06);

    const bar = MINGUS_BARS[this.barIdx];
    const stopTime = heli.hold || Math.abs(sticks.col) < 0.12;

    // 1. Explicit 6/4 Gospel Time Feel (1-2-3-4-5-6 at dotted-quarter = 86 BPM)
    if (now - this.lastBeatTime >= QUARTER_MS) {
      this.lastBeatTime = now;
      const b = this.beatInBar;

      // Jazz waltz ride pattern: 1 . 3 4 . 6
      if (b === 0 || b === 2 || b === 3 || b === 5) {
        this.playWaltzRide(ctxTime, (b === 0 || b === 3) ? 1.2 : 0.75);
      }

      // Example 4 Handclaps on beats 1, 3, 5, 6 (1 . 3 . 5 6)
      if (CLAP_STEPS_6_4[b]) {
        const isHeavy = (b === 2 || b === 4 || b === 5);
        this.playHandclap(ctxTime, stopTime ? (isHeavy ? 1.35 : 0.95) : (isHeavy ? 0.8 : 0.45));
      }

      // Driving 2-feel root/fifth pulse on beats 1 & 4 so the 6/4 time anchor is always felt
      if (!stopTime && (b === 0 || b === 3)) {
        const anchorBass = b === 0 ? bar.root : bar.fifth;
        if (!this.samples.play('acoustic_bass', anchorBass, ctxTime, QUARTER_SEC * 2.1, 0.72, this.panner)) {
          this.piano.playNote(anchorBass, ctxTime, QUARTER_SEC * 2.0, 0.45);
        }
      } else if (stopTime && b === 0) {
        if (!this.samples.play('acoustic_bass', bar.root, ctxTime, QUARTER_SEC * 0.8, 0.85, this.panner)) {
          this.piano.playNote(bar.root, ctxTime, QUARTER_SEC * 0.8, 0.55);
        }
      }

      this.beatInBar = (b + 1) % 6;
      if (this.beatInBar === 0) {
        this.barIdx = (this.barIdx + 1) % MINGUS_BARS.length;
      }
    }

    // 2. Left Stick Rudder -> Bass Line Improvisation (Left = down, Right = up)
    const rudderMag = Math.abs(sticks.yaw);
    if (rudderMag > 0.14) {
      const strideInterval = Math.max(150, 400 - rudderMag * 230);
      if (now - this.lastBassTime >= strideInterval) {
        this.lastBassTime = now;
        this.playBassStep(bar, Math.sign(sticks.yaw), rudderMag, ctxTime);
      }
    }

    // 3. Left Stick Collective -> Gospel Chordal Pads + Counterline
    const colMag = Math.abs(sticks.col);
    const colZone = colMag < 0.16 ? 0 : Math.round(sticks.col * 3);
    if (colZone !== 0 && (colZone !== this.prevColZone || now - this.lastPadTime >= QUARTER_MS * 3)) {
      this.prevColZone = colZone;
      this.lastPadTime = now;
      this.playChordPad(bar, sticks.col, ctxTime);
    } else if (colZone === 0) {
      this.prevColZone = 0;
    }

    // 4. Right Stick Aileron -> Gospel Melody Improvisation (Left = down, Right = up)
    const ailMag = Math.abs(sticks.roll);
    if (ailMag > 0.14) {
      const melInterval = Math.max(115, 340 - ailMag * 210);
      if (now - this.lastMelodyTime >= melInterval) {
        this.lastMelodyTime = now;
        this.playGospelMelody(bar, Math.sign(sticks.roll), ailMag, ctxTime);
      }
    }

    // 5. Right Stick Elevator -> Gospel Shout Clusters
    const elevMag = Math.abs(sticks.pitch);
    if (elevMag > 0.22) {
      const clustInterval = Math.max(200, 460 - elevMag * 250);
      if (now - this.lastClusterTime >= clustInterval) {
        this.lastClusterTime = now;
        this.playGospelCluster(sticks.pitch, ctxTime);
      }
    }
  }
}
