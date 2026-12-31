function setSmooth(p, v, t, tc) { if (!p) return; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); }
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

    // 3b. High-frequency grass-cutting swish / leaf-shear layer
    this.grassHighpass = ctx.createBiquadFilter();
    this.grassHighpass.type = 'highpass';
    this.grassHighpass.frequency.value = 1150;

    this.grassFilter = ctx.createBiquadFilter();
    this.grassFilter.type = 'bandpass';
    this.grassFilter.frequency.value = 2250;
    this.grassFilter.Q.value = 1.25;

    this.grassGain = ctx.createGain();
    this.grassGain.gain.value = 0;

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

    this.airSource.connect(this.grassHighpass);
    this.grassHighpass.connect(this.grassFilter);
    this.grassFilter.connect(this.grassGain);
    this.grassGain.connect(this.bus);

    this.chopOsc.connect(this.chopDepth);
    this.chopDepth.connect(this.chopCore.gain);

    this.chopCore.connect(this.shaperDrive);
    this.shaperDrive.connect(this.gritShaper);
    this.gritShaper.connect(this.shaper);
    this.shaper.connect(this.bus);

    this.bladeOsc.start();
    this.tailOsc.start();
    this.airSource.start();
    // 7. Two-stroke glow engine exhaust firing oscillator (for Q700 Nitro)
    this.nitroOsc = ctx.createOscillator();
    this.nitroOsc.type = "sawtooth";
    this.nitroOsc.frequency.value = 36;

    this.nitroFilter = ctx.createBiquadFilter();
    this.nitroFilter.type = "bandpass";
    this.nitroFilter.frequency.value = 420;
    this.nitroFilter.Q.value = 1.65;

    this.nitroGain = ctx.createGain();
    this.nitroGain.gain.value = 0;

    this.nitroOsc.connect(this.nitroFilter);
    this.nitroFilter.connect(this.nitroGain);
    this.nitroGain.connect(this.shaperDrive);
    this.nitroOsc.start();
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

    const now = this.ctx.currentTime;
    const rpm = Math.max(0, heli.rpm);
    const isNitro = heli.heliModel === 'pro700_nitro' || heli.heliModel === 'pro580_nitro';
    if ((rpm < 80 && !(isNitro && heli.hold && !heli.crashed)) || (!heli.isHeliModel && (heli.grounded || heli.crashed))) {
      setSmooth(this.bus.gain, 0, now, 0.35);
      return;
    }

    const isQs1 = heli.heliModel === 'qs1';
    const rpmNorm = Math.min(1.2, rpm / (isQs1 ? 5100 : 2150));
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
    const bodyRateLoad = heli.grounded ? 0 : Math.min(0.65, Math.hypot(heli.wx, heli.wz) * 0.065);
    const load = Math.min(1, pitchNorm * 0.85 + bodyRateLoad);

    const shiftedBpf = bpf * doppler * (isQs1 ? 0.68 : 1.0);

    setSmooth(this.bladeOsc.frequency, shiftedBpf * 2.0, now, 0.025);
    setSmooth(this.tailOsc.frequency, shiftedBpf * 5.0, now, 0.025);
    setSmooth(this.chopOsc.frequency, shiftedBpf, now, 0.025);

    // Air wash swells smoothly with blade pitch, cyclic bite, and forward airspeed
    setSmooth(this.airFilter.frequency, (460 + load * 140 + heli.airspeed * 7.5) * doppler, now, 0.04);
    setSmooth(this.airGain.gain, (0.14 + load * 0.22 + Math.min(0.12, heli.airspeed * 0.005)) * Math.min(1.1, rpmNorm), now, 0.03);

    setSmooth(this.shaper.frequency, (360 + load * 75 * rpmNorm + heli.airspeed * 2.0) * PITCH_RATIO * doppler, now, 0.04);
    setSmooth(this.shaper.Q, 0.90 + load * 0.20, now, 0.03);

    setSmooth(this.shaperDrive.gain, (1.10 + load * 0.40) * 0.75, now, 0.03);
    setSmooth(this.tailGain.gain, (heli.hold ? 0.035 : (0.12 + load * 0.12)) * 0.75, now, 0.03);
    if (this.nitroGain) {
      if (isNitro && !heli.crashed) {
        const engineRpm = heli.hold ? 540 : Math.max(540, rpm);
        const fireHz = (engineRpm / 60) * doppler;
        setSmooth(this.nitroOsc.frequency, fireHz, now, 0.025);
        setSmooth(this.nitroFilter.frequency, (280 + load * 340 + (heli.hold ? -80 : 0)) * doppler, now, 0.03);
        setSmooth(this.nitroGain.gain, heli.hold ? 0.18 : (0.24 + load * 0.34), now, 0.03);
      } else {
        setSmooth(this.nitroGain.gain, 0, now, 0.03);
      }
    }

    if (!heli.isHeliModel) {
      if (heli.heliModel === 'barn_owl') {
        setSmooth(this.airFilter.frequency, 240 + load * 90, now, 0.05);
        setSmooth(this.airGain.gain, 0.05 + load * 0.08, now, 0.04);
        setSmooth(this.chopCore.gain, 0.035 + load * 0.04, now, 0.04);
        setSmooth(this.chopDepth.gain, 0.015, now, 0.04);
        setSmooth(this.tailGain.gain, 0, now, 0.03);
        setSmooth(this.bus.gain, Math.min(0.16, 0.12 * distAtten), now, 0.04);
      } else {
        setSmooth(this.bus.gain, 0, now, 0.04);
      }
      return;
    }
    const baseAmp = (0.15 + load * 0.16) * Math.min(1.1, rpmNorm);
    setSmooth(this.chopCore.gain, baseAmp, now, 0.03);
    setSmooth(this.chopDepth.gain, baseAmp * (0.58 + load * 0.40), now, 0.03);
    const grassCut = Math.max(0, Math.min(1, Number(heli.grassCutIntensity) || 0));
    const swishChop = 0.85 + 0.15 * Math.sin(nowMs * 0.055);
    setSmooth(this.grassFilter.frequency, (1950 + rpmNorm * 850 + grassCut * 550) * doppler, now, 0.025);
    setSmooth(this.grassGain.gain, grassCut * 0.65 * swishChop, now, 0.02);

    setSmooth(this.bus.gain, Math.min(0.88, 0.56 * distAtten), now, 0.03);
  }
}
