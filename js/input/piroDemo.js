import { getLaunchPadState } from '../core/launchPad.js';

export class PiroDemo {
  constructor() {
    this.active = false;
    this.t = 0;
    this.psi = 0;
    this.targetY = 0;
    this.btn = null;
  }

  toggle(heli) {
    this.setActive(!this.active, heli);
    return this.active;
  }

  setActive(next, heli = null) {
    this.active = Boolean(next);
    if (this.active) {
      this.t = 0;
      this.psi = 0;
      if (heli) {
        // Align cleanly tail-in upright before starting Nick Maxwell's 4-orientation cycle
        heli.levelAttitude(getLaunchPadState().heading);
        this.targetY = Math.max(heli.y, heli.pilotPos.y + 2.5);
      } else {
        this.targetY = 10;
      }
    }
    if (this.btn) {
      this.btn.classList.toggle('active-ok', this.active);
      this.btn.textContent = this.active ? 'Piro: ON' : 'Piro';
    }
  }

  unshapeExpo(targetNorm, expoPct) {
    const clamped = Math.max(-1, Math.min(1, targetNorm));
    const expo = Math.max(-0.45, Math.min(0.85, (Number(expoPct) || 0) / 100));
    if (Math.abs(expo) < 1e-4) return clamped;
    const targetMag = Math.abs(clamped);
    let lo = 0, hi = 1;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) * 0.5;
      const val = mid * (1 - expo) + Math.pow(mid, 3) * expo;
      if (val < targetMag) lo = mid; else hi = mid;
    }
    return Math.sign(clamped) * ((lo + hi) * 0.5);
  }

  step(dt, heli, cfg, rawSticks) {
    if (!this.active) return rawSticks;

    const manualInput = Math.max(
      Math.abs(rawSticks.roll),
      Math.abs(rawSticks.pitch),
      Math.abs(rawSticks.yaw)
    );
    if (manualInput > 0.18 && this.t > 0.25) {
      this.setActive(false);
      return rawSticks;
    }

    this.t += dt;

    const rpmNorm = Math.max(0.45, Math.min(1.10, heli.rpm / 2250));
    const yawRateDeg = 165.0; // steady right-rudder pirouette (~2.18s per 360 deg, ~0.54s per 90 deg step)
    const yawRateRad = (yawRateDeg * Math.PI) / 180;

    // Right rudder = negative yaw in Mode 2 body frame
    const yawNorm = -Math.min(1, yawRateDeg / Math.max(180, heli.yawRateDeg * rpmNorm));
    const maxCyclicRad = Math.max(180, heli.cyclicRateDeg * rpmNorm) * (Math.PI / 180);

    // Track accumulated right-yaw angle (positive psi = clockwise rotation)
    this.psi += heli.wy * dt;

    // Nick Maxwell 4-quadrant technique:
    // Each 90-deg (PI/2) yaw quadrant has a crisp 180-deg half-flip during the first 60%
    // followed by a brief flat hover pause during the final 40% of the 90-deg turn.
    const halfPi = Math.PI * 0.5;
    const absPsi = Math.abs(this.psi);
    const quadPhase = (absPsi % halfPi) / halfPi; // 0 -> 1 inside each 90-deg step
    const flipFrac = 0.62;
    let flipRateRad = 0;
    if (quadPhase < flipFrac) {
      const u = quadPhase / flipFrac; // 0 -> 1
      const flipDur = (halfPi * flipFrac) / Math.max(0.4, yawRateRad);
      // Raised-cosine velocity pulse whose integral equals exact PI (180-deg half flip)
      flipRateRad = (Math.PI / flipDur) * (1 - Math.cos(2 * Math.PI * u));
    }

    // Counter-rotate cyclic axis by accumulated yaw so every half-flip stays aligned
    // with the world flip plane across all 4 orientations (Tail-in -> Right-side -> Nose-in -> Left-side)
    const flipNorm = Math.min(1, flipRateRad / maxCyclicRad);
    const pitchNorm = Math.cos(this.psi) * flipNorm;
    const rollNorm = Math.sin(this.psi) * flipNorm;

    // Synchronize collective with mast vertical projection + gentle altitude hold
    const hoverNorm = (2.35 / Math.max(8, heli.maxCollectiveDeg)) / (rpmNorm * rpmNorm);
    const mastY = heli.mastWorld ? heli.mastWorld[1] : 1.0;
    const altErr = this.targetY - heli.y;
    const colNorm = Math.max(-1, Math.min(1, (hoverNorm + altErr * 0.22 - heli.vy * 0.08) * mastY));

    return {
      col: this.unshapeExpo(colNorm, heli.collectiveExpo),
      yaw: this.unshapeExpo(yawNorm, heli.yawExpo),
      pitch: this.unshapeExpo(pitchNorm, heli.cyclicExpo),
      roll: this.unshapeExpo(rollNorm, heli.cyclicExpo)
    };
  }
}
