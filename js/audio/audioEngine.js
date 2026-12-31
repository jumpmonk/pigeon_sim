function setSmooth(p, v, t, tc) { if (!p) return; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); }
import { RotorSynth } from './rotorSynth.js';
import { WingFlapSynth } from './wingFlapSynth.js';
import { BluesSynth } from './bluesSynth.js';
import { MonkSynth } from './monkSynth.js';
import { SeaboardSynth } from './seaboardSynth.js';
import { TrackFx } from './trackFx.js';
import { BoyreiPlayer } from './boyreiPlayer.js';
import { BufferTrackPlayer } from './bufferTrackPlayer.js';

const MODES = Array.of('off', 'rotor', 'music', 'all');

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.rotor = null;
    this.wingFlap = null;
    this.boyrei = null;
    this.blues = null;
    this.monk = null;
    this.seaboard = null;
    this.trackFx = null;
    this.trackPlayer = null;
    this.trackGain = null;
    this.hasTrack = false;
    this.trackName = '';
    this.builtInTracks = {
      chopin_nocturne: './assets/chopin_nocturne.m4a',
      g3_11: './assets/g3_11.m4a'
    };
    this.boyreiBus = null;
    this.bluesBus = null;
    this.monkBus = null;
    this.seaboardBus = null;
    this.musicGate = null;
    this.master = null;
    this.limiter = null;
    this.mode = 'off';
    this.scaleId = 'monk_everything';
    this.fadeOutUntil = 0;
    this.wasInAir = false;
  }

  ensureContext() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.setValueAtTime(-1.5, this.ctx.currentTime);
      this.limiter.knee.setValueAtTime(6, this.ctx.currentTime);
      this.limiter.ratio.setValueAtTime(12, this.ctx.currentTime);
      this.limiter.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.limiter.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.master = this.ctx.createGain();
      this.master.gain.value = 1.0;
      this.master.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);

      this.rotor = new RotorSynth(this.ctx, this.master);
      this.wingFlap = new WingFlapSynth(this.ctx, this.master);
      this.musicLimiter = this.ctx.createDynamicsCompressor();
      this.musicLimiter.threshold.setValueAtTime(-3.0, this.ctx.currentTime);
      this.musicLimiter.knee.setValueAtTime(6, this.ctx.currentTime);
      this.musicLimiter.ratio.setValueAtTime(10, this.ctx.currentTime);
      this.musicLimiter.attack.setValueAtTime(0.004, this.ctx.currentTime);
      this.musicLimiter.release.setValueAtTime(0.16, this.ctx.currentTime);
      this.musicLimiter.connect(this.master);

      this.musicGate = this.ctx.createGain();
      this.musicGate.gain.value = 0;
      this.musicGate.connect(this.musicLimiter);

      this.trackGain = this.ctx.createGain();
      this.trackGain.gain.value = 0.95;
      this.trackFx = new TrackFx(this.ctx, this.trackGain);
      this.trackPlayer = new BufferTrackPlayer(this.ctx, this.trackFx.input);
      this.trackGain.connect(this.musicGate);

      this.seaboardBus = this.ctx.createGain();
      this.seaboardBus.gain.value = 0;
      this.seaboardBus.connect(this.musicGate);
      this.seaboard = new SeaboardSynth(this.ctx, this.seaboardBus);

      this.monkBus = this.ctx.createGain();
      this.monkBus.gain.value = 0;
      this.monkBus.connect(this.musicGate);
      this.monk = new MonkSynth(this.ctx, this.monkBus);

      this.bluesBus = this.ctx.createGain();
      this.bluesBus.gain.value = 0;
      this.bluesBus.connect(this.musicGate);
      this.blues = new BluesSynth(this.ctx, this.bluesBus);

      this.boyreiBus = this.ctx.createGain();
      this.boyreiBus.gain.value = 0;
      this.boyreiBus.connect(this.musicGate);
      this.boyrei = new BoyreiPlayer(this.ctx, this.boyreiBus);

      this.applyBusRouting();
      if (this.builtInTracks[this.scaleId]) {
        this.trackPlayer.ensureBuffer(this.scaleId, this.builtInTracks[this.scaleId]);
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  async loadAudioFile(file) {
    if (!file) return;
    this.ensureContext();
    this.hasTrack = true;
    this.trackName = file.name;
    await this.trackPlayer.loadFile('track_jam', file);
    this.setScale('track_jam');
  }

  applyBusRouting() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const musicOn = this.mode === 'music' || this.mode === 'all';
    const rotorOn = this.mode === 'rotor' || this.mode === 'all';
    const boyreiActive = musicOn && this.scaleId === 'boyrei';

    if (this.rotor) this.rotor.setEnabled(rotorOn);
    const isBuiltIn = Boolean(this.builtInTracks[this.scaleId]);
    const isTrackActive = musicOn && ((this.scaleId === 'track_jam' && this.hasTrack) || isBuiltIn);
    if (this.trackGain) setSmooth(this.trackGain.gain, isTrackActive ? 0.95 : 0, now, 0.04);
    if (this.seaboardBus) setSmooth(this.seaboardBus.gain, musicOn && this.scaleId === 'seaboard_chromatic' ? 1 : 0, now, 0.03);
    if (this.monkBus) setSmooth(this.monkBus.gain, musicOn && this.scaleId === 'monk_everything' ? 1 : 0, now, 0.03);
    if (this.bluesBus) setSmooth(this.bluesBus.gain, musicOn && this.scaleId === 'blues_elvin' ? 1 : 0, now, 0.03);
    if (this.boyreiBus) setSmooth(this.boyreiBus.gain, boyreiActive ? 1 : 0, now, 0.03);
    if (this.boyrei && !boyreiActive) this.boyrei.stop();
  }

  setSeaboardSnap(pct) { if (this.seaboard) this.seaboard.setSnap(pct); }

  setScale(id) {
    if (this.scaleId !== id) this.trackPlayer?.stop(false);
    this.scaleId = id;
    const builtInUrl = this.builtInTracks[id];
    if (builtInUrl) this.trackPlayer?.ensureBuffer(id, builtInUrl);
    this.applyBusRouting();
  }

  restart() {
    this.fadeOutUntil = 0;
    this.wasInAir = false;
    this.trackPlayer?.stop(false);
    if (this.boyrei) {
      this.boyrei.stop();
      this.boyrei.measureIdx = 0;
      this.boyrei.stepIdx = 0;
    }
    if (this.monk) { this.monk.barIdx = 0; this.monk.beatIdx = 0; }
    if (this.blues) { this.blues.barIdx = 0; this.blues.beatIdx = 0; }
  }

  setMode(mode) {
    this.mode = MODES.includes(mode) ? mode : 'off';
    if (this.mode === 'off') {
      this.trackPlayer?.stop(true);
      if (this.boyrei) this.boyrei.stop();
    }
    this.applyBusRouting();
    return this.mode;
  }

  cycleMode() {
    this.ensureContext();
    const idx = MODES.indexOf(this.mode);
    return this.setMode(MODES[(idx + 1) % MODES.length]);
  }

  sync(heli, sticks, replayPaused = false) {
    if (replayPaused) {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        if (this.rotor) setSmooth(this.rotor.bus.gain, 0, now, 0.025);
        if (this.musicGate) setSmooth(this.musicGate.gain, 0, now, 0.025);
        if (this.seaboard?.isRunning) {
          setSmooth(this.seaboard.leadGain.gain, 0.0001, now, 0.025);
          setSmooth(this.seaboard.bassGain.gain, 0.0001, now, 0.025);
        }
      }
      this.trackPlayer?.stop(true);
      this.boyrei?.stop();
      return;
    }
    if (this.mode === 'off') {
      this.trackPlayer?.stop(true);
      if (this.boyrei) this.boyrei.stop();
      return;
    }
    if (!this.ctx) {
      const hasInput = Math.abs(sticks.col) > 0.05 || Math.abs(sticks.yaw) > 0.05 || Math.abs(sticks.pitch) > 0.05 || Math.abs(sticks.roll) > 0.05;
      if (hasInput) this.ensureContext();
      else return;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();

    if (this.mode === 'rotor' || this.mode === 'all') {
      this.rotor.update(heli, sticks);
      this.wingFlap?.update(heli);
    }

    const inAir = !heli.grounded && !heli.crashed;
    const nowPerf = performance.now();
    if (this.wasInAir && !inAir) this.fadeOutUntil = nowPerf + 3000;
    if (inAir) this.fadeOutUntil = 0;
    this.wasInAir = inAir;

    const modeAllowsMusic = this.mode === 'music' || this.mode === 'all';
    const fadingOut = modeAllowsMusic && !inAir && nowPerf < this.fadeOutUntil;
    const musicWanted = modeAllowsMusic && (inAir || fadingOut);

    setSmooth(this.musicGate.gain, inAir && modeAllowsMusic ? 1 : 0, this.ctx.currentTime, inAir ? 0.02 : 1.0);

    const builtInUrl = this.builtInTracks[this.scaleId];
    if (builtInUrl) this.trackPlayer.ensureBuffer(this.scaleId, builtInUrl);

    const isBufferTrack = this.scaleId === 'track_jam' || Boolean(builtInUrl);
    if (musicWanted && isBufferTrack) this.trackPlayer.play(this.scaleId);
    else if (this.trackPlayer.isPlaying) this.trackPlayer.stop(true);

    if (!musicWanted) {
      if (this.boyrei) this.boyrei.stop();
      return;
    }

    if (isBufferTrack) this.trackFx.update(heli, sticks, this.trackPlayer, this.scaleId);
    else if (this.scaleId === 'seaboard_chromatic') this.seaboard.update(heli, sticks);
    else if (this.scaleId === 'monk_everything') this.monk.update(heli, sticks);
    else if (this.scaleId === 'blues_elvin') this.blues.update(heli, sticks);
    else if (this.scaleId === 'boyrei') this.boyrei.update(heli, sticks);
  }
}
