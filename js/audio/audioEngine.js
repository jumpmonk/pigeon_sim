import { RotorSynth } from './rotorSynth.js';
import { BluesSynth } from './bluesSynth.js';
import { MonkSynth } from './monkSynth.js';
import { SeaboardSynth } from './seaboardSynth.js';
import { TrackFx } from './trackFx.js';
import { BoyreiPlayer } from './boyreiPlayer.js';

const MODES = Array.of('off', 'rotor', 'music', 'all');

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.rotor = null;
    this.boyrei = null;
    this.blues = null;
    this.monk = null;
    this.seaboard = null;
    this.trackFx = null;

    this.trackEl = null;
    this.trackSource = null;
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

      this.bluesBus = this.ctx.createGain();
      this.bluesBus.gain.value = 0;
      this.bluesBus.connect(this.musicGate);
      this.blues = new BluesSynth(this.ctx, this.bluesBus);

      this.boyreiBus = this.ctx.createGain();
      this.boyreiBus.gain.value = 0;
      this.boyreiBus.connect(this.musicGate);
      this.boyrei = new BoyreiPlayer(this.ctx, this.boyreiBus);

      this.applyBusRouting();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  loadAudioFile(file) {
    if (!file) return;
    this.ensureContext();
    if (this.trackEl.src && this.trackEl.src.startsWith('blob:')) {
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
    const boyreiActive = musicOn && this.scaleId === 'boyrei';

    if (this.rotor) this.rotor.setEnabled(rotorOn);
    const isBuiltIn = Boolean(this.builtInTracks[this.scaleId]);
    const isTrackActive = musicOn && ((this.scaleId === 'track_jam' && this.hasTrack) || isBuiltIn);
    if (this.trackGain) this.trackGain.gain.setTargetAtTime(isTrackActive ? 0.95 : 0, now, 0.04);
    if (this.seaboardBus) this.seaboardBus.gain.setTargetAtTime(musicOn && this.scaleId === 'seaboard_chromatic' ? 1 : 0, now, 0.03);
    if (this.monkBus) this.monkBus.gain.setTargetAtTime(musicOn && this.scaleId === 'monk_everything' ? 1 : 0, now, 0.03);
    if (this.bluesBus) this.bluesBus.gain.setTargetAtTime(musicOn && this.scaleId === 'blues_elvin' ? 1 : 0, now, 0.03);
    if (this.boyreiBus) this.boyreiBus.gain.setTargetAtTime(boyreiActive ? 1 : 0, now, 0.03);
    if (this.boyrei && !boyreiActive) this.boyrei.stop();
  }

  setSeaboardSnap(pct) {
    if (this.seaboard) this.seaboard.setSnap(pct);
  }

  setScale(id) {
    const builtInUrl = this.builtInTracks[id];
    if (builtInUrl && this.trackEl && !this.trackEl.src.endsWith(builtInUrl.replace('./', ''))) {
      if (this.trackEl.src && this.trackEl.src.startsWith('blob:')) URL.revokeObjectURL(this.trackEl.src);
      this.trackEl.src = builtInUrl;
    }
    this.scaleId = id;
    this.applyBusRouting();
  }

  setMode(mode) {
    this.mode = MODES.includes(mode) ? mode : 'off';
    if (this.mode === 'off') {
      if (this.trackEl && !this.trackEl.paused) this.trackEl.pause();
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

  sync(heli, sticks) {
    if (this.mode === 'off') {
      if (this.trackEl && !this.trackEl.paused) this.trackEl.pause();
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
    }

    const inAir = !heli.grounded && !heli.crashed;
    const nowPerf = performance.now();
    if (this.wasInAir && !inAir) {
      this.fadeOutUntil = nowPerf + 3000;
    }
    if (inAir) {
      this.fadeOutUntil = 0;
    }
    this.wasInAir = inAir;

    const modeAllowsMusic = this.mode === 'music' || this.mode === 'all';
    const fadingOut = modeAllowsMusic && !inAir && nowPerf < this.fadeOutUntil;
    const musicWanted = modeAllowsMusic && (inAir || fadingOut);

    // 0.02s fast attack on liftoff; 1.0s time-constant (~3.0s full fade-out) on landing or crash
    this.musicGate.gain.setTargetAtTime(inAir && modeAllowsMusic ? 1 : 0, this.ctx.currentTime, inAir ? 0.02 : 1.0);

    const builtInUrl = this.builtInTracks[this.scaleId];
    if (this.trackEl && (this.hasTrack || builtInUrl)) {
      if (builtInUrl && !this.trackEl.src.endsWith(builtInUrl.replace('./', ''))) {
        this.trackEl.src = builtInUrl;
      }
      const shouldPlayTrack = musicWanted && (this.scaleId === 'track_jam' || Boolean(builtInUrl));
      if (shouldPlayTrack && this.trackEl.paused) {
        this.trackEl.play().catch(() => {});
      } else if (!shouldPlayTrack && !this.trackEl.paused) {
        this.trackEl.pause();
      }
    }

    if (!musicWanted) {
      if (this.boyrei) this.boyrei.stop();
      return;
    }

    if (this.scaleId === 'track_jam' || Boolean(this.builtInTracks[this.scaleId])) {
      this.trackFx.update(heli, sticks, this.trackEl);
    } else if (this.scaleId === 'seaboard_chromatic') {
      this.seaboard.update(heli, sticks);
    } else if (this.scaleId === 'monk_everything') {
      this.monk.update(heli, sticks);
    } else if (this.scaleId === 'blues_elvin') {
      this.blues.update(heli, sticks);
    } else if (this.scaleId === 'boyrei') {
      this.boyrei.update(heli, sticks);
    }
  }
}
