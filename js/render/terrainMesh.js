import * as THREE from 'three';
import { terrainHeight, getTerrainRegion } from '../core/math.js';
import { getLaunchPadState } from '../core/launchPad.js';
import { isSatelliteRegion, getCachedSatelliteSite } from './satelliteTerrain.js';

function createGroundTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');

  g.fillStyle = '#e6e6e6';
  g.fillRect(0, 0, size, size);

  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  const twoPi = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * twoPi;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * twoPi;
      const macro =
        Math.sin(nx * 2 + Math.cos(ny * 2)) * 6.0 +
        Math.cos(nx * 3 - ny * 2) * 4.5 +
        Math.sin(nx * 5 + ny * 5) * 3.0;
      const micro = (Math.random() - 0.5) * 16.0;
      const v = Math.max(185, Math.min(255, 232 + macro + micro));
      const idx = (y * size + x) * 4;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
    }
  }
  g.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

export class TerrainMesh {
  constructor(scene) {
    this.geo = new THREE.PlaneGeometry(2200, 2200, 192, 192);
    this.geo.rotateX(-Math.PI / 2);

    const count = this.geo.attributes.position.count;
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));

    this.procTex = createGroundTexture();
    this.mat = new THREE.MeshStandardMaterial({
      map: this.procTex,
      bumpMap: this.procTex,
      roughnessMap: this.procTex,
      bumpScale: 0.12,
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.93,
      metalness: 0.03
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.position.set(0, 0, 12.0);
    scene.add(this.mesh);

    const initPad = getLaunchPadState();
    this.pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.85, 0.05, 32),
      new THREE.MeshStandardMaterial({ color: '#39424e', roughness: 0.85 })
    );
    this.pad.position.set(initPad.x, terrainHeight(initPad.x, initPad.z) + 0.02, initPad.z);
    scene.add(this.pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.25, 1.42, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#d4943a', side: THREE.DoubleSide })
    );
    ring.position.y = 0.03;
    this.pad.add(ring);

    this.lastSnapX = NaN;
    this.lastSnapZ = NaN;
    this.lastRegion = '';
    this.lastSatReady = false;
    this.lastPadX = NaN;
    this.lastPadZ = NaN;
    this.update(initPad.x, initPad.z);
  }

  forceRefresh(centerX = 0, centerZ = 12.0) {
    this.lastSnapX = NaN;
    this.update(centerX, centerZ);
  }

  update(centerX, centerZ = 12.0) {
    const snapX = Math.round(centerX / 10) * 10;
    const snapZ = Math.round(centerZ / 10) * 10;
    const region = getTerrainRegion();
    const satSite = isSatelliteRegion(region) ? getCachedSatelliteSite(region) : null;
    const satReady = Boolean(satSite && satSite.texture);
    const pad = getLaunchPadState();

    if (
      snapX === this.lastSnapX &&
      snapZ === this.lastSnapZ &&
      region === this.lastRegion &&
      satReady === this.lastSatReady &&
      pad.x === this.lastPadX &&
      pad.z === this.lastPadZ
    ) {
      return;
    }
    this.lastSnapX = snapX;
    this.lastSnapZ = snapZ;
    this.lastRegion = region;
    this.lastSatReady = satReady;
    this.lastPadX = pad.x;
    this.lastPadZ = pad.z;

    if (satReady) {
      if (this.mat.map !== satSite.texture) {
        this.mat.map = satSite.texture;
        this.mat.bumpScale = 0.32;
        this.mat.needsUpdate = true;
      }
    } else if (this.mat.map !== this.procTex) {
      this.mat.map = this.procTex;
      this.mat.bumpScale = 0.12;
      this.mat.needsUpdate = true;
    }

    this.mesh.position.set(snapX, 0, snapZ);
    this.pad.position.set(pad.x, terrainHeight(pad.x, pad.z) + 0.02, pad.z);
    const pos = this.geo.attributes.position;
    const uv = this.geo.attributes.uv;
    const col = this.geo.attributes.color;
    const c = new THREE.Color();
    const tileMeters = 7.5;

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + snapX;
      const wz = pos.getZ(i) + snapZ;
      const h = terrainHeight(wx, wz);
      pos.setY(i, h);

      if (satReady) {
        const u = Math.max(0.002, Math.min(0.998, (wx - satSite.minWx) / satSite.worldSpanX));
        const v = Math.max(0.002, Math.min(0.998, 1.0 - (wz - satSite.minWz) / satSite.worldSpanZ));
        uv.setXY(i, u, v);
        // Subtle ambient occlusion tint in deep valleys while keeping true satellite RGB colors
        const ao = Math.max(0.86, Math.min(1.04, 0.96 + (h - satSite.baseOffset) * 0.0015));
        c.setRGB(ao, ao, ao);
      } else {
        uv.setXY(i, wx / tileMeters, wz / tileMeters);
        const grid = (Math.abs(wx % 12) < 0.35 || Math.abs(wz % 12) < 0.35) ? 0.028 : 0;
        if (region === 'mariana_trench') {
          const tone = Math.min(1, Math.max(0, (h - 2) / 28));
          c.setRGB(0.06 + tone * 0.14 + grid * 0.5, 0.13 + tone * 0.22 + grid * 0.6, 0.21 + tone * 0.30 + grid * 0.8);
        } else if (region === 'everest') {
          const tone = Math.min(1, Math.max(0, (h - 2) / 24));
          c.setRGB(0.55 + tone * 0.35 + grid, 0.58 + tone * 0.34 + grid, 0.64 + tone * 0.30 + grid);
        } else if (region === 'mars_jezero') {
          const tone = Math.min(1, Math.max(0, (h - 2) / 22));
          c.setRGB(0.52 + tone * 0.28 + grid, 0.27 + tone * 0.16 + grid, 0.15 + tone * 0.10 + grid);
        } else if (region === 'sahel') {
          const tone = Math.min(1, Math.max(0, (h + 1) / 14));
          c.setRGB(0.42 + tone * 0.28 + grid, 0.29 + tone * 0.20 + grid, 0.17 + tone * 0.12 + grid);
        } else {
          const tone = Math.min(1, Math.max(0, (h + 2) / 18));
          c.setRGB(0.18 + tone * 0.22 + grid, 0.26 + tone * 0.24 + grid, 0.16 + tone * 0.15 + grid);
        }
      }
      col.setXYZ(i, c.r, c.g, c.b);
    }

    pos.needsUpdate = true;
    uv.needsUpdate = true;
    col.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}
