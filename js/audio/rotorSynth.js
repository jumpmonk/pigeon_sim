const PITCH_RATIO = Math.pow(2, 3 / 12); // +3 semitones

function makeGritCurve(drive = 1.45) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    const asym = x >= 0 ? Math.tanh(x * drive) : Math.tanh(x * (drive * 0.85)) * 0.96;
    curve[i] = asym / Math.tanh(drive);
  }
  return curve;
}

function createAirNoiseBuffer(ctx, seconds = 2.0) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    data[i] = (b0 + b1 + b2 + white * 0.18) * 1.45;
  }
  return buf;
}

export class RotorSynth {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.enabled = false;
    this.lastUpdateMs = 0;

    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(destination);

    // 1. Main rotor blade-pass core (25% lower tonal gain)
    this.bladeOsc = ctx.createOscillator();
    this.bladeOsc.type = 'triangle';
    this.bladeOsc.frequency.value = 148 * PITCH_RATIO;

    this.bladeGain = ctx.createGain();
    this.bladeGain.gain.value = 0.75;

    // 2. Tail rotor + gear harmonic (25% lower whine volume)
    this.tailOsc = ctx.createOscillator();
    this.tailOsc.type = 'triangle';
    this.tailOsc.frequency.value = 370 * PITCH_RATIO;

    this.tailGain = ctx.createGain();
    this.tailGain.gain.value = 0.095;

    // 3. Broadband rotor air-wash & blade-slap turbulence noise
    this.airSource = ctx.createBufferSource();
    this.airSource.buffer = createAirNoiseBuffer(ctx, 2.0);
    this.airSource.loop = true;

    this.airFilter = ctx.createBiquadFilter();
    this.airFilter.type = 'bandpass';
    this.airFilter.frequency.value = 520;
    this.airFilter.Q.value = 0.75;

    this.airGain = ctx.createGain();
    this.airGain.gain.value = 0.16;

    // 4. 2-per-rev blade-pass chopper
    this.chopOsc = ctx.createOscillator();
    this.chopOsc.type = 'sine';
    this.chopOsc.frequency.value = 74 * PITCH_RATIO;

    this.chopDepth = ctx.createGain();
    this.chopDepth.gain.value = 0.11;

    this.chopCore = ctx.createGain();
    this.chopCore.gain.value = 0.17;

    // 5. Softer asymmetric waveshaper (25% reduced grit drive)
    this.shaperDrive = ctx.createGain();
    this.shaperDrive.gain.value = 0.85;

    this.gritShaper = ctx.createWaveShaper();
    this.gritShaper.curve = makeGritCurve(1.45);
    this.gritShaper.oversample = '2x';

    // 6. Tonal bandpass shaper
    this.shaper = ctx.createBiquadFilter();
    this.shaper.type = 'bandpass';
    this.shaper.frequency.value = 380 * PITCH_RATIO;
    this.shaper.Q.value = 0.92;

    this.bladeOsc.connect(this.bladeGain);
    this.bladeGain.connect(this.chopCore);

    this.tailOsc.connect(this.tailGain);
    this.tailGain.connect(this.chopCore);

    this.airSource.connect(this.airFilter);
    this.airFilter.connect(this.airGain);
    this.airGain.connect(this.chopCore);

    this.chopOsc.connect(this.chopDepth);
    this.chopDepth.connect(this.chopCore.gain);

    this.chopCore.connect(this.shaperDrive);
    this.shaperDrive.connect(this.gritShaper);
    this.gritShaper.connect(this.shaper);
    this.shaper.connect(this.bus);

    this.bladeOsc.start();
    this.tailOsc.start();
    this.airSource.start();
    this.chopOsc.start();
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.ctx) return;
    this.bus.gain.value = this.enabled ? 0.44 : 0;
  }

  update(heli, sticks) {
    if (!this.ctx || !this.enabled) return;

    const nowMs = performance.now();
    if (nowMs - this.lastUpdateMs < 33) return;
    this.lastUpdateMs = nowMs;

    const rpm = Math.max(0, heli.rpm);
    if (rpm < 80) {
      this.bus.gain.value = 0;
      return;
    }

    const rpmNorm = Math.min(1.2, rpm / 2150);
    const bpf = (rpm / 60) * 2 * PITCH_RATIO;

    const px = heli.pilotPos?.x ?? 0;
    const py = heli.pilotPos?.y ?? 1.85;
    const pz = heli.pilotPos?.z ?? 2.0;
    const dx = heli.x - px;
    const dy = heli.y - py;
    const dz = heli.z - pz;
    const dist = Math.max(2.5, Math.hypot(dx, dy, dz));
    const vRadial = (heli.vx * dx + heli.vy * dy + heli.vz * dz) / dist;

    // Subtle flyby Doppler shift (±8% max)
    const doppler = Math.max(0.92, Math.min(1.08, 343 / (343 + vRadial * 0.75)));
    const distAtten = 1 / (1 + Math.max(0, dist - 6) * 0.024);

    const pitchNorm = Math.min(1, Math.abs(heli.collectiveDeg) / 14);
    const cyclicLoad = Math.min(1, Math.hypot(sticks.roll, sticks.pitch) * 0.8 + Math.hypot(heli.wx, heli.wz) * 0.08);
    const load = Math.min(1, pitchNorm * 0.8 + cyclicLoad * 0.45);

    const shiftedBpf = bpf * doppler;

    this.bladeOsc.frequency.value = shiftedBpf * 2.0;
    this.tailOsc.frequency.value = shiftedBpf * 5.0;
    this.chopOsc.frequency.value = shiftedBpf;

    // Air wash swells with blade pitch, cyclic bite, and forward airspeed
    this.airFilter.frequency.value = (420 + load * 480 + heli.airspeed * 8.5) * doppler;
    this.airGain.gain.value = (0.14 + load * 0.22 + Math.min(0.12, heli.airspeed * 0.005)) * Math.min(1.1, rpmNorm);

    this.shaper.frequency.value = (340 + load * 235 * rpmNorm + heli.airspeed * 2.2) * PITCH_RATIO * doppler;
    this.shaper.Q.value = 0.90 + load * 0.20;

    // 25% reduced grit drive & 25% reduced tail whine gain
    this.shaperDrive.gain.value = (1.10 + load * 0.40) * 0.75;
    this.tailGain.gain.value = (heli.hold ? 0.035 : (0.12 + load * 0.12)) * 0.75;

    const baseAmp = (0.15 + load * 0.16) * Math.min(1.1, rpmNorm);
    this.chopCore.gain.value = baseAmp;
    this.chopDepth.gain.value = baseAmp * (0.58 + load * 0.40);
    this.bus.gain.value = Math.min(0.88, 0.56 * distAtten);
  }
}
