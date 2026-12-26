function setSmooth(p, v, t, tc) { if (!p) return; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); }
import { FftAnalyzer } from './fftAnalyzer.js';

function makeFuzzFaceCurve(drive = 6.5) {
  const n = 512;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    // Asymmetric germanium/silicon clipping: rich even + odd harmonics with warm compression
    const clipped = x >= 0
      ? Math.tanh(x * drive)
      : Math.tanh(x * (drive * 0.72)) * 0.88;
    curve[i] = clipped / Math.tanh(drive);
  }
  return curve;
}

// Hendrix Pedalboard: FFT-Locked CryBaby Auto-Wah + Silicon Fuzz Face + Tempo-Synced Slapback
export class TrackFx {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.fft = new FftAnalyzer(ctx);

    // Real-time onset/beat tracker for tempo-synced slapback
    this.prevEnergy = 0;
    this.lastUpdateMs = 0;
    this.lastBeatMs = 0;
    this.beatIntervalMs = 500; // 120 BPM default until first beats lock in

    this.input = ctx.createGain();
    this.input.gain.value = 1.0;

    // 1. Clean full-spectrum dry path (100% hi-fi when sticks are centered)
    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 0.95;
    this.input.connect(this.dryGain);
    this.dryGain.connect(destination);

    // Feed live track into 8192-bin FFT harmonic & onset analyzer
    this.fft.connectSource(this.input);

    // 2. Axis 1 (Pitch + Collective): FFT-Locked CryBaby Auto-Wah
    this.wahMain = ctx.createBiquadFilter();
    this.wahMain.type = 'bandpass';
    this.wahMain.frequency.value = 580;
    this.wahMain.Q.value = 3.8;

    this.wahHarm = ctx.createBiquadFilter();
    this.wahHarm.type = 'bandpass';
    this.wahHarm.frequency.value = 1160;
    this.wahHarm.Q.value = 4.6;

    this.harmGain = ctx.createGain();
    this.harmGain.gain.value = 0.65;

    this.wahBoost = ctx.createGain();
    this.wahBoost.gain.value = 4.2;

    this.wahWet = ctx.createGain();
    this.wahWet.gain.value = 0;

    // 3. Axis 2 (Aileron / Roll): Band-Conditioned Silicon Fuzz Face
    this.fuzzPreHp = ctx.createBiquadFilter();
    this.fuzzPreHp.type = 'highpass';
    this.fuzzPreHp.frequency.value = 175; // keeps sub-bass clean so fuzz never turns muddy

    this.fuzzDrive = ctx.createGain();
    this.fuzzDrive.gain.value = 1.2;

    this.fuzzShaper = ctx.createWaveShaper();
    this.fuzzShaper.curve = makeFuzzFaceCurve(6.8);
    this.fuzzShaper.oversample = '2x';

    this.fuzzCabinetLp = ctx.createBiquadFilter();
    this.fuzzCabinetLp.type = 'lowpass';
    this.fuzzCabinetLp.frequency.value = 3400; // Marshall cab roll-off tames harsh fizz

    this.fuzzWet = ctx.createGain();
    this.fuzzWet.gain.value = 0;

    // Stereo effect bus (feeds panner + tempo-synced slapback)
    this.fxBus = ctx.createGain();
    this.fxBus.gain.value = 1.0;

    this.panner = ctx.createStereoPanner();
    this.panner.pan.value = 0;

    // 4. Axis 3 (Rudder / Yaw + Inverted/Hold): Tempo-Synced Slapback & Tape Echo
    this.slapDelay = ctx.createDelay(1.5);
    this.slapDelay.delayTime.value = 0.145;

    this.slapFeedback = ctx.createGain();
    this.slapFeedback.gain.value = 0.22;

    this.slapTone = ctx.createBiquadFilter();
    this.slapTone.type = 'bandpass';
    this.slapTone.frequency.value = 1650;
    this.slapTone.Q.value = 0.7;

    this.slapWet = ctx.createGain();
    this.slapWet.gain.value = 0;

    // Routing: Wah -> fxBus
    this.input.connect(this.wahMain);
    this.input.connect(this.wahHarm);
    this.wahMain.connect(this.wahBoost);
    this.wahHarm.connect(this.harmGain);
    this.harmGain.connect(this.wahBoost);
    this.wahBoost.connect(this.wahWet);
    this.wahWet.connect(this.fxBus);

    // Routing: Fuzz Face -> fxBus
    this.input.connect(this.fuzzPreHp);
    this.fuzzPreHp.connect(this.fuzzDrive);
    this.fuzzDrive.connect(this.fuzzShaper);
    this.fuzzShaper.connect(this.fuzzCabinetLp);
    this.fuzzCabinetLp.connect(this.fuzzWet);
    this.fuzzWet.connect(this.fxBus);

    // Routing: fxBus -> Panner -> Destination + Tempo Slapback
    this.fxBus.connect(this.panner);
    this.panner.connect(destination);

    this.input.connect(this.slapDelay);
    this.fxBus.connect(this.slapDelay);
    this.slapDelay.connect(this.slapTone);
    this.slapTone.connect(this.slapFeedback);
    this.slapFeedback.connect(this.slapDelay);
    this.slapTone.connect(this.slapWet);
    this.slapWet.connect(destination);
  }

  snapHzToHarmony(rawHz, pool) {
    const rawMidi = 69 + 12 * Math.log2(Math.max(55, rawHz) / 440);
    const oct = Math.floor(rawMidi / 12) * 12;
    let bestMidi = Math.round(rawMidi);
    let bestDist = Infinity;

    for (let o = -12; o <= 12; o += 12) {
      for (let i = 0; i < pool.length; i++) {
        const cand = oct + o + pool[i];
        const dist = Math.abs(cand - rawMidi);
        if (dist < bestDist) {
          bestDist = dist;
          bestMidi = cand;
        }
      }
    }
    return 440 * Math.pow(2, (bestMidi - 69) / 12);
  }

  trackTempo(energy) {
    const nowMs = performance.now();
    const flux = energy - this.prevEnergy;
    this.prevEnergy = energy;

    // Detect rhythmic transient peaks spaced by valid musical beat intervals (380ms..860ms -> 70..158 BPM)
    if (flux > 0.045 && energy > 0.18) {
      const delta = nowMs - this.lastBeatMs;
      if (delta >= 380 && delta <= 860) {
        this.beatIntervalMs = this.beatIntervalMs * 0.78 + delta * 0.22;
        this.lastBeatMs = nowMs;
      } else if (delta > 860) {
        this.lastBeatMs = nowMs;
      }
    }
    return this.beatIntervalMs / 1000; // beat duration in seconds
  }

  update(heli, sticks = { col: 0, yaw: 0, pitch: 0, roll: 0 }, _trackPlayer = null, scaleId = '') {
    const nowMs = performance.now();
    if (nowMs - this.lastUpdateMs < 33) return;
    this.lastUpdateMs = nowMs;
    const now = this.ctx.currentTime;
    if (scaleId === 'chopin_nocturne') {
      setSmooth(this.wahWet.gain, 0, now, 0.05);
      setSmooth(this.fuzzWet.gain, 0, now, 0.05);
      setSmooth(this.dryGain.gain, 0.96, now, 0.05);
      setSmooth(this.panner.pan, 0, now, 0.05);
      const isLongEcho = !heli.upright || heli.hold;
      setSmooth(this.slapDelay.delayTime, 0.32, now, 0.08);
      setSmooth(this.slapFeedback.gain, 0.24, now, 0.08);
      setSmooth(this.slapWet.gain, isLongEcho ? (heli.hold ? 0.22 : 0.14) : 0, now, 0.08);
      return;
    }
    const harmonic = this.fft.update();
    const beatSec = this.trackTempo(harmonic.energy);

    const pitchMag = Math.abs(sticks.pitch);
    const rollMag = Math.abs(sticks.roll);
    const yawMag = Math.abs(sticks.yaw);
    const colMag = Math.abs(sticks.col);

    // 1. Elevator + Collective -> FFT-Locked CryBaby Auto-Wah
    const wahMotion = Math.min(1, pitchMag * 0.95 + colMag * 0.55);
    const normSweep = Math.max(0, Math.min(1, 0.45 + sticks.pitch * 0.42 + sticks.col * 0.28));
    const rawCenterHz = 260 * Math.pow(9.2, normSweep);
    const tunedHz = this.snapHzToHarmony(rawCenterHz, harmonic.activePitchClasses);

    setSmooth(this.wahMain.frequency, tunedHz, now, 0.024);
    setSmooth(this.wahMain.Q, 3.2 + wahMotion * 4.0, now, 0.035);
    const upperRatio = heli.upright ? 1.5 : 2.0; // 5th upright, octave-up Octavia bite inverted
    setSmooth(this.wahHarm.frequency, Math.min(4800, tunedHz * upperRatio), now, 0.028);

    const wahAmt = wahMotion > 0.06 ? Math.min(0.82, (wahMotion - 0.06) * 0.92) : 0;
    setSmooth(this.wahWet.gain, wahAmt, now, 0.035);

    // 2. Aileron (Roll) -> Silicon Fuzz Face bloom
    const fuzzAmt = rollMag > 0.08 ? Math.min(0.48, Math.pow((rollMag - 0.08) / 0.92, 1.15) * 0.48) : 0;
    setSmooth(this.fuzzDrive.gain, 1.1 + rollMag * 2.4, now, 0.035);
    setSmooth(this.fuzzWet.gain, fuzzAmt, now, 0.04);

    // Duck dry track proportionally so Fuzz + Wah punch cleanly without clipping the master limiter
    const totalFx = Math.min(1, wahAmt * 0.65 + fuzzAmt * 0.95);
    setSmooth(this.dryGain.gain, 0.95 - totalFx * 0.58, now, 0.045);

    setSmooth(this.panner.pan, Math.max(-0.75, Math.min(0.75, sticks.roll * 0.75)), now, 0.04);

    // 3. Rudder (Yaw) + Inverted/Hold -> Tempo-Synced 1/16th Slapback (or Dotted-8th Tape Echo)
    const isLongEcho = !heli.upright || heli.hold;
    const targetDelaySec = isLongEcho
      ? Math.min(0.75, beatSec * 0.75) // Dotted-eighth echo when inverted or in autorotation
      : Math.max(0.08, Math.min(0.24, beatSec * 0.25)); // Tight 16th-note slapback in upright flight

    setSmooth(this.slapDelay.delayTime, targetDelaySec, now, 0.06);
    setSmooth(this.slapFeedback.gain, isLongEcho ? 0.38 : 0.18 + yawMag * 0.14, now, 0.06);

    const slapAmt = Math.min(0.52, (yawMag > 0.08 ? (yawMag - 0.08) * 0.46 : 0) + (!heli.upright ? 0.20 : 0) + (heli.hold ? 0.28 : 0));
    setSmooth(this.slapWet.gain, slapAmt, now, 0.05);
  }
}
