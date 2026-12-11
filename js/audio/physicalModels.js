export class PhysicalModels {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.dryOut = destination;

    this.reverb = this.createRoomReverb(1.1, 3.0);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.16;
    this.reverbSend.connect(this.reverb);
    this.reverb.connect(destination);

    this.breathBuf = this.createNoiseBuffer(0.25);
  }

  createNoiseBuffer(sec) {
    const len = Math.floor(this.ctx.sampleRate * sec);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  createRoomReverb(duration = 1.1, decay = 3.0) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.28;
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = impulse;
    return conv;
  }

  midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  playUprightBass(midi, time, dur = 0.48, vel = 0.34, out = this.dryOut) {
    const t0 = Math.max(this.ctx.currentTime, time);
    const freq = this.midiToFreq(midi);
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const body = this.ctx.createBiquadFilter();
    const lpf = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    sub.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.015, t0);
    osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.04);
    sub.frequency.setValueAtTime(freq, t0);

    body.type = 'peaking';
    body.frequency.setValueAtTime(125, t0);
    body.Q.setValueAtTime(2.0, t0);
    body.gain.setValueAtTime(5.5, t0);

    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(freq * 4.0, t0);
    lpf.frequency.exponentialRampToValueAtTime(freq * 1.15, t0 + dur);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vel, t0 + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(body);
    sub.connect(body);
    body.connect(lpf);
    lpf.connect(gain);
    gain.connect(out);

    osc.onended = () => {
      try { osc.disconnect(); sub.disconnect(); body.disconnect(); lpf.disconnect(); gain.disconnect(); } catch (_) {}
    };
    osc.start(t0);
    sub.start(t0);
    osc.stop(t0 + dur + 0.03);
    sub.stop(t0 + dur + 0.03);
  }

  playRhodes(midi, time, dur = 0.65, vel = 0.13, out = this.dryOut) {
    const t0 = Math.max(this.ctx.currentTime, time);
    const freq = this.midiToFreq(midi);
    const fund = this.ctx.createOscillator();
    const tine = this.ctx.createOscillator();
    const tineGain = this.ctx.createGain();
    const lpf = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, t0);

    tine.type = 'triangle';
    tine.frequency.setValueAtTime(freq * 2.002, t0);

    tineGain.gain.setValueAtTime(vel * 0.5, t0);
    tineGain.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(0.22, dur * 0.45));

    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(freq * 4.8, t0);
    lpf.frequency.exponentialRampToValueAtTime(freq * 1.5, t0 + dur);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vel, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    fund.connect(lpf);
    tine.connect(tineGain);
    tineGain.connect(lpf);
    lpf.connect(gain);
    gain.connect(out);
    gain.connect(this.reverbSend);

    fund.onended = () => {
      try { fund.disconnect(); tine.disconnect(); tineGain.disconnect(); lpf.disconnect(); gain.disconnect(); } catch (_) {}
    };
    fund.start(t0);
    tine.start(t0);
    fund.stop(t0 + dur + 0.04);
    tine.stop(t0 + dur + 0.04);
  }

  playTenorSax(midi, time, dur = 0.36, vel = 0.15, out = this.dryOut) {
    const t0 = Math.max(this.ctx.currentTime, time);
    const freq = this.midiToFreq(midi);
    const reed = this.ctx.createOscillator();
    const bore = this.ctx.createOscillator();
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();

    const formant1 = this.ctx.createBiquadFilter();
    const formant2 = this.ctx.createBiquadFilter();
    const warmLpf = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    reed.type = 'sawtooth';
    bore.type = 'triangle';
    reed.frequency.setValueAtTime(freq * 0.985, t0);
    reed.frequency.exponentialRampToValueAtTime(freq, t0 + 0.04);
    bore.frequency.setValueAtTime(freq, t0);

    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.4, t0);
    vibGain.gain.setValueAtTime(0, t0);
    vibGain.gain.linearRampToValueAtTime(freq * 0.01, t0 + Math.min(0.16, dur * 0.5));
    vib.connect(vibGain);
    vibGain.connect(reed.frequency);

    formant1.type = 'peaking';
    formant1.frequency.setValueAtTime(480, t0);
    formant1.Q.setValueAtTime(2.2, t0);
    formant1.gain.setValueAtTime(6, t0);

    formant2.type = 'peaking';
    formant2.frequency.setValueAtTime(1180, t0);
    formant2.Q.setValueAtTime(2.8, t0);
    formant2.gain.setValueAtTime(5, t0);

    warmLpf.type = 'lowpass';
    warmLpf.frequency.setValueAtTime(Math.max(950, freq * 4.2), t0);
    warmLpf.frequency.exponentialRampToValueAtTime(Math.max(650, freq * 2.1), t0 + dur);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vel, t0 + 0.025);
    gain.gain.setValueAtTime(vel * 0.88, t0 + Math.max(0.04, dur * 0.78));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.05);

    reed.connect(formant1);
    bore.connect(formant1);
    formant1.connect(formant2);
    formant2.connect(warmLpf);
    warmLpf.connect(gain);
    gain.connect(out);
    gain.connect(this.reverbSend);

    reed.onended = () => {
      try {
        reed.disconnect(); bore.disconnect(); vib.disconnect(); vibGain.disconnect();
        formant1.disconnect(); formant2.disconnect(); warmLpf.disconnect(); gain.disconnect();
      } catch (_) {}
    };

    const stopAt = t0 + dur + 0.06;
    reed.start(t0);
    bore.start(t0);
    vib.start(t0);
    reed.stop(stopAt);
    bore.stop(stopAt);
    vib.stop(stopAt);
  }

  // Safe damped plucked kora string (zero runaway feedback)
  playKoraString(midi, time, dur = 0.75, vel = 0.18, out = this.dryOut) {
    const t0 = Math.max(this.ctx.currentTime, time);
    const freq = this.midiToFreq(midi);
    const delayTime = Math.max(0.002, Math.min(0.05, 1 / freq));

    const exciter = this.ctx.createBufferSource();
    exciter.buffer = this.breathBuf;
    const exciterEnv = this.ctx.createGain();
    exciterEnv.gain.setValueAtTime(vel * 0.65, t0);
    exciterEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.012);

    const stringDelay = this.ctx.createDelay(0.1);
    stringDelay.delayTime.setValueAtTime(delayTime, t0);

    const damp = this.ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.setValueAtTime(Math.min(4800, freq * 6.0), t0);

    const feedback = this.ctx.createGain();
    feedback.gain.setValueAtTime(0.955, t0);
    feedback.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    const masterOut = this.ctx.createGain();
    masterOut.gain.setValueAtTime(vel, t0);
    masterOut.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    exciter.connect(exciterEnv);
    exciterEnv.connect(stringDelay);
    stringDelay.connect(damp);
    damp.connect(feedback);
    feedback.connect(stringDelay);

    damp.connect(masterOut);
    masterOut.connect(out);
    masterOut.connect(this.reverbSend);

    exciter.onended = () => {
      setTimeout(() => {
        try {
          exciter.disconnect(); exciterEnv.disconnect(); stringDelay.disconnect();
          damp.disconnect(); feedback.disconnect(); masterOut.disconnect();
        } catch (_) {}
      }, (dur + 0.1) * 1000);
    };

    exciter.start(t0);
    exciter.stop(t0 + 0.015);
  }
}
