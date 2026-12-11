export class RotorSynth {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.enabled = false;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(destination);
    this.buildNodes();
  }

  buildNodes() {
    const now = this.ctx.currentTime;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2 + w * 0.18) * 1.6;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    this.slapFilter = this.ctx.createBiquadFilter();
    this.slapFilter.type = 'bandpass';
    this.slapFilter.frequency.setValueAtTime(320, now);
    this.slapFilter.Q.setValueAtTime(1.4, now);

    this.bladeLfo = this.ctx.createOscillator();
    this.bladeLfo.frequency.setValueAtTime(71.6, now);

    this.lfoDepth = this.ctx.createGain();
    this.lfoDepth.gain.setValueAtTime(0.25, now);

    this.slapGain = this.ctx.createGain();
    this.slapGain.gain.setValueAtTime(0.35, now);

    this.bladeLfo.connect(this.lfoDepth);
    this.lfoDepth.connect(this.slapGain.gain);
    noise.connect(this.slapFilter);
    this.slapFilter.connect(this.slapGain);
    this.slapGain.connect(this.master);

    this.mainOsc = this.ctx.createOscillator();
    this.mainOsc.type = 'triangle';
    this.mainGain = this.ctx.createGain();
    this.mainGain.gain.value = 0.15;
    this.mainOsc.connect(this.mainGain);
    this.mainGain.connect(this.master);

    this.motorOsc = this.ctx.createOscillator();
    this.motorOsc.type = 'sine';
    this.motorGain = this.ctx.createGain();
    this.motorGain.gain.value = 0.03;
    this.motorOsc.connect(this.motorGain);
    this.motorGain.connect(this.master);

    noise.start();
    this.bladeLfo.start();
    this.mainOsc.start();
    this.motorOsc.start();
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    this.master.gain.setTargetAtTime(this.enabled ? 0.85 : 0, this.ctx.currentTime, 0.04);
  }

  update(heli, sticks) {
    if (!this.enabled) return;
    const now = this.ctx.currentTime;
    const rpm = Math.max(0, heli.rpm);
    const rpmNorm = rpm / 2150;
    const bladeHz = Math.max(8, (rpm / 60) * 2);

    this.bladeLfo.frequency.setTargetAtTime(bladeHz, now, 0.03);
    this.mainOsc.frequency.setTargetAtTime(bladeHz, now, 0.03);

    const colLoad = Math.abs(heli.collectiveDeg) / 15;
    const cyclicLoad = Math.min(1, Math.hypot(sticks.pitch, sticks.roll) * 0.65);
    const bite = Math.min(1.4, colLoad * 0.85 + cyclicLoad * 0.45);

    this.slapFilter.frequency.setTargetAtTime(180 + rpmNorm * 220 + bite * 680, now, 0.03);
    this.slapFilter.Q.setTargetAtTime(1.1 + bite * 1.4, now, 0.04);

    const baseNoise = rpm > 60 ? (0.14 + bite * 0.34) * Math.min(1.2, rpmNorm) : 0;
    this.slapGain.gain.setTargetAtTime(baseNoise, now, 0.03);
    this.lfoDepth.gain.setTargetAtTime(baseNoise * (0.45 + bite * 0.45), now, 0.03);
    this.mainGain.gain.setTargetAtTime(rpm > 60 ? (0.12 + bite * 0.16) * rpmNorm : 0, now, 0.03);

    this.motorOsc.frequency.setTargetAtTime(400 + rpmNorm * 820, now, 0.04);
    const motorLvl = (!heli.hold && !heli.crashed && rpm > 100) ? 0.032 * rpmNorm : 0;
    this.motorGain.gain.setTargetAtTime(motorLvl, now, 0.04);
  }
}
