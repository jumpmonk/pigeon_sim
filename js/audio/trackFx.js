// Flight-Controlled Real-Time Track DSP Processor (DJ Isolator Filter, Dub Echo, Stereo Pan & Tape Bend)
export class TrackFx {
  constructor(ctx, destination) {
    this.ctx = ctx;

    // 1. DJ Isolator Low-Pass & High-Pass Filters
    this.lpFilter = ctx.createBiquadFilter();
    this.lpFilter.type = 'lowpass';
    this.lpFilter.frequency.value = 20000;
    this.lpFilter.Q.value = 0.8;

    this.hpFilter = ctx.createBiquadFilter();
    this.hpFilter.type = 'highpass';
    this.hpFilter.frequency.value = 20;
    this.hpFilter.Q.value = 0.7;

    // 2. Sub-Bass Punch EQ (driven by positive collective)
    this.bassEq = ctx.createBiquadFilter();
    this.bassEq.type = 'lowshelf';
    this.bassEq.frequency.value = 110;
    this.bassEq.gain.value = 0;

    // 3. Stereo Panner (driven by Aileron)
    this.panner = ctx.createStereoPanner();
    this.panner.pan.value = 0;

    // 4. Dub Tape Echo Send (driven by Elevator & Inverted Flight)
    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = 0.34;
    this.feedback = ctx.createGain();
    this.feedback.gain.value = 0.38;
    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 2400;
    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = 0;

    this.delay.connect(this.delayFilter);
    this.delayFilter.connect(this.feedback);
    this.feedback.connect(this.delay);
    this.delayFilter.connect(this.wetGain);
    this.wetGain.connect(this.panner);

    // Dry + Wet Signal Chain
    this.input = this.lpFilter;
    this.lpFilter.connect(this.hpFilter);
    this.hpFilter.connect(this.bassEq);
    this.bassEq.connect(this.panner);
    this.bassEq.connect(this.delay);
    this.panner.connect(destination);
  }

  update(heli, sticks, trackEl) {
    const now = this.ctx.currentTime;

    // 1. Collective & Throttle Hold -> Isolator Filter & Bass Boost
    if (heli.hold) {
      // Autorotation dub breakdown: muffled low-pass + lush echo
      this.lpFilter.frequency.setTargetAtTime(420, now, 0.06);
      this.lpFilter.Q.setTargetAtTime(2.6, now, 0.06);
      this.hpFilter.frequency.setTargetAtTime(20, now, 0.05);
      this.bassEq.gain.setTargetAtTime(3.0, now, 0.06);
    } else if (sticks.col < -0.08) {
      // Negative collective -> smooth low-pass sweep down to 240 Hz
      const norm = Math.min(1, (-sticks.col - 0.08) / 0.92);
      const cutoff = 20000 * Math.pow(240 / 20000, norm);
      this.lpFilter.frequency.setTargetAtTime(cutoff, now, 0.035);
      this.lpFilter.Q.setTargetAtTime(0.8 + norm * 3.2, now, 0.05);
      this.hpFilter.frequency.setTargetAtTime(20, now, 0.04);
      this.bassEq.gain.setTargetAtTime(norm * 4.5, now, 0.05);
    } else if (sticks.col > 0.08) {
      // Positive collective -> full clarity + sub-bass punch + slight high-pass tighten at extremes
      const norm = Math.min(1, (sticks.col - 0.08) / 0.92);
      this.lpFilter.frequency.setTargetAtTime(20000, now, 0.04);
      this.lpFilter.Q.setTargetAtTime(0.8, now, 0.05);
      this.hpFilter.frequency.setTargetAtTime(20 + Math.pow(norm, 2.2) * 180, now, 0.04);
      this.bassEq.gain.setTargetAtTime(norm * 5.0, now, 0.05);
    } else {
      this.lpFilter.frequency.setTargetAtTime(20000, now, 0.04);
      this.lpFilter.Q.setTargetAtTime(0.8, now, 0.05);
      this.hpFilter.frequency.setTargetAtTime(20, now, 0.04);
      this.bassEq.gain.setTargetAtTime(0, now, 0.05);
    }

    // 2. Right Stick Aileron -> Stereo Panorama
    this.panner.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, sticks.roll * 0.85)), now, 0.04);

    // 3. Right Stick Elevator & Inverted Attitude -> Dub Echo Throw
    const elevMag = Math.abs(sticks.pitch);
    const invBonus = heli.upright ? 0 : 0.22;
    const holdBonus = heli.hold ? 0.35 : 0;
    const wet = Math.min(0.62, (elevMag > 0.12 ? (elevMag - 0.12) * 0.58 : 0) + invBonus + holdBonus);
    this.wetGain.gain.setTargetAtTime(wet, now, 0.05);
    this.feedback.gain.setTargetAtTime(heli.hold ? 0.52 : 0.36 + elevMag * 0.18, now, 0.06);

    // 4. Left Stick Rudder -> Subtle Vinyl / Tape Pitch & Speed Bend (±8%)
    if (trackEl && !trackEl.paused) {
      const targetRate = Math.abs(sticks.yaw) > 0.08 ? 1.0 + sticks.yaw * 0.08 : 1.0;
      if (Math.abs(trackEl.playbackRate - targetRate) > 0.003) {
        trackEl.playbackRate = targetRate;
      }
    }
  }
}
