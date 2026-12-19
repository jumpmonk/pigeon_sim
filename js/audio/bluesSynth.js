import { PhysicalModels } from './physicalModels.js';
import { SampleBank } from './sampleBank.js';
import { GrandPiano } from './grandPiano.js';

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
    this.prevCol = 0;
    this.lastTripletTime = 0;
    this.lastColGraceTime = 0;
    this.phraseNotesLeft = 5;
    this.restUntil = 0;
    this.holdSaxUntil = 0;
    this.wasSlurred = false;
    this.chokeSax = null;

    this.panner = ctx.createStereoPanner();
    this.panner.connect(destination);
    this.models = new PhysicalModels(ctx, this.panner);
    this.piano = new GrandPiano(ctx, this.panner);
    this.samples = new SampleBank(ctx, this.panner);
    this.samples.preloadRange('tenor_sax', 46, 84, 'MusyngKite');
    this.samples.preloadRange('acoustic_bass', 34, 58);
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

  playBass(midi, time, dur, vel) {
    if (!this.samples.play('acoustic_bass', midi, time, dur, Math.min(1.35, vel * 2.65), this.panner)) {
      this.models.playUprightBass(midi, time, dur, Math.min(0.85, vel * 1.45), this.panner);
    }
  }

  playComp(midi, time, dur, vel) {
    this.piano.playNote(midi, time, dur, Math.min(0.85, vel * 2.5));
  }

  playSax(midi, time, dur, vel, opts = {}) {
    if (this.chokeSax && !opts.keepPrevious) {
      this.chokeSax(time);
      this.chokeSax = null;
    }
    const sampleVel = Math.min(1.38, vel * 4.15);
    const stopHandle = this.samples.playExpressiveSax(midi, time, dur, sampleVel, this.panner, opts);
    if (stopHandle) {
      this.chokeSax = stopHandle;
    } else {
      this.models.playTenorSax(midi, time, dur, Math.min(0.42, vel * 1.45), this.panner);
    }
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
      this.playComp(n.midi + shift, ctxTime + swungOffset * beatSec, n.dur * beatSec, 0.17);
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
      this.playBass(bassNote, ctxTime, beatSec * 0.95, 0.44);

      const isBackbeat = this.beatIdx === 1 || this.beatIdx === 3;
      this.playRide(ctxTime, isBackbeat ? 1.15 : 0.85);
      if (isBackbeat) this.playRide(ctxTime + beatSec * 0.66, 0.65);

      if (this.beatIdx === 0) {
        if (bar.chord === 'Eb7' || bar.chord === 'Ab7') {
          this.triggerBarRiff(bar, ctxTime, beatSec);
        } else {
          bar.tones.forEach((t) => this.playComp(t, ctxTime, beatSec * 1.7, 0.14));
        }
      } else if (this.beatIdx === 2 && Math.abs(heli.collectiveDeg) > 4) {
        const swingTime = ctxTime + beatSec * 0.66;
        bar.tones.forEach((t) => this.playComp(t, swingTime, beatSec * 0.85, 0.12));
      }

      this.beatIdx = (this.beatIdx + 1) % 4;
      if (this.beatIdx === 0) this.barIdx = (this.barIdx + 1) % PROGRESSION.length;
    }

    // Tenor Sax base register = Eb3 (MIDI 51), +1 octave when inverted
    const energy = Math.max(speedMph / 60, Math.hypot(sticks.yaw, sticks.roll) * 0.9);
    const breathBrightness = Math.max(0.25, Math.min(1.0, 0.35 + energy * 0.45 + Math.max(0, heli.collectiveDeg) / 28));

    // Quick collective punch triggers an expressive chromatic grace-note into a held cry
    const colDelta = sticks.col - this.prevCol;
    this.prevCol = sticks.col;
    if (Math.abs(colDelta) > 0.34 && now - this.lastColGraceTime > 380 && !heli.grounded) {
      this.lastColGraceTime = now;
      const dir = colDelta > 0 ? 1 : -1;
      const leap = Math.abs(colDelta) > 0.65 ? 3 : 2;
      this.leadStep = (this.leadStep + dir * leap + bar.scale.length * 4) % bar.scale.length;
      const octave = heli.upright ? 0 : 12;
      const targetMidi = 51 + bar.scale[this.leadStep] + octave;
      const holdDur = beatSec * (1.25 + Math.min(0.85, Math.abs(colDelta)));

      this.playSax(targetMidi - dir, ctxTime, 0.058, 0.14, {
        legato: false,
        brightness: breathBrightness * 0.85,
        attack: 0.009,
        decay: 0.025,
        sustain: 0.78,
        release: 0.045
      });
      this.playSax(targetMidi, ctxTime + 0.044, holdDur, 0.18 + Math.min(0.08, Math.abs(colDelta) * 0.08), {
        legato: true,
        vibrato: 25,
        brightness: Math.min(1.0, breathBrightness + (dir > 0 ? 0.15 : -0.05)),
        attack: 0.028,
        decay: 0.16,
        sustain: 1.18,
        release: 0.38,
        scoopCents: dir > 0 ? -30 : 22,
        fallCents: 20
      });
      this.holdSaxUntil = now + holdDur * 880;
      this.restUntil = this.holdSaxUntil + beatMs * 0.65;
      this.phraseNotesLeft = 0;
      this.wasSlurred = false;
      return;
    }

    const pitchDelta = sticks.pitch - this.prevPitch;
    this.prevPitch = sticks.pitch;
    if (Math.abs(pitchDelta) > 0.30 && now - this.lastTripletTime > 420 && !heli.grounded) {
      this.lastTripletTime = now;
      this.restUntil = 0;
      const octave = heli.upright ? 0 : 12;
      const dir = pitchDelta > 0 ? 1 : -1;
      const tripSec = beatSec / 3;
      for (let i = 0; i < 6; i++) {
        const idx = (this.leadStep + i * dir + bar.scale.length * 4) % bar.scale.length;
        const midi = 51 + bar.scale[idx] + octave;
        const isFinalHold = i === 5;
        const noteDur = isFinalHold ? beatSec * 1.65 : tripSec * 1.18;
        const archVel = 0.15 + Math.sin((i / 5) * Math.PI) * 0.07 + (isFinalHold ? 0.04 : 0);
        this.playSax(midi, ctxTime + i * tripSec, noteDur, archVel, {
          legato: i > 0,
          vibrato: isFinalHold ? 24 : 0,
          brightness: breathBrightness,
          attack: i === 0 ? 0.012 : (isFinalHold ? 0.045 : 0.024),
          decay: isFinalHold ? 0.16 : 0.06,
          sustain: isFinalHold ? 1.16 : 0.88,
          release: isFinalHold ? 0.44 : 0.11
        });
      }
      this.holdSaxUntil = now + (5 * tripSec + beatSec * 1.45) * 1000;
      this.restUntil = this.holdSaxUntil + beatMs * 0.85;
      this.wasSlurred = false;
      return;
    }

    if (energy > 0.22 && !heli.grounded && now >= this.holdSaxUntil && now >= this.restUntil) {
      const eighthMs = Math.max(130, (beatMs * 0.5) - Math.min(75, energy * 60));
      if (now - this.lastLeadTime >= eighthMs) {
        this.lastLeadTime = now;

        // Start a fresh 4..7 note melodic phrase after each breath pause
        if (this.phraseNotesLeft <= 0) {
          this.phraseNotesLeft = 4 + Math.floor(Math.random() * 4);
          this.wasSlurred = false;
        }

        // Mix stepwise motion with expressive 3rd/4th intervals instead of robotic 1-step scales
        const dir = heli.vy >= -0.4 ? 1 : -1;
        const leapSize = (!this.wasSlurred || Math.random() < 0.34) ? 2 : 1;
        this.leadStep = (this.leadStep + dir * leapSize + bar.scale.length * 4) % bar.scale.length;
        const octave = heli.upright ? 0 : 12;

        // Human swing + subtle lay-back/push rubato (±14ms)
        const rubato = (Math.random() - 0.45) * 0.026;
        const swingDelay = Math.max(0, ((this.leadStep % 2 === 1) ? (eighthMs / 1000) * 0.31 : 0) + rubato);
        const midi = 51 + bar.scale[this.leadStep] + octave;

        this.phraseNotesLeft -= 1;
        const isPhraseEnd = this.phraseNotesLeft === 0;
        const isHeldCry = isPhraseEnd || (Math.abs(heli.vy) > 4.5 && !this.wasSlurred);

        // Occasional quick chromatic grace-note flip before an accented or held tone
        if (!this.wasSlurred && (isHeldCry || Math.random() < 0.32)) {
          this.playSax(midi - dir, ctxTime + swingDelay, 0.065, 0.11, {
            legato: false,
            brightness: breathBrightness * 0.8,
            attack: 0.010,
            decay: 0.03,
            sustain: 0.75,
            release: 0.05
          });
        }

        const baseVel = 0.13 + Math.min(0.11, energy * 0.10);
        const accent = (this.leadStep % 2 === 0 ? 1.14 : 0.88) * (isHeldCry ? 1.18 : 1.0);
        const noteDur = isHeldCry
          ? beatSec * (1.45 + Math.min(1.2, energy * 0.95))
          : (eighthMs / 1000) * (1.18 + Math.random() * 0.22);

        const isGhost = !isHeldCry && this.wasSlurred && (this.leadStep % 2 === 1);
        const adsr = isHeldCry
          ? {
              attack: 0.052 + Math.random() * 0.028,
              decay: 0.19,
              sustain: 1.20,
              release: 0.40 + Math.random() * 0.16,
              scoopCents: -28 - Math.random() * 14,
              fallCents: 18 + Math.random() * 12
            }
          : isGhost
            ? { attack: 0.044, decay: 0.055, sustain: 0.66, release: 0.09 }
            : this.wasSlurred
              ? { attack: 0.028, decay: 0.08, sustain: 0.90, release: 0.15, scoopCents: Math.random() < 0.35 ? -16 : 0 }
              : { attack: 0.012, decay: 0.075, sustain: 0.84, release: 0.16, scoopCents: -22 };

        const noteStart = ctxTime + swingDelay + (!this.wasSlurred && isHeldCry ? 0.048 : 0);
        this.playSax(midi, noteStart, noteDur, baseVel * accent * (isGhost ? 0.80 : 1.0), {
          legato: this.wasSlurred,
          vibrato: isHeldCry ? 24 : 0,
          brightness: breathBrightness,
          ...adsr
        });

        if (isHeldCry) {
          this.holdSaxUntil = now + noteDur * 920;
          this.restUntil = this.holdSaxUntil + beatMs * (0.75 + Math.random() * 0.75);
          this.phraseNotesLeft = 0;
          this.wasSlurred = false;
        } else {
          this.wasSlurred = true;
        }
      }
    }
  }
}
