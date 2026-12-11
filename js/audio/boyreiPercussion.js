const MANDE_PATTERN = {
  call: Array.of('B', '.', 'O', 'S', 'O', '.', 'B', 'S', 'B', '.', 'O', 'S', 'O', 'S', 'B', '.'),
  resp: Array.of('B', '.', 'O', 'S', 'O', 'O', 'B', 'B', 'B', 'S', 'O', 'S', 'S', 'O', 'B', 'S')
};
const BALAFON_INTERVALS = Array.of(0, 2, 4, 7, 9, 12, 14, 16);
const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class BoyreiPercussion {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.dest = destination;
    this.rootMidi = 60;
    this.noiseBuffer = null;
    this.activeNodes = Array.of();
    this.barIdx = 0;
    this.lastBalafonTime = 0;
    this.lastTamaTime = 0;
    this.prevPitch = 0;
    this.prevRoll = 0;
  }

  ensureNoiseBuffer() {
    if (this.noiseBuffer) return;
    const len = Math.floor(this.ctx.sampleRate * 0.3);
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  playBass(time, vel = 1.0) {
    const osc = this.ctx.createOscillator();
    const click = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, time);
    osc.frequency.exponentialRampToValueAtTime(76, time + 0.085);
    osc.frequency.exponentialRampToValueAtTime(58, time + 0.28);
    click.type = 'triangle';
    click.frequency.setValueAtTime(290, time);
    click.frequency.exponentialRampToValueAtTime(90, time + 0.04);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.58 * vel, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
    osc.connect(gain);
    click.connect(gain);
    gain.connect(this.dest);
    osc.start(time);
    click.start(time);
    osc.stop(time + 0.32);
    click.stop(time + 0.06);
    this.activeNodes.push(osc, click, gain);
  }

  playOpenTone(time, vel = 0.9) {
    const osc = this.ctx.createOscillator();
    const over = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(285, time);
    osc.frequency.exponentialRampToValueAtTime(225, time + 0.14);
    over.type = 'sine';
    over.frequency.setValueAtTime(570, time);
    over.frequency.exponentialRampToValueAtTime(440, time + 0.09);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.42 * vel, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.17);
    osc.connect(gain);
    over.connect(gain);
    gain.connect(this.dest);
    osc.start(time);
    over.start(time);
    osc.stop(time + 0.19);
    over.stop(time + 0.12);
    this.activeNodes.push(osc, over, gain);
  }

  playSlap(time, vel = 0.95) {
    this.ensureNoiseBuffer();
    const shell = this.ctx.createOscillator();
    const shellGain = this.ctx.createGain();
    shell.type = 'triangle';
    shell.frequency.setValueAtTime(520, time);
    shell.frequency.exponentialRampToValueAtTime(230, time + 0.065);
    shellGain.gain.setValueAtTime(0.001, time);
    shellGain.gain.linearRampToValueAtTime(0.35 * vel, time + 0.003);
    shellGain.gain.exponentialRampToValueAtTime(0.001, time + 0.075);
    shell.connect(shellGain);
    shellGain.connect(this.dest);
    shell.start(time);
    shell.stop(time + 0.085);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2150, time);
    bp.Q.setValueAtTime(1.5, time);
    const slapGain = this.ctx.createGain();
    slapGain.gain.setValueAtTime(0.001, time);
    slapGain.gain.linearRampToValueAtTime(0.48 * vel, time + 0.002);
    slapGain.gain.exponentialRampToValueAtTime(0.001, time + 0.075);
    noise.connect(bp);
    bp.connect(slapGain);
    slapGain.connect(this.dest);
    noise.start(time);
    noise.stop(time + 0.085);
    this.activeNodes.push(shell, noise, slapGain);
  }

  triggerVoice(voice, time, vel, exposure) {
    if (voice === 'B') { this.playBass(time, vel * (0.75 + exposure * 0.25)); return 'B'; }
    if (voice === 'O' && exposure >= 0.36) { this.playOpenTone(time, vel * Math.min(1, exposure + 0.2)); return 'O'; }
    if (voice === 'S' && exposure >= 0.62) { this.playSlap(time, vel * Math.min(1, exposure + 0.15)); return 'S'; }
    return null;
  }

  scheduleStep(measureIdx, stepIdx, time, eighthSec, exposure = 1.0) {
    const grid = measureIdx % 2 === 1 ? MANDE_PATTERN.resp : MANDE_PATTERN.call;
    const s1 = grid.at(stepIdx * 2);
    const s2 = grid.at(stepIdx * 2 + 1);
    const p1 = s1 && s1 !== '.' ? this.triggerVoice(s1, time, 0.95, exposure) : null;
    const p2 = s2 && s2 !== '.' ? this.triggerVoice(s2, time + eighthSec * 0.5, 0.72, exposure) : null;
    return p1 || p2;
  }

  playTalkingDrum(upward = true, intensity = 0.8) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(upward ? 135 : 245, now);
    osc.frequency.exponentialRampToValueAtTime(upward ? 265 : 118, now + 0.19);
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(220, now);
    bp.Q.value = 2.4;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(Math.min(0.28, 0.12 + intensity * 0.14), now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.dest);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  playBalafonBar(midi, velocity = 0.12) {
    const now = this.ctx.currentTime;
    const fund = this.ctx.createOscillator();
    const over = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const hz = midiToFreq(midi);
    fund.type = 'sine';
    over.type = 'triangle';
    fund.frequency.setValueAtTime(hz, now);
    over.frequency.setValueAtTime(hz * 4.0, now);
    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.22, now);
    overGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(velocity, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    fund.connect(gain);
    over.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.dest);
    fund.start(now);
    over.start(now);
    fund.stop(now + 0.26);
    over.stop(now + 0.26);
  }

  updateFlightAccents(heli, sticks) {
    const now = performance.now();
    const dPitch = sticks.pitch - this.prevPitch;
    const dRoll = sticks.roll - this.prevRoll;
    this.prevPitch = sticks.pitch;
    this.prevRoll = sticks.roll;

    const snapMag = Math.max(Math.abs(dPitch), Math.abs(dRoll));
    if (snapMag > 0.34 && now - this.lastTamaTime > 175) {
      this.lastTamaTime = now;
      this.playTalkingDrum(dPitch + dRoll >= 0, Math.min(1, snapMag));
    }

    const yawMag = Math.abs(sticks.yaw);
    if (yawMag > 0.32 && !heli.grounded) {
      const intervalMs = Math.max(78, 210 - yawMag * 125);
      if (now - this.lastBalafonTime >= intervalMs) {
        this.lastBalafonTime = now;
        this.barIdx = (this.barIdx + (sticks.yaw > 0 ? 2 : -2) + BALAFON_INTERVALS.length) % BALAFON_INTERVALS.length;
        const midi = this.rootMidi + BALAFON_INTERVALS.at(this.barIdx) + (heli.upright ? 0 : 12);
        this.playBalafonBar(midi, 0.08 + yawMag * 0.08);
      }
    }
  }

  stopAll() {
    this.activeNodes.forEach((n) => {
      try { if (typeof n.stop === 'function') n.stop(); n.disconnect(); } catch (_) {}
    });
    this.activeNodes = Array.of();
  }
}
