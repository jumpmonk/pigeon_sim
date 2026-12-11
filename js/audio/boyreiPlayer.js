import { BOYREI_SONG } from './boyreiScore.js';
import { BoyreiGuitar } from './boyreiGuitar.js';
import { BoyreiPercussion } from './boyreiPercussion.js';
import { BoyreiKoraAcoustics } from './boyreiAcoustics.js';
import { getTerrainRegion } from '../core/math.js';

export class BoyreiPlayer {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.guitar = new BoyreiGuitar(ctx, destination);
    this.perc = new BoyreiPercussion(ctx, this.guitar.masterPanner);
    this.kora = new BoyreiKoraAcoustics(ctx, this.guitar.masterPanner);

    this.active = false;
    this.timer = null;
    this.measureIdx = 0;
    this.stepIdx = 0;
    this.nextTime = 0;
    this.prevCol = 0;
    this.prevHold = false;
    this.prevGrounded = true;
    this.lastSnapTime = 0;
    this.lastFlareChordTime = 0;
    this.sticks = { col: 0, yaw: 0, pitch: 0, roll: 0 };
    this.lastSpeedMph = 0;
    this.lastRpm = 2150;
    this.lastHold = false;
    this.lastInverted = false;
    this.lastExposure = 0.7;
  }

  start() {
    if (this.active) return;
    this.active = true;
    this.nextTime = this.ctx.currentTime + 0.05;

    this.timer = setInterval(() => {
      if (!this.active) return;
      while (this.nextTime < this.ctx.currentTime + 0.12) {
        if (this.measureIdx >= BOYREI_SONG.measures.length) {
          this.measureIdx = 0;
          this.stepIdx = 0;
        }
        const dur = this.scheduleStep(this.measureIdx, this.stepIdx, this.nextTime);
        this.nextTime += dur;
        this.stepIdx++;
        if (this.stepIdx >= BOYREI_SONG.measures.at(this.measureIdx).steps.length) {
          this.stepIdx = 0;
          this.measureIdx++;
        }
      }
    }, 35);
  }

  stop() {
    if (!this.active && !this.timer) return;
    this.active = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.guitar.stopAll();
    this.perc.stopAll();
  }

  triggerFlareResolution(rpmNorm) {
    const now = this.ctx.currentTime;
    const root = this.kora.rootMidi;
    Array.of(root - 12, root, root + 4, root + 7, root + 12, root + 16).forEach((midi, idx) => {
      this.kora.pluckString(midi, now + idx * 0.032, Math.min(0.18, 0.09 + rpmNorm * 0.07));
    });
    this.perc.playBass(now, 1.0);
  }

  scheduleStep(mIdx, sIdx, playTime) {
    const measure = BOYREI_SONG.measures.at(mIdx);
    const stepNotes = measure.steps.at(sIdx);
    const pitchTempoShift = 1 - this.sticks.pitch * 0.16;
    const speedFactor = 0.94 + Math.min(0.2, this.lastSpeedMph * 0.0025);
    const rpmFactor = this.lastHold ? Math.max(0.76, this.lastRpm / 2150) : 1.0;
    const effectiveBpm = BOYREI_SONG.defaultBpm * pitchTempoShift * speedFactor * rpmFactor;
    const eighthSec = 60 / effectiveBpm / 2;

    const cyclicActivity = Math.max(Math.abs(this.sticks.pitch), Math.abs(this.sticks.roll), Math.abs(this.sticks.yaw));
    const exposure = this.lastHold ? 0.12 : Math.min(1.0, Math.max(0.25, this.lastExposure + cyclicActivity * 0.45));

    this.perc.scheduleStep(mIdx, sIdx, playTime, eighthSec, exposure);

    const windSpeed = 12 + this.lastSpeedMph * 0.4 + cyclicActivity * 18;
    const holdDiveShimmer = this.lastHold ? Math.min(0.95, (this.lastRpm / 2450) * 0.85) : 0;
    const thermalShimmer = Math.min(
      0.98,
      Math.max(holdDiveShimmer, (this.lastInverted ? 0.55 : 0.15) + Math.max(0, this.sticks.pitch) * 0.5 + Math.abs(this.sticks.yaw) * 0.4)
    );
    const octaveLift = (!this.lastInverted && Math.abs(this.sticks.roll) <= 0.75) ? 0 : 12;

    stepNotes.forEach((n) => {
      if (this.lastHold && n.s > 2 && sIdx % 2 === 1) return;
      const liftedNote = (octaveLift > 0 && n.s <= 2) ? { ...n, f: n.f + octaveLift } : n;
      this.guitar.scheduleNote(liftedNote, BOYREI_SONG, playTime, eighthSec, windSpeed, thermalShimmer);
    });

    return eighthSec;
  }

  update(heli, sticks) {
    this.sticks = { ...sticks };
    this.lastSpeedMph = heli.airspeed * 2.23694;
    this.lastRpm = heli.rpm;
    this.lastHold = heli.hold;
    this.lastInverted = !heli.upright;
    this.lastExposure = Math.max(0.2, Math.min(1.0, (heli.agl / 35) * (heli.rpm / 2150)));

    this.start();
    this.kora.update(heli, sticks, getTerrainRegion());
    this.perc.updateFlightAccents(heli, sticks);

    const now = performance.now();
    const ctxTime = this.ctx.currentTime;
    const rpmNorm = Math.max(0.2, Math.min(1.25, heli.rpm / 2150));
    const aglFt = heli.agl * 3.28084;

    if (heli.hold && !this.prevHold) this.perc.playBass(ctxTime, 0.9);
    this.prevHold = heli.hold;

    const isBottomFlare = heli.hold && !heli.grounded && aglFt < 18 && sticks.col > 0.55 && heli.vy < -1.2;
    const justLandedAuto = heli.hold && heli.grounded && !this.prevGrounded && !heli.crashed;
    if ((isBottomFlare || justLandedAuto) && now - this.lastFlareChordTime > 1200) {
      this.lastFlareChordTime = now;
      this.triggerFlareResolution(rpmNorm);
    }
    this.prevGrounded = heli.grounded;

    const baseAlt = Math.max(0.1, Math.min(0.9, heli.agl / 85));
    const effectiveAlt = Math.max(0.05, Math.min(1.15, (baseAlt + sticks.pitch * 0.45) * rpmNorm));
    const rollPanAngle = sticks.roll * 1.45 + (heli.x / 90) * 0.4;
    const modalTilt = heli.hold ? 1.35 : (heli.upright ? 0.15 : 1.05);
    const angularEnergy = Math.hypot(heli.wx, heli.wy, heli.wz) / 10;
    const yawShimmer = Math.abs(sticks.yaw) * 0.75 + angularEnergy * 0.45;
    const rotorTurbulence = heli.hold ? Math.max(0.35, rpmNorm * 0.85 + yawShimmer) : yawShimmer;
    const canyonEcho = Math.max(0.1, Math.min(0.58, (1 - Math.min(1, heli.agl / 40)) * 0.48 + (heli.hold ? 0.18 : 0)));
    const isAggressive = Math.abs(sticks.col) > 0.55 || Math.abs(sticks.roll) > 0.55 || Math.abs(sticks.pitch) > 0.55 || Math.abs(sticks.yaw) > 0.55;

    this.guitar.applyModulation({
      altitude: effectiveAlt,
      windAngle: rollPanAngle + modalTilt,
      windSpeed: Math.min(45, 12 + this.lastSpeedMph * 0.45 + angularEnergy * 18),
      canyonEcho,
      rotorTurbulence
    }, isAggressive);

    const colDelta = Math.abs(sticks.col - this.prevCol);
    this.prevCol = sticks.col;
    if (colDelta > 0.38 && now - this.lastSnapTime > 150) {
      this.lastSnapTime = now;
      if (sticks.col > 0) this.perc.playBass(ctxTime, 0.95);
      else this.perc.playSlap(ctxTime, 0.95);
    }
  }
}
