import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';

const CELL_COUNT = 3;
const FLAKES_PER_CELL = 900;
const TOTAL_FLAKES = CELL_COUNT * FLAKES_PER_CELL;

function createSnowflakeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.5, 'rgba(240, 248, 255, 0.72)');
  grad.addColorStop(1.0, 'rgba(240, 248, 255, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSquallMistTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 16, 128, 128, 124);
  grad.addColorStop(0.0, 'rgba(226, 236, 248, 0.34)');
  grad.addColorStop(0.55, 'rgba(203, 218, 236, 0.16)');
  grad.addColorStop(1.0, 'rgba(203, 218, 236, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class EverestSnow {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.elapsed = 0;
    const flakeTex = createSnowflakeTexture();
    const mistTex = createSquallMistTexture();

    // 1. Localized snow-squall cells (each cell has its own drifting core + mist sprites)
    const mistMat = new THREE.SpriteMaterial({
      map: mistTex,
      transparent: true,
      depthWrite: false,
      fog: true
    });

    this.cells = [
      { cx: -140, cz: -220, radius: 135, height: 110, driftSpeed: 1.0 },
      { cx: 340,  cz: -480, radius: 220, height: 165, driftSpeed: 0.75 },
      { cx: -520, cz: 310,  radius: 260, height: 190, driftSpeed: 0.65 }
    ].map((cfg, idx) => {
      const puffs = [];
      for (let p = 0; p < 4; p++) {
        const sp = new THREE.Sprite(mistMat);
        const w = cfg.radius * (1.25 + p * 0.22);
        sp.scale.set(w, cfg.height * 0.85, 1);
        this.group.add(sp);
        puffs.push({
          sprite: sp,
          ox: (p - 1.5) * cfg.radius * 0.38,
          oy: (p % 2) * 24 - 10,
          oz: ((p * 2) % 3 - 1) * cfg.radius * 0.32
        });
      }
      return { ...cfg, idx, puffs };
    });

    // 2. Swirling snowflake particle field distributed across the 3 storm cells
    this.positions = new Float32Array(TOTAL_FLAKES * 3);
    this.flakes = Array.from({ length: TOTAL_FLAKES }, (_, i) => {
      const cellIdx = i % CELL_COUNT;
      const cell = this.cells[cellIdx];
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.pow(Math.random(), 0.65) * cell.radius;
      return {
        cellIdx,
        lx: Math.cos(ang) * dist,
        ly: (Math.random() - 0.35) * cell.height,
        lz: Math.sin(ang) * dist,
        fallSpeed: 2.2 + Math.random() * 2.8,
        swirlPhase: Math.random() * Math.PI * 2,
        swirlFreq: 0.8 + Math.random() * 1.4
      };
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    const mat = new THREE.PointsMaterial({
      map: flakeTex,
      color: '#f8fafc',
      size: 1.45,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      sizeAttenuation: true,
      fog: true
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.group.add(this.points);
  }

  setVisible(v) {
    this.group.visible = Boolean(v);
  }

  update(pilotX, pilotZ, windMph, dt) {
    if (!this.group.visible) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += safeDt;

    // Wind blows along -X in sim world coordinates
    const windSpeedMs = Math.max(3.5, windMph * 0.44704);

    // Drift localized squall cells slowly across the mountain landscape
    for (let c = 0; c < this.cells.length; c++) {
      const cell = this.cells[c];
      cell.cx -= windSpeedMs * 0.22 * cell.driftSpeed * safeDt;
      if (cell.cx < pilotX - 1100) cell.cx += 2200;
      if (cell.cx > pilotX + 1100) cell.cx -= 2200;

      const groundY = terrainHeight(cell.cx, cell.cz);
      const baseAlt = groundY + cell.height * 0.42;

      for (let p = 0; p < cell.puffs.length; p++) {
        const pf = cell.puffs[p];
        pf.sprite.position.set(
          cell.cx + pf.ox + Math.sin(this.elapsed * 0.25 + p) * 14,
          baseAlt + pf.oy,
          cell.cz + pf.oz + Math.cos(this.elapsed * 0.22 + p) * 14
        );
      }
    }

    // Update individual snowflakes inside each localized storm cell
    for (let i = 0; i < TOTAL_FLAKES; i++) {
      const f = this.flakes[i];
      const cell = this.cells[f.cellIdx];

      f.lx -= windSpeedMs * 0.85 * safeDt;
      f.ly -= f.fallSpeed * safeDt;
      f.lz += Math.sin(this.elapsed * f.swirlFreq + f.swirlPhase) * 2.4 * safeDt;

      // Wrap flakes smoothly inside their storm cell volume
      if (f.lx < -cell.radius) f.lx += cell.radius * 2;
      if (f.lx > cell.radius) f.lx -= cell.radius * 2;
      if (f.ly < -cell.height * 0.45) f.ly += cell.height;

      const wx = cell.cx + f.lx;
      const wz = cell.cz + f.lz;
      const groundY = terrainHeight(wx, wz);
      const wy = Math.max(groundY + 0.3, groundY + cell.height * 0.45 + f.ly);

      const idx = i * 3;
      this.positions[idx] = wx;
      this.positions[idx + 1] = wy;
      this.positions[idx + 2] = wz;
    }

    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
