import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';

function createSoftParticleTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.52)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLavaFlowTexture() {
  const w = 128;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');

  // Molten orange-red base with soft dark cooling basalt crust islands & bright yellow-gold veins
  g.fillStyle = '#d93800';
  g.fillRect(0, 0, w, h);

  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const twoPi = Math.PI * 2;
  for (let y = 0; y < h; y++) {
    const ny = (y / h) * twoPi;
    for (let x = 0; x < w; x++) {
      const nx = (x / w) * twoPi;
      const edgeFade = Math.sin((x / (w - 1)) * Math.PI); // Hotter center channel, darker cooling banks
      const vein =
        Math.sin(ny * 3 + Math.sin(nx * 2) * 1.6) * 0.5 +
        Math.cos(ny * 7 - nx * 3) * 0.3 +
        Math.sin(ny * 13 + nx * 5) * 0.2;
      const heat = Math.max(0, Math.min(1, edgeFade * 0.78 + vein * 0.35));

      const idx = (y * w + x) * 4;
      d[idx] = Math.round(68 + heat * 187);           // R: dark crust -> bright magma
      d[idx + 1] = Math.round(18 + Math.pow(heat, 1.7) * 185); // G: deep red -> golden core
      d[idx + 2] = Math.round(10 + Math.pow(heat, 3.0) * 75);  // B: white-gold hot spots
      d[idx + 3] = Math.round(Math.min(255, edgeFade * 360));   // Smooth feathered banks
    }
  }
  g.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

export class MarsVolcanism {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.elapsed = 0;
    this.ventX = 95;
    this.ventZ = 18;

    this.lavaTex = createLavaFlowTexture();
    this.lavaMat = new THREE.MeshBasicMaterial({
      map: this.lavaTex,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide
    });

    // Caldera magma lake
    this.calderaPool = new THREE.Mesh(new THREE.CircleGeometry(13.5, 36).rotateX(-Math.PI / 2), this.lavaMat);
    this.group.add(this.calderaPool);

    // Continuous terrain-following lava ribbon (160 lengthwise segments, zero gaps)
    this.steps = 160;
    this.ribbonGeo = new THREE.BufferGeometry();
    const vertCount = (this.steps + 1) * 2;
    this.ribbonGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertCount * 3), 3));
    this.ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vertCount * 2), 2));

    const indices = [];
    for (let i = 0; i < this.steps; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    this.ribbonGeo.setIndex(indices);

    this.lavaRibbon = new THREE.Mesh(this.ribbonGeo, this.lavaMat);
    this.group.add(this.lavaRibbon);

    // Warm orange ambient glow on surrounding basalt rock
    this.lavaLight = new THREE.PointLight('#ff5a14', 14, 150, 1.4);
    this.group.add(this.lavaLight);

    const pTex = createSoftParticleTexture();

    // Slow, heavy Martian ballistic lava bombs (3.72 m/s^2 gravity)
    const emberMat = new THREE.SpriteMaterial({
      map: pTex,
      color: '#ff851b',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.embers = [];
    for (let i = 0; i < 24; i++) {
      const sp = new THREE.Sprite(emberMat);
      this.group.add(sp);
      this.embers.push({
        sprite: sp,
        age: (i / 24) * 4.2,
        life: 3.4 + Math.random() * 1.4,
        vx: (Math.random() - 0.5) * 9.5,
        vy: 11.5 + Math.random() * 7.5,
        vz: (Math.random() - 0.5) * 9.5
      });
    }

    // Lighter warm-gray volcanic steam & ash plume
    const ashMat = new THREE.SpriteMaterial({
      map: pTex,
      color: '#8c7a70',
      transparent: true,
      opacity: 0.30,
      depthWrite: false
    });
    this.ashPlumes = [];
    for (let i = 0; i < 22; i++) {
      const sp = new THREE.Sprite(ashMat);
      this.group.add(sp);
      this.ashPlumes.push({
        sprite: sp,
        age: (i / 22) * 12.0,
        life: 12.0,
        swirl: (Math.random() - 0.5) * 4.5
      });
    }

    this.repositionTerrain();
  }

  repositionTerrain() {
    const baseY = terrainHeight(this.ventX, this.ventZ) + 0.16;
    this.calderaPool.position.set(this.ventX, baseY, this.ventZ);
    this.lavaLight.position.set(this.ventX, baseY + 7.5, this.ventZ);

    const pos = this.ribbonGeo.attributes.position;
    const uv = this.ribbonGeo.attributes.uv;
    const totalLen = 220;

    for (let i = 0; i <= this.steps; i++) {
      const frac = i / this.steps;
      const dist = 6.0 + frac * totalLen;
      const cx = this.ventX + dist;
      const cz = this.ventZ + Math.sin(frac * 6.5) * (14.0 + frac * 12.0);

      // Tangent & perpendicular normal in XZ plane for smooth constant-width ribbon
      const dx = 1.0;
      const dz = Math.cos(frac * 6.5) * (6.5 / totalLen) * (14.0 + frac * 12.0);
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;

      const halfW = Math.max(1.4, (5.2 - frac * 3.2) + Math.sin(frac * 19.0) * 0.55);
      const lx = cx + nx * halfW;
      const lz = cz + nz * halfW;
      const rx = cx - nx * halfW;
      const rz = cz - nz * halfW;

      const ly = terrainHeight(lx, lz) + 0.14;
      const ry = terrainHeight(rx, rz) + 0.14;

      pos.setXYZ(i * 2, lx, ly, lz);
      pos.setXYZ(i * 2 + 1, rx, ry, rz);
      uv.setXY(i * 2, 0, frac * 6.0);
      uv.setXY(i * 2 + 1, 1, frac * 6.0);
    }

    pos.needsUpdate = true;
    uv.needsUpdate = true;
    this.ribbonGeo.computeVertexNormals();
  }

  setVisible(v) {
    const next = Boolean(v);
    if (next && !this.group.visible) {
      this.repositionTerrain();
    }
    this.group.visible = next;
  }

  update(windMph, dt) {
    if (!this.group.visible) return;
    this.elapsed += dt;

    // Slow, viscous magma flow scrolling down the channel
    this.lavaTex.offset.y -= dt * 0.18;
    this.lavaLight.intensity = 13.5 + Math.sin(this.elapsed * 2.1) * 2.0;

    const ventY = terrainHeight(this.ventX, this.ventZ) + 0.4;
    const windDriftX = -Math.max(1.5, windMph * 0.35);

    // Slow ballistic Martian lava ejecta (3.72 m/s^2 gravity)
    for (let i = 0; i < this.embers.length; i++) {
      const e = this.embers[i];
      e.age += dt;
      if (e.age >= e.life) {
        e.age = 0;
        e.vx = (Math.random() - 0.5) * 9.5;
        e.vy = 11.5 + Math.random() * 7.5;
        e.vz = (Math.random() - 0.5) * 9.5;
      }
      const t = e.age;
      const px = this.ventX + e.vx * t + windDriftX * t * 0.2;
      const py = ventY + e.vy * t - 0.5 * 3.72 * t * t;
      const pz = this.ventZ + e.vz * t;
      e.sprite.position.set(px, Math.max(ventY, py), pz);
      const scale = Math.max(0.25, (1 - t / e.life) * 2.0);
      e.sprite.scale.set(scale, scale, 1);
    }

    // Gentle, lighter volcanic steam & ash plume
    for (let i = 0; i < this.ashPlumes.length; i++) {
      const a = this.ashPlumes[i];
      a.age += dt;
      if (a.age >= a.life) a.age = 0;
      const frac = a.age / a.life;
      const px = this.ventX + windDriftX * a.age * 0.75 + Math.sin(this.elapsed * 0.6 + i) * a.swirl;
      const py = ventY + a.age * 5.8;
      const pz = this.ventZ + Math.cos(this.elapsed * 0.5 + i) * a.swirl;
      a.sprite.position.set(px, py, pz);
      const sz = 9 + frac * 34;
      a.sprite.scale.set(sz, sz * 0.85, 1);
    }
  }
}
