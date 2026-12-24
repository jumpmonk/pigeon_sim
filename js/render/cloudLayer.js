import * as THREE from 'three';
import { getWindVectorXZ } from '../core/math.js';

function createCloudTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x - half) / half;
      const ny = (y - half) / half;
      const wisp = Math.sin(nx * 4.2 + ny * 3.1) * 0.055 + Math.cos(nx * 6.5 - ny * 5.4) * 0.035;
      const r = Math.min(1, Math.max(0, Math.hypot(nx, ny) + wisp));

      const edge = Math.max(0, Math.min(1, (1.0 - r) / 0.65));
      const alpha = edge * edge * (3 - 2 * edge);
      const shade = Math.round(238 + alpha * 12);

      const idx = (y * size + x) * 4;
      data[idx] = shade;
      data[idx + 1] = Math.min(255, shade + 3);
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha * 155);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export class CloudLayer {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.clouds = [];
    this.puffs = [];
    this.span = 1200;
    const puffTex = createCloudTexture();

    for (let i = 0; i < 32; i++) {
      const cluster = new THREE.Group();
      const normX = Math.random() - 0.5;
      const normZ = Math.random() - 0.5;
      const normY = Math.random();
      const count = 4 + Math.floor(Math.random() * 3);
      const clusterPuffs = [];
      for (let p = 0; p < count; p++) {
        const mat = new THREE.SpriteMaterial({
          map: puffTex, transparent: true, opacity: 0.78, depthWrite: false, fog: false
        });
        const sp = new THREE.Sprite(mat);
        const wFactor = 0.5 + Math.random() * 0.5;
        const aspect = 0.40 + Math.random() * 0.15;
        const pxNorm = (p - count * 0.5) + (Math.random() - 0.5) * 0.65;
        const pyNorm = Math.random() - 0.35;
        const pzNorm = Math.random() - 0.5;
        cluster.add(sp);
        const item = { sprite: sp, mat, radius: 35, wFactor, aspect, pxNorm, pyNorm, pzNorm };
        this.puffs.push(item);
        clusterPuffs.push(item);
      }
      this.group.add(cluster);
      this.clouds.push({ group: cluster, normX, normY, normZ, offsetX: 0, offsetZ: 0, speedFactor: 0.7 + Math.random() * 0.6, puffs: clusterPuffs });
    }
    this.setRegion('gorge');
  }

  setRegion(region) {
    const isHighDeck = region === 'chmc';
    this.span = isHighDeck ? 2400 : 1100;
    const baseAlt = isHighDeck ? 260 : 72;
    const altRange = isHighDeck ? 180 : 68;
    const baseW = isHighDeck ? 140 : 58;
    const wRange = isHighDeck ? 130 : 54;
    const spreadX = isHighDeck ? 58 : 24;
    const spreadY = isHighDeck ? 18 : 8;
    const spreadZ = isHighDeck ? 38 : 16;

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.offsetX = c.normX * this.span;
      c.offsetZ = c.normZ * this.span;
      c.group.position.set(c.offsetX, baseAlt + c.normY * altRange, c.offsetZ);
      for (let p = 0; p < c.puffs.length; p++) {
        const pf = c.puffs[p];
        const w = baseW + pf.wFactor * wRange;
        pf.radius = w * 0.5;
        pf.sprite.scale.set(w, w * pf.aspect, 1);
        pf.sprite.position.set(pf.pxNorm * spreadX, pf.pyNorm * spreadY, pf.pzNorm * spreadZ);
      }
    }
  }

  setVisible(v, density = 1.0) {
    this.group.visible = Boolean(v);
    const keepCount = Math.round(this.clouds.length * Math.max(0, Math.min(1, density)));
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].group.visible = i < keepCount;
    }
  }

  update(pilotX, pilotZ, windMph, dt) {
    if (!this.group.visible) return;
    const half = this.span * 0.5;
    const windDrift = Math.max(2.5, windMph * 0.45);
    const dir = getWindVectorXZ(1.0);
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.offsetX += dir.vx * windDrift * c.speedFactor * dt;
      c.offsetZ += dir.vz * windDrift * c.speedFactor * dt;
      if (c.offsetX < -half) c.offsetX += this.span;
      if (c.offsetX > half) c.offsetX -= this.span;
      if (c.offsetZ < -half) c.offsetZ += this.span;
      if (c.offsetZ > half) c.offsetZ -= this.span;
      c.group.position.x = pilotX + c.offsetX;
      c.group.position.z = pilotZ + c.offsetZ;
    }
  }

  updateCameraFade(camPos, heliY = null) {
    if (!this.group.visible || !camPos) return;
    for (let i = 0; i < this.puffs.length; i++) {
      const { sprite, mat, radius } = this.puffs[i];
      if (!sprite.parent.visible) continue;
      const cx = sprite.parent.position.x + sprite.position.x;
      const cy = sprite.parent.position.y + sprite.position.y;
      const cz = sprite.parent.position.z + sprite.position.z;
      const dist = Math.hypot(cx - camPos.x, cy - camPos.y, cz - camPos.z);
      const near = Math.max(24, radius * 0.85);
      const far = near + 55;
      const camFade = Math.max(0, Math.min(1, (dist - near) / (far - near)));
      const altFade = heliY !== null ? Math.max(0, Math.min(1, (Math.abs(cy - heliY) - 14) / 36)) : 1.0;
      const t = Math.min(camFade, altFade);
      mat.opacity = 0.78 * t * t * (3 - 2 * t);
      sprite.visible = mat.opacity > 0.01;
    }
  }
}
