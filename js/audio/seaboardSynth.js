function setSmooth(p, v, t, tc) { if (!p) return; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); }
// Continuous MPE / Roli Seaboard-style Chromatic Instrument
// Combines discrete semitone articulation with smooth legato pitch bends

export class SeaboardSynth {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.isRunning = false;
    this.snapAmount = 0.68; // 0 = fretless glide, 1 = crisp chromatic steps + bends

    this.prevLeadNote = null;
    this.prevBassNote = null;
    this.leadEnvBoost = 0;
    this.bassEnvBoost = 0;

    this.panner = ctx.createStereoPanner();
    this.panner.connect(destination);

    this.reverb = this.createHallReverb(1.8, 2.2);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.22;
    this.reverbSend.connect(this.reverb);
    this.reverb.connect(this.panner);

    this.buildLeadVoice();
    this.buildBassVoice();
  }

  setSnap(pct) {
    this.snapAmount = Math.max(0, Math.min(1, Number(pct) / 100));
  }

  createHallReverb(duration = 1.8, decay = 2.2) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.35;
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = impulse;
    return conv;
  }

  buildLeadVoice() {
    const now = this.ctx.currentTime;

    this.leadOsc1 = this.ctx.createOscillator();
    this.leadOsc2 = this.ctx.createOscillator();
    this.leadSub = this.ctx.createOscillator();

    this.leadOsc1.type = 'sawtooth';
    this.leadOsc2.type = 'triangle';
    this.leadSub.type = 'sine';

    this.leadOsc1.detune.setValueAtTime(-5, now);
    this.leadOsc2.detune.setValueAtTime(+5, now);

    this.leadBody = this.ctx.createBiquadFilter();
    this.leadBody.type = 'peaking';
    this.leadBody.frequency.setValueAtTime(420, now);
    this.leadBody.Q.setValueAtTime(1.8, now);
    this.leadBody.gain.setValueAtTime(5.0, now);

    this.leadFilter = this.ctx.createBiquadFilter();
    this.leadFilter.type = 'lowpass';
    this.leadFilter.frequency.setValueAtTime(900, now);
    this.leadFilter.Q.setValueAtTime(1.4, now);

    this.leadGain = this.ctx.createGain();
    this.leadGain.gain.setValueAtTime(0.0001, now);

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.35;

    this.leadOsc1.connect(this.leadBody);
    this.leadOsc2.connect(this.leadBody);
    this.leadSub.connect(subGain);
    subGain.connect(this.leadBody);

    this.leadBody.connect(this.leadFilter);
    this.leadFilter.connect(this.leadGain);
    this.leadGain.connect(this.panner);
    this.leadGain.connect(this.reverbSend);
  }

  buildBassVoice() {
    const now = this.ctx.currentTime;
    this.bassOsc = this.ctx.createOscillator();
    this.bassSub = this.ctx.createOscillator();
    this.bassOsc.type = 'triangle';
    this.bassSub.type = 'sine';

    this.bassFilter = this.ctx.createBiquadFilter();
    this.bassFilter.type = 'lowpass';
    this.bassFilter.frequency.setValueAtTime(340, now);
    this.bassFilter.Q.setValueAtTime(1.1, now);

    this.bassGain = this.ctx.createGain();
    this.bassGain.gain.setValueAtTime(0.0001, now);

    this.bassOsc.connect(this.bassFilter);
    this.bassSub.connect(this.bassFilter);
    this.bassFilter.connect(this.bassGain);
    this.bassGain.connect(this.panner);
  }

  startOscillators() {
    if (this.isRunning) return;
    this.isRunning = true;
    const now = this.ctx.currentTime;
    this.leadOsc1.start(now);
    this.leadOsc2.start(now);
    this.leadSub.start(now);
    this.bassOsc.start(now);
    this.bassSub.start(now);
  }

  midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // Magnetic semitone curve: preserves smooth finger-bend zone around each note while stepping cleanly between frets
  magneticMidi(rawMidi, pull) {
    const nearest = Math.round(rawMidi);
    const diff = rawMidi - nearest;
    const exponent = 1 + pull * 3.2;
    const shapedDiff = Math.sign(diff) * Math.pow(Math.abs(diff) * 2, exponent) * 0.5;
    return nearest + shapedDiff * (1 - pull * 0.35);
  }

  update(heli, sticks) {
    this.startOscillators();
    const now = this.ctx.currentTime;

    // 1. Right Stick Horizontal (Aileron) -> Chromatic Pitch with Discrete Note Onsets + Legato Bends
    const rawLeadMidi = 60 + sticks.roll * 12;
    const nearestLead = Math.round(rawLeadMidi);
    const leadMidi = this.magneticMidi(rawLeadMidi, this.snapAmount);
    const leadFreq = this.midiToFreq(leadMidi);

    const noteJump = this.prevLeadNote === null ? 0 : Math.abs(nearestLead - this.prevLeadNote);
    if (this.prevLeadNote !== nearestLead) {
      this.prevLeadNote = nearestLead;
      // Trigger a crisp bow/pluck articulation transient when stepping to a new semitone
      this.leadEnvBoost = Math.min(1.0, 0.45 + this.snapAmount * 0.55);
    }
    this.leadEnvBoost *= 0.86;

    // Fast jumps snap quickly; single-semitone slides glide smoothly for legato bends
    const glideTime = noteJump > 1 ? 0.008 : (0.014 + (1 - this.snapAmount) * 0.035);
    setSmooth(this.leadOsc1.frequency, leadFreq, now, glideTime);
    setSmooth(this.leadOsc2.frequency, leadFreq, now, glideTime);
    setSmooth(this.leadSub.frequency, leadFreq * 0.5, now, glideTime);

    // 2. Left Stick Vertical (Collective) -> Breath/Bow Sustain + Discrete Note Articulation Pulse
    const breath = Math.abs(sticks.col);
    const baseLeadAmp = breath > 0.04 ? Math.min(0.36, Math.pow(breath, 1.15) * 0.36) : 0.0001;
    const articulatedAmp = breath > 0.04 ? Math.min(0.52, baseLeadAmp * (1 + this.leadEnvBoost * 0.75)) : 0.0001;
    setSmooth(this.leadGain.gain, articulatedAmp, now, breath > 0.04 ? 0.015 : 0.055);

    // 3. Right Stick Vertical (Elevator) -> 5D Timbre + Transient Filter Pluck on New Notes
    const timbreNorm = Math.max(0, Math.min(1, (-sticks.pitch + 1) * 0.5));
    const transientBright = this.leadEnvBoost * (900 + this.snapAmount * 1400);
    const cutoff = 240 + Math.pow(timbreNorm, 1.6) * 3800 + breath * 850 + transientBright;
    setSmooth(this.leadFilter.frequency, cutoff, now, 0.018);
    setSmooth(this.leadFilter.Q, 1.1 + timbreNorm * 2.1, now, 0.035);

    // 4. Left Stick Horizontal (Rudder) -> Discrete + Legato Chromatic Bass Voice (C2..C4)
    const rudderMag = Math.abs(sticks.yaw);
    const rawBassMidi = 48 + sticks.yaw * 12;
    const nearestBass = Math.round(rawBassMidi);
    const bassMidi = this.magneticMidi(rawBassMidi, Math.min(1, this.snapAmount + 0.12));
    const bassFreq = this.midiToFreq(bassMidi);

    if (this.prevBassNote !== nearestBass) {
      this.prevBassNote = nearestBass;
      this.bassEnvBoost = Math.min(1.0, 0.4 + this.snapAmount * 0.6);
    }
    this.bassEnvBoost *= 0.85;

    const bassGlide = 0.012 + (1 - this.snapAmount) * 0.025;
    setSmooth(this.bassOsc.frequency, bassFreq, now, bassGlide);
    setSmooth(this.bassSub.frequency, bassFreq * 0.5, now, bassGlide);

    const baseBassAmp = rudderMag > 0.06 ? Math.min(0.34, rudderMag * 0.34) : 0.0001;
    const artBassAmp = rudderMag > 0.06 ? Math.min(0.48, baseBassAmp * (1 + this.bassEnvBoost * 0.7)) : 0.0001;
    setSmooth(this.bassGain.gain, artBassAmp, now, rudderMag > 0.06 ? 0.015 : 0.055);
    setSmooth(this.bassFilter.frequency, 210 + rudderMag * 480 + this.bassEnvBoost * 420, now, 0.02);

    // Stereo panorama & ground-effect room depth
    setSmooth(this.panner.pan, Math.max(-0.75, Math.min(0.75, sticks.roll * 0.65)), now, 0.05);
    const aglFt = heli.agl * 3.28084;
    const proximity = Math.max(0, 1 - Math.min(1, aglFt / 45));
    setSmooth(this.reverbSend.gain, 0.14 + proximity * 0.28, now, 0.08);
  }
}
