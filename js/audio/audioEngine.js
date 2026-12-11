import { RotorSynth } from './rotorSynth.js';
import { KoraSynth } from './koraSynth.js';
import { BluesSynth } from './bluesSynth.js';
import { MonkSynth } from './monkSynth.js';
import { MingusSynth } from './mingusSynth.js';
import { SeaboardSynth } from './seaboardSynth.js';
import { TrackFx } from './trackFx.js';

const MODES = Array.of('off', 'rotor', 'music', 'all');

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.rotor = null;
    this.kora = null;
    this.blues = null;
    this.monk = null;
    this.mingus = null;
    this.seaboard = null;
    this.trackFx = null;

    this.trackEl = null;
    this.trackSource = null;
    this.trackGain = null;
    this.hasTrack = false;
    this.trackName = '';

    this.koraBus = null;
    this.bluesBus = null;
    this.monkBus = null;
    this.mingusBus = null;
    this.seaboardBus = null;

    this.musicGate = null;
    this.master = null;
    this.limiter = null;
    this.mode = 'off';
    this.scaleId = 'monk_everything';
  }

  ensureContext() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();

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

      this.musicGate = this.ctx.createGain();
      this.musicGate.gain.value = 0;
      this.musicGate.connect(this.master);

      this.trackEl = new Audio();
      this.trackEl.loop = true;
      this.trackEl.crossOrigin = 'anonymous';
      this.trackSource = this.ctx.createMediaElementSource(this.trackEl);
      this.trackGain = this.ctx.createGain();
      this.trackGain.gain.value = 0.95;

      this.trackFx = new TrackFx(this.ctx, this.trackGain);
      this.trackSource.connect(this.trackFx.input);
      this.trackGain.connect(this.musicGate);

      this.seaboardBus = this.ctx.createGain();
      this.seaboardBus.gain.value = 0;
      this.seaboardBus.connect(this.musicGate);
      this.seaboard = new SeaboardSynth(this.ctx, this.seaboardBus);

      this.monkBus = this.ctx.createGain();
      this.monkBus.gain.value = 0;
      this.monkBus.connect(this.musicGate);
      this.monk = new MonkSynth(this.ctx, this.monkBus);

      this.mingusBus = this.ctx.createGain();
      this.mingusBus.gain.value = 0;
      this.mingusBus.connect(this.musicGate);
      this.mingus = new MingusSynth(this.ctx, this.mingusBus);

      this.bluesBus = this.ctx.createGain();
      this.bluesBus.gain.value = 0;
      this.bluesBus.connect(this.musicGate);
      this.blues = new BluesSynth(this.ctx, this.bluesBus);

      this.koraBus = this.ctx.createGain();
      this.koraBus.gain.value = 0;
      this.koraBus.connect(this.musicGate);
      this.kora = new KoraSynth(this.ctx, this.koraBus);
      this.kora.setScale(this.scaleId);

      this.applyBusRouting();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  loadAudioFile(file) {
    if (!file) return;
    this.ensureContext();
    if (this.trackEl.src) {
      URL.revokeObjectURL(this.trackEl.src);
    }
    this.trackEl.src = URL.createObjectURL(file);
    this.hasTrack = true;
    this.trackName = file.name;
    this.setScale('track_jam');
  }

  applyBusRouting() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const musicOn = this.mode === 'music' || this.mode === 'all';
    const rotorOn = this.mode === 'rotor' || this.mode === 'all';

    if (this.rotor) this.rotor.setEnabled(rotorOn);
    if (this.trackGain) this.trackGain.gain.setTargetAtTime(musicOn && this.scaleId === 'track_jam' && this.hasTrack ? 0.95 : 0, now, 0.04);
    if (this.seaboardBus) this.seaboardBus.gain.setTargetAtTime(musicOn && this.scaleId === 'seaboard_chromatic' ? 1 : 0, now, 0.03);
    if (this.monkBus) this.monkBus.gain.setTargetAtTime(musicOn && this.scaleId === 'monk_everything' ? 1 : 0, now, 0.03);
    if (this.mingusBus) this.mingusBus.gain.setTargetAtTime(musicOn && this.scaleId === 'mingus_soul' ? 1 : 0, now, 0.03);
    if (this.bluesBus) this.bluesBus.gain.setTargetAtTime(musicOn && this.scaleId === 'blues_elvin' ? 1 : 0, now, 0.03);
    if (this.koraBus) this.koraBus.gain.setTargetAtTime(musicOn && (this.scaleId === 'boyrei' || this.scaleId === 'jarabi') ? 1 : 0, now, 0.03);
  }

  setSeaboardSnap(pct) {
    if (this.seaboard) this.seaboard.setSnap(pct);
  }

  setScale(id) {
    this.scaleId = id;
    if (this.kora) this.kora.setScale(id);
    this.applyBusRouting();
  }

  setMode(mode) {
    this.mode = MODES.includes(mode) ? mode : 'off';
    if (this.mode === 'off' && this.trackEl && !this.trackEl.paused) {
      this.trackEl.pause();
    }
    this.applyBusRouting();
    return this.mode;
  }

  cycleMode() {
    this.ensureContext();
    const idx = MODES.indexOf(this.mode);
    return this.setMode(MODES[(idx + 1) % MODES.length]);
  }

  sync(heli, sticks) {
    if (this.mode === 'off') {
      if (this.trackEl && !this.trackEl.paused) this.trackEl.pause();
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
    }

    const inAir = !heli.grounded && !heli.crashed;
    const musicWanted = (this.mode === 'music' || this.mode === 'all') && inAir;
    this.musicGate.gain.setTargetAtTime(musicWanted ? 1 : 0, this.ctx.currentTime, inAir ? 0.02 : 0.33);

    if (this.trackEl && this.hasTrack) {
      const shouldPlayTrack = musicWanted && this.scaleId === 'track_jam';
      if (shouldPlayTrack && this.trackEl.paused) {
        this.trackEl.play().catch(() => {});
      } else if (!shouldPlayTrack && !this.trackEl.paused) {
        this.trackEl.pause();
      }
    }

    if (!musicWanted) return;

    if (this.scaleId === 'track_jam') {
      this.trackFx.update(heli, sticks, this.trackEl);
    } else if (this.scaleId === 'seaboard_chromatic') {
      this.seaboard.update(heli, sticks);
    } else if (this.scaleId === 'monk_everything') {
      this.monk.update(heli, sticks);
    } else if (this.scaleId === 'mingus_soul') {
      this.mingus.update(heli, sticks);
    } else if (this.scaleId === 'blues_elvin') {
      this.blues.update(heli, sticks);
    } else {
      this.kora.update(heli, sticks);
    }
  }
}
