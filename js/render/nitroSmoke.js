import * as THREE from 'three';
import { Q } from '../core/math.js';

const PUFF_COUNT = 140;

function createSmokePuffTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.00, 'rgba(245, 248, 255, 0.32)');
  grad.addColorStop(0.48, 'rgba(226, 234, 246, 0.20)');
  grad.addColorStop(0.82, 'rgba(205, 216, 232, 0.06)');
  grad.addColorStop(1.00, 'rgba(205, 216, 232, 0.00)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class NitroSmokeTrail {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.tex = createSmokePuffTexture();
    this.cursor = 0;
    this.emitAccum = 0;
    this.stingerLocal = new THREE.Vector3(-0.22, -0.095, 0.078);
    this.stingerWorld = new THREE.Vector3();
    this.heliQuat = new THREE.Quaternion();

    this.puffs = Array.from({ length: PUFF_COUNT }, () => {
      const mat = new THREE.SpriteMaterial({
        map: this.tex,
        color: '#e8eef7',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: true
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.group.add(sp);
      return {
        sp,
        mat,
        active: false,
        age: 0,
        life: 16.0,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        baseSize: 0.32,
        growRate: 0.42,
        peakAlpha: 0.14
      };
    });
  }

  reset() {
    this.emitAccum = 0;
    for (let i = 0; i < PUFF_COUNT; i++) {
      this.puffs[i].active = false;
      this.puffs[i].sp.visible = false;
    }
  }

  setVisible(v) {
    const next = Boolean(v);
    if (!next) this.reset();
    this.group.visible = next;
  }

  spawnPuff(heli, loadNorm, visualScale) {
    const p = this.puffs[this.cursor];
    this.cursor = (this.cursor + 1) % PUFF_COUNT;

    const mast = heli.mastWorld || Array.of(0, 1, 0);
    const colSign = Math.abs(heli.collectiveDeg || 0) < 0.4 ? 1 : Math.sign(heli.collectiveDeg || 1);
    const wash = (0.8 + loadNorm * 2.2) * Math.max(0.3, (heli.rpm || 0) / 2150);

    p.active = true;
    p.age = 0;
    p.life = 7.5 + Math.random() * 3.0; // Lingers 13-19s so stationary maneuvers build up haze
    p.x = this.stingerWorld.x;
    p.y = this.stingerWorld.y;
    p.z = this.stingerWorld.z;

    // Eject aft-right from tuned pipe stinger + blend into rotor downwash
    const exhaustDir = Q.rotateVec(heli.q, Array.of(-0.85, -0.15, 0.35));
    p.vx = (heli.vx || 0) * 0.25 + exhaustDir[0] * 1.4 - mast[0] * colSign * wash + (Math.random() - 0.5) * 0.45;
    p.vy = (heli.vy || 0) * 0.25 + exhaustDir[1] * 1.4 - mast[1] * colSign * wash + 0.18 + (Math.random() - 0.5) * 0.3;
    p.vz = (heli.vz || 0) * 0.25 + exhaustDir[2] * 1.4 - mast[2] * colSign * wash + (Math.random() - 0.5) * 0.45;

    p.baseSize = (0.42 + loadNorm * 0.20) * visualScale;
    p.growRate = (0.34 + loadNorm * 0.22) * visualScale;
    // Subtle baseline haze that thickens noticeably under high collective/cyclic load
    p.peakAlpha = (0.048 + loadNorm * 0.065) * 0.70 * 1.13;
    p.sp.position.set(p.x, p.y, p.z);
    p.sp.scale.setScalar(p.baseSize);
    p.sp.visible = true;
  }

  update(heli, dt, windMph = 0, visualScale = 1.35, lightingMode = 'day') {
    if (!this.group.visible || !heli) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const isSpotlight = lightingMode === 'spotlight';
    const isNight = lightingMode === 'night';

    const groundLift = (visualScale - 1.0) * 0.25;
    this.heliQuat.set(heli.q[1], heli.q[2], heli.q[3], heli.q[0]);
    this.stingerWorld
      .copy(this.stingerLocal)
      .multiplyScalar(visualScale)
      .applyQuaternion(this.heliQuat)
      .add(new THREE.Vector3(heli.x, heli.y + groundLift, heli.z));

    const rpm = heli.rpm || 0;
    const engineRunning = !heli.crashed && (rpm > 250 || heli.hold);
    if (engineRunning) {
      const pitchLoad = Math.min(1.0, Math.abs(heli.collectiveDeg || 0) / 13.5);
      const cyclicLoad = Math.min(0.6, Math.hypot(heli.wx || 0, heli.wz || 0) * 0.07);
      const loadNorm = heli.hold ? 0.18 : Math.min(1.0, pitchLoad * 0.8 + cyclicLoad);
      const emitHz = heli.hold ? 12.0 : (18.0 + loadNorm * 22.0);

      this.emitAccum += safeDt * emitHz;
      while (this.emitAccum >= 1.0) {
        this.emitAccum -= 1.0;
        this.spawnPuff(heli, loadNorm, visualScale);
      }
    }

    const windVx = -(Number(windMph) || 0) * 0.44704 * 0.65;
    const drag = Math.exp(-safeDt * 1.45);
    const spotHit = Math.max(0, Math.min(1, Number(heli.spotlightHit) || 0));

    for (let i = 0; i < PUFF_COUNT; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      p.age += safeDt;
      if (p.age >= p.life) {
        p.active = false;
        p.sp.visible = false;
        continue;
      }

      const frac = p.age / p.life;
      p.vx = p.vx * drag + windVx * (1 - drag);
      p.vy = p.vy * drag + 0.14 * (1 - drag); // Gentle warm exhaust buoyancy
      p.vz = p.vz * drag;

      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.z += p.vz * safeDt;

      const size = Math.min(1.65 * visualScale, p.baseSize + p.age * p.growRate);
      const env = Math.min(1.0, frac / 0.08) * Math.pow(1.0 - frac, 1.35);

      // In spotlight night mode, smoke haze catches the beams dramatically and builds visible volume
      if (isSpotlight) {
        const beamGlow = 0.35 + spotHit * 1.55;
        p.mat.color.setRGB(0.86 + spotHit * 0.14, 0.92 + spotHit * 0.08, 1.0);
        p.mat.opacity = Math.min(0.24, p.peakAlpha * env * beamGlow * 1.155);
      } else if (isNight) {
        p.mat.color.set('#64748b');
        p.mat.opacity = p.peakAlpha * env * 0.55;
      } else {
        p.mat.color.set('#edf2f8');
        p.mat.opacity = p.peakAlpha * env * 0.85;
      }

      p.sp.position.set(p.x, p.y, p.z);
      p.sp.scale.setScalar(size);
    }
  }
}
