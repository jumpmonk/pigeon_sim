import * as THREE from 'three';
import { terrainHeight, getTerrainRegion } from '../core/math.js';
import { getLaunchPadState } from '../core/launchPad.js';
import { isSatelliteRegion, getCachedSatelliteSite } from './satelliteTerrain.js';

function createGroundTexture(isMars = false) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const d = img.data;
  const twoPi = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * twoPi;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * twoPi;
      const macro =
        Math.sin(nx * 2 + Math.cos(ny * 2)) * 12.0 +
        Math.cos(nx * 4 - ny * 3) * 10.0 +
        Math.sin(nx * 8 + ny * 6) * 7.5 +
        Math.cos(nx * 15 - ny * 12) * 5.0;
      const cobble = isMars ? Math.sin(nx * 24) * Math.cos(ny * 24) * 9.0 : 0;
      const grit = (Math.random() - 0.5) * (isMars ? 32.0 : 16.0);
      const v = Math.max(125, Math.min(255, (isMars ? 215 : 232) + macro + cobble + grit));
      const idx = (y * size + x) * 4;
      d[idx] = v; d[idx + 1] = v; d[idx + 2] = v; d[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.MirroredRepeatWrapping;
  tex.wrapT = THREE.MirroredRepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

export class TerrainMesh {
  constructor(scene) {
    this.geo = new THREE.PlaneGeometry(12000, 12000, 256, 256);
    this.geo.rotateX(-Math.PI / 2);
    const count = this.geo.attributes.position.count;
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));

    this.procTex = createGroundTexture(false);
    this.marsTex = createGroundTexture(true);
    this.mat = new THREE.MeshStandardMaterial({
      map: this.procTex, bumpMap: this.procTex, roughnessMap: this.procTex,
      bumpScale: 0.12, vertexColors: true, side: THREE.DoubleSide, roughness: 0.93, metalness: 0.03
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.position.set(0, 0, 12.0);
    scene.add(this.mesh);

    const initPad = getLaunchPadState();
    this.lastSnapX = NaN; this.lastSnapZ = NaN; this.lastRegion = ''; this.lastSatReady = false;
    this.lastPadX = NaN; this.lastPadZ = NaN;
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
    const isMars = region === 'mars_jezero';
    const satSite = (!isMars && isSatelliteRegion(region)) ? getCachedSatelliteSite(region) : null;
    const satReady = Boolean(satSite && satSite.texture);
    const pad = getLaunchPadState();

    if (snapX === this.lastSnapX && snapZ === this.lastSnapZ && region === this.lastRegion &&
        satReady === this.lastSatReady && pad.x === this.lastPadX && pad.z === this.lastPadZ) return false;

    this.lastSnapX = snapX; this.lastSnapZ = snapZ; this.lastRegion = region;
    this.lastSatReady = satReady; this.lastPadX = pad.x; this.lastPadZ = pad.z;

    const targetTex = satReady ? satSite.texture : (isMars ? this.marsTex : this.procTex);
    if (this.mat.map !== targetTex) {
      this.mat.map = targetTex;
      this.mat.bumpMap = isMars ? this.marsTex : this.procTex;
      this.mat.bumpScale = satReady ? 0.32 : (isMars ? 0.52 : 0.12);
      this.mat.needsUpdate = true;
    }

    this.mesh.position.set(snapX, 0, snapZ);
    const pos = this.geo.attributes.position, uv = this.geo.attributes.uv, col = this.geo.attributes.color;
    const c = new THREE.Color();
    const tileMeters = isMars ? 14.0 : 7.5;

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + snapX, wz = pos.getZ(i) + snapZ;
      const h = terrainHeight(wx, wz);
      pos.setY(i, h);

      if (satReady) {
        uv.setXY(i, (wx - satSite.minWx) / satSite.worldSpanX, 1.0 - (wz - satSite.minWz) / satSite.worldSpanZ);
        const ao = Math.max(0.86, Math.min(1.04, 0.96 + (h - satSite.baseOffset) * 0.0015));
        c.setRGB(ao, ao, ao);
      } else {
        uv.setXY(i, wx / tileMeters, wz / tileMeters);
        const grid = (Math.abs(wx % 12) < 0.35 || Math.abs(wz % 12) < 0.35) ? 0.022 : 0;
        if (region === 'mariana_trench') {
          const tone = Math.min(1, Math.max(0, (h - 2) / 28));
          c.setRGB(0.06 + tone * 0.14 + grid * 0.5, 0.13 + tone * 0.22 + grid * 0.6, 0.21 + tone * 0.30 + grid * 0.8);
        } else if (region === 'everest') {
          const tone = Math.min(1, Math.max(0, (h - 2) / 24));
          c.setRGB(0.55 + tone * 0.35 + grid, 0.58 + tone * 0.34 + grid, 0.64 + tone * 0.30 + grid);
        } else if (isMars) {
          const tone = Math.min(1, Math.max(0, (h - 3) / 24));
          const deltaFan = Math.sin(wx * 0.014 + Math.cos(wz * 0.011) * 1.6) * 0.11;
          const basaltBand = Math.cos(wx * 0.035 - wz * 0.028) * 0.07;
          c.setRGB(
            0.48 + tone * 0.30 + deltaFan + basaltBand,
            0.23 + tone * 0.18 + deltaFan * 0.55 + basaltBand * 0.6,
            0.13 + tone * 0.11 + basaltBand * 0.45
          );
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
    pos.needsUpdate = true; uv.needsUpdate = true; col.needsUpdate = true;
    this.geo.computeVertexNormals();
    return true;
  }
}
