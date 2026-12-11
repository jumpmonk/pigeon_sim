export class RotorSynth {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.enabled = false;
    this.lastUpdateMs = 0;

    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(destination);

    // 1. Main rotor blade-pass core (triangle wave for cleaner, less saturated body)
    this.bladeOsc = ctx.createOscillator();
    this.bladeOsc.type = 'triangle';
    this.bladeOsc.frequency.value = 148;

    // 2. Tail rotor + helical gear harmonic (~5.25x BPF, toned back ~15% for natural timbre)
    this.tailOsc = ctx.createOscillator();
    this.tailOsc.type = 'triangle';
    this.tailOsc.frequency.value = 380;

    this.tailGain = ctx.createGain();
    this.tailGain.gain.value = 0.18;

    // 3. 2-per-rev blade-pass chopper (modulates amplitude at exact BPF ~61-77 Hz)
    this.chopOsc = ctx.createOscillator();
    this.chopOsc.type = 'sine';
    this.chopOsc.frequency.value = 74;

    this.chopDepth = ctx.createGain();
    this.chopDepth.gain.value = 0.08;

    this.chopCore = ctx.createGain();
    this.chopCore.gain.value = 0.16;

    // 4. Low-Q tonal shaper (smooth, natural air movement without resonant synth coloration)
    this.shaper = ctx.createBiquadFilter();
    this.shaper.type = 'bandpass';
    this.shaper.frequency.value = 410;
    this.shaper.Q.value = 0.95;

    this.bladeOsc.connect(this.chopCore);
    this.tailOsc.connect(this.tailGain);
    this.tailGain.connect(this.chopCore);

    this.chopOsc.connect(this.chopDepth);
    this.chopDepth.connect(this.chopCore.gain);

    this.chopCore.connect(this.shaper);
    this.shaper.connect(this.bus);

    this.bladeOsc.start();
    this.tailOsc.start();
    this.chopOsc.start();
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.ctx) return;
    this.bus.gain.value = this.enabled ? 0.42 : 0;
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
    const bpf = (rpm / 60) * 2; // 61.7 Hz @ 1850 RPM, 76.7 Hz @ 2300 RPM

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
    this.tailOsc.frequency.value = shiftedBpf * 5.25;
    this.chopOsc.frequency.value = shiftedBpf;

    this.shaper.frequency.value = (340 + load * 230 * rpmNorm + heli.airspeed * 2.2) * doppler;
    this.shaper.Q.value = 0.90 + load * 0.25;

    // ~15% less harmonic tone saturation on tail/gear overtone
    this.tailGain.gain.value = heli.hold ? 0.04 : (0.17 + load * 0.16);

    const baseAmp = (0.15 + load * 0.16) * Math.min(1.1, rpmNorm);
    this.chopCore.gain.value = baseAmp;
    this.chopDepth.gain.value = baseAmp * (0.48 + load * 0.38);
    this.bus.gain.value = Math.min(0.85, 0.55 * distAtten);
  }
}
