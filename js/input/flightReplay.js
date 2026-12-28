import { terrainHeight } from '../core/math.js';

export class FlightReplay {
  constructor() {
    this.frames = [];
    this.meta = null;
    this.title = '';
    this.active = false;
    this.paused = false;
    this.loop = false;
    this.rangeStart = 0;
    this.rangeEnd = 0;
    this.cursor = 0;
    this.speed = 1.0;
    this.stepAccum = 0;
  }

  loadPayload(payload, title = 'Flight Replay', range = null) {
    const list = Array.isArray(payload?.frames) ? payload.frames : [];
    if (list.length < 2) throw new Error('Recording has fewer than 2 frames');
    this.frames = list;
    this.meta = payload.meta || {};
    this.title = title;
    const maxIdx = list.length - 1;
    const sIdx = Math.max(0, Math.min(maxIdx - 1, Number(range?.startIdx) || 0));
    const eIdx = range?.endIdx !== undefined ? Math.max(sIdx + 1, Math.min(maxIdx, Number(range.endIdx))) : maxIdx;
    this.rangeStart = sIdx;
    this.rangeEnd = eIdx;
    this.cursor = sIdx;
    this.stepAccum = 0;
    this.active = true;
    this.paused = false;
    return this.frames.length;
  }

  togglePause() {
    if (!this.active) return false;
    if (this.paused && this.cursor >= this.rangeEnd) {
      this.cursor = this.rangeStart;
      this.stepAccum = 0;
    }
    this.paused = !this.paused;
    return this.paused;
  }

  seekFraction(frac, heli = null) {
    if (!this.active || this.frames.length === 0) return;
    const clamped = Math.max(0, Math.min(1, Number(frac) || 0));
    this.stepAccum = 0;
    const span = Math.max(1, this.rangeEnd - this.rangeStart);
    this.cursor = Math.min(this.rangeEnd, this.rangeStart + Math.round(clamped * span));
    if (heli) this.applyFrame(heli, this.frames[this.cursor]);
  }

  getProgress() {
    if (!this.active || this.frames.length < 2) return { frac: 0, currentSec: 0, totalSec: 0 };
    const dt = Number(this.meta?.fixedDt) || (1 / 240);
    const first = this.frames[this.rangeStart];
    const cur = this.frames[this.cursor];
    const last = this.frames[this.rangeEnd];
    const startSec = typeof first?.t === 'number' ? first.t : this.rangeStart * dt;
    const rawCurSec = typeof cur?.t === 'number' ? cur.t : this.cursor * dt;
    const rawEndSec = typeof last?.t === 'number' ? last.t : this.rangeEnd * dt;
    const span = Math.max(1, this.rangeEnd - this.rangeStart);
    return {
      frac: Math.max(0, Math.min(1, (this.cursor - this.rangeStart) / span)),
      currentSec: Math.max(0, rawCurSec - startSec),
      totalSec: Math.max(0.1, rawEndSec - startSec)
    };
  }

  stop() {
    this.active = false;
    this.paused = false;
    this.cursor = 0;
    this.stepAccum = 0;
  }

  applyFrame(heli, f) {
    if (!f) return { col: 0, yaw: 0, pitch: 0, roll: 0 };

    if (Array.isArray(f.p) && f.p.length === 3) {
      heli.x = Number(f.p[0]) || 0;
      heli.z = Number(f.p[2]) || 0;
      const groundY = terrainHeight(heli.x, heli.z);
      const rawY = Number(f.p[1]) || groundY + 0.28;
      heli.y = Math.max(groundY + 0.25, rawY);
      heli.agl = Math.max(0, heli.y - (groundY + 0.25));
    }
    if (Array.isArray(f.v) && f.v.length === 3) {
      heli.vx = Number(f.v[0]) || 0;
      heli.vy = Number(f.v[1]) || 0;
      heli.vz = Number(f.v[2]) || 0;
      heli.airspeed = Math.hypot(heli.vx, heli.vy, heli.vz);
    }
    if (Array.isArray(f.w) && f.w.length === 3) {
      heli.wx = Number(f.w[0]) || 0;
      heli.vy = Number(f.v?.[1]) || 0;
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
    heli.grounded = Boolean(f.gnd);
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
        if (this.cursor >= this.rangeEnd) {
          this.cursor = this.rangeEnd;
          this.paused = true;
          break;
        }
      }
    }

    return sticks;
  }
}
