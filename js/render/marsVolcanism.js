import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';

const VENT_SITES = [
  { x: 95,   z: 18,   radius: 15.0, embers: 20, ash: 16 },
  { x: -210, z: 145,  radius: 13.5, embers: 14, ash: 12 },
  { x: 265,  z: -185, radius: 16.0, embers: 16, ash: 14 },
  { x: -165, z: -245, radius: 12.5, embers: 12, ash: 10 }
];

function createSoftParticleTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.50)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLavaPoolTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  const half = size * 0.5;
  const grad = g.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0.00, 'rgba(255, 165, 65, 1.0)');
  grad.addColorStop(0.32, 'rgba(235, 55, 20, 0.90)');
  grad.addColorStop(0.65, 'rgba(168, 30, 15, 0.42)');
  grad.addColorStop(1.00, 'rgba(120, 20, 10, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class MarsVolcanism {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.elapsed = 0;
    this.lavaTex = createLavaPoolTexture();
    const poolMat = new THREE.MeshBasicMaterial({
      map: this.lavaTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const pTex = createSoftParticleTexture();
    const emberMat = new THREE.SpriteMaterial({
      map: pTex, color: '#ff7430', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const ashMat = new THREE.SpriteMaterial({
      map: pTex, color: '#b58d78', transparent: true, opacity: 0.22, depthWrite: false
    });

    this.vents = VENT_SITES.map((cfg, vIdx) => {
      const holder = new THREE.Group();
      this.group.add(holder);

      const pool = new THREE.Mesh(new THREE.CircleGeometry(cfg.radius, 40).rotateX(-Math.PI / 2), poolMat);
      pool.position.y = 0.12;
      holder.add(pool);

      const light = new THREE.PointLight('#ff3b14', vIdx === 0 ? 13.5 : 10.5, 145, 1.4);
      light.position.y = 6.5;
      holder.add(light);

      const embers = Array.from({ length: cfg.embers }, (_, i) => {
        const sp = new THREE.Sprite(emberMat);
        this.group.add(sp);
        return {
          sprite: sp,
          age: (i / cfg.embers) * 4.2,
          life: 3.4 + Math.random() * 1.4,
          vx: (Math.random() - 0.5) * 8.5,
          vy: 10.5 + Math.random() * 6.5,
          vz: (Math.random() - 0.5) * 8.5
        };
      });

      const ashPlumes = Array.from({ length: cfg.ash }, (_, i) => {
        const sp = new THREE.Sprite(ashMat);
        this.group.add(sp);
        return { sprite: sp, age: (i / cfg.ash) * 12.0, life: 12.0, swirl: (Math.random() - 0.5) * 5.5 };
      });

      return { ...cfg, vIdx, holder, light, embers, ashPlumes };
    });
  }

  repositionTerrain(sampleGround = null) {
    const up = new THREE.Vector3(0, 1, 0);
    for (const v of this.vents) {
      const hit = sampleGround ? sampleGround(v.x, v.z) : { y: terrainHeight(v.x, v.z), normal: null };
      v.holder.position.set(v.x, hit.y + 0.09, v.z);
      if (hit.normal) {
        v.holder.quaternion.setFromUnitVectors(up, hit.normal.clone().normalize());
      }
    }
  }

  setVisible(v, sampleGround = null) {
    const next = Boolean(v);
    if (next) this.repositionTerrain(sampleGround);
    this.group.visible = next;
  }

  update(windMph, dt) {
    if (!this.group.visible) return;
    this.elapsed += dt;
    const windDriftX = -Math.max(1.5, windMph * 0.35);

    for (const v of this.vents) {
      const baseIntensity = v.vIdx === 0 ? 13.5 : 10.5;
      v.light.intensity = baseIntensity + Math.sin(this.elapsed * 2.1 + v.vIdx) * 2.2;
      const ventY = v.holder.position.y + 0.35;

      for (let i = 0; i < v.embers.length; i++) {
        const e = v.embers[i];
        e.age += dt;
        if (e.age >= e.life) {
          e.age = 0;
          e.vx = (Math.random() - 0.5) * 8.5;
          e.vy = 10.5 + Math.random() * 6.5;
          e.vz = (Math.random() - 0.5) * 8.5;
        }
        const t = e.age;
        e.sprite.position.set(
          v.x + e.vx * t + windDriftX * t * 0.2,
          Math.max(ventY, ventY + e.vy * t - 0.5 * 3.72 * t * t),
          v.z + e.vz * t
        );
        e.sprite.scale.setScalar(Math.max(0.24, (1 - t / e.life) * 1.9));
      }

      for (let i = 0; i < v.ashPlumes.length; i++) {
        const a = v.ashPlumes[i];
        a.age += dt;
        if (a.age >= a.life) a.age = 0;
        const frac = a.age / a.life;
        a.sprite.position.set(
          v.x + windDriftX * a.age * 0.85 + Math.sin(this.elapsed * 0.6 + i) * a.swirl,
          ventY + a.age * 5.2,
          v.z + Math.cos(this.elapsed * 0.5 + i) * a.swirl
        );
        const sz = 8 + frac * 28;
        a.sprite.scale.set(sz, sz * 0.8, 1);
      }
    }
  }
}
