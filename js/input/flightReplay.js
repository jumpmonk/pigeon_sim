import { terrainHeight } from '../core/math.js';
import { getLaunchPadState } from '../core/launchPad.js';

export class FlightReplay {
  constructor() {
    this.frames = [];
    this.meta = null;
    this.active = false;
    this.paused = false;
    this.loop = true;
    this.cursor = 0;
    this.speed = 1.0;
    this.stepAccum = 0;
    this.originOffset = { x: 0, y: 0, z: 0 };
  }

  loadPayload(payload) {
    const list = Array.isArray(payload?.frames) ? payload.frames : [];
    if (list.length < 2) throw new Error('Replay file has no valid frames');
    this.frames = list;
    this.meta = payload.meta || {};
    this.cursor = 0;
    this.stepAccum = 0;
    this.active = true;
    this.paused = false;

    const p0 = Array.isArray(list[0]?.p) ? list[0].p : Array.of(0, 14, 0);
    const pad = getLaunchPadState();
    const padGround = terrainHeight(pad.x, pad.z);
    const isCvSource = Boolean(this.meta?.sourceFps || this.meta?.fitRmseMeters !== undefined);
    if (isCvSource) {
      this.originOffset = {
        x: pad.x - (Number(p0[0]) || 0),
        y: (padGround + 6.0) - (Number(p0[1]) || 14),
        z: pad.z - (Number(p0[2]) || 0)
      };
    } else {
      this.originOffset = { x: 0, y: 0, z: 0 };
    }
    return this.frames.length;
  }

  togglePause() {
    if (!this.active) return false;
    this.paused = !this.paused;
    return this.paused;
  }

  seekSeconds(sec, heli = null) {
    if (!this.active || this.frames.length === 0) return;
    const dt = Number(this.meta?.fixedDt) || (1 / 240);
    const idx = Math.max(0, Math.min(this.frames.length - 1, Math.round((Number(sec) || 0) / dt)));
    this.cursor = idx;
    this.stepAccum = 0;
    if (heli) this.applyFrame(heli, this.frames[idx]);
  }

  seekFraction(frac, heli = null) {
    if (!this.active || this.frames.length === 0) return;
    const clamped = Math.max(0, Math.min(1, Number(frac) || 0));
    this.stepAccum = 0;
    this.cursor = Math.min(this.frames.length - 1, Math.round(clamped * (this.frames.length - 1)));
    if (heli) this.applyFrame(heli, this.frames[this.cursor]);
  }

  getProgress() {
    if (!this.active || this.frames.length < 2) return { frac: 0, currentSec: 0, totalSec: 0 };
    const dt = Number(this.meta?.fixedDt) || (1 / 240);
    const cur = this.frames[this.cursor];
    const last = this.frames[this.frames.length - 1];
    const currentSec = typeof cur?.t === 'number' ? cur.t : this.cursor * dt;
    const totalSec = typeof last?.t === 'number' ? last.t : (this.frames.length - 1) * dt;
    return {
      frac: this.cursor / (this.frames.length - 1),
      currentSec,
      totalSec
    };
  }

  stop() {
    this.active = false;
    this.paused = false;
    this.cursor = 0;
  }

  applyFrame(heli, f) {
    if (!f) return { col: 0, yaw: 0, pitch: 0, roll: 0 };

    if (Array.isArray(f.p) && f.p.length === 3) {
      heli.x = (Number(f.p[0]) || 0) + this.originOffset.x;
      heli.z = (Number(f.p[2]) || 0) + this.originOffset.z;
      const groundY = terrainHeight(heli.x, heli.z);
      const rawY = (Number(f.p[1]) || 14) + this.originOffset.y;
      heli.y = Math.max(groundY + 0.28, rawY);
      heli.agl = Math.max(0, heli.y - (groundY + 0.28));
    }
    if (Array.isArray(f.v) && f.v.length === 3) {
      heli.vx = Number(f.v[0]) || 0;
      heli.vy = Number(f.v[1]) || 0;
      heli.vz = Number(f.v[2]) || 0;
      heli.airspeed = Math.hypot(heli.vx, heli.vy, heli.vz);
    }
    if (Array.isArray(f.w) && f.w.length === 3) {
      heli.wx = Number(f.w[0]) || 0;
      heli.wy = Number(f.w[1]) || 0;
      heli.wz = Number(f.w[2]) || 0;
    }
    if (Array.isArray(f.q) && f.q.length === 4) {
      heli.q[0] = Number(f.q[0]) || 1;
      heli.q[1] = Number(f.q[1]) || 0;
      heli.q[2] = Number(f.q[2]) || 0;
      heli.q[3] = Number(f.q[3]) || 0;
    }
    if (Array.isArray(f.m) && f.m.length === 3) {
      heli.mastWorld = Array.of(Number(f.m[0]) || 0, Number(f.m[1]) || 1, Number(f.m[2]) || 0);
    }

    heli.collectiveDeg = Number(f.colDeg) || 0;
    heli.rpm = Number(f.rpm) || heli.targetRpm || 2300;
    heli.upright = f.up !== undefined ? Boolean(f.up) : (heli.mastWorld?.[1] ?? 1) >= 0;
    heli.grounded = Boolean(f.gnd) || heli.agl <= 0.02;
    heli.crashed = false;

    const s = Array.isArray(f.s) && f.s.length === 4 ? f.s : Array.of(0, 0, 0, 0);
    return {
      col: Number(s[0]) || 0,
      yaw: Number(s[1]) || 0,
      pitch: Number(s[2]) || 0,
      roll: Number(s[3]) || 0
    };
  }

  step(heli) {
    if (!this.active || this.frames.length === 0) return null;
    const sticks = this.applyFrame(heli, this.frames[this.cursor]);

    if (!this.paused) {
      this.stepAccum += Math.max(0.05, Number(this.speed) || 1.0);
      while (this.stepAccum >= 1.0) {
        this.stepAccum -= 1.0;
        this.cursor += 1;
        if (this.cursor >= this.frames.length) {
          if (this.loop) this.cursor = 0;
          else {
            this.cursor = this.frames.length - 1;
            this.paused = true;
            break;
          }
        }
      }
    }

    return sticks;
  }
}
