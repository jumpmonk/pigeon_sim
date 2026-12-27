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
      const grit = (Math.random() - 0.5) * (isMars ? 32.0 : 20.0);
      const v = Math.max(125, Math.min(255, (isMars ? 215 : 232) + macro + cobble + grit));
      const idx = (y * size + x) * 4;
      d[idx] = v; d[idx + 1] = v; d[idx + 2] = v; d[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.MirroredRepeatWrapping;
  tex.wrapT = THREE.MirroredRepeatWrapping;
  const isMobTex = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
  tex.anisotropy = isMobTex ? 2 : 8;
  return tex;
}

export class TerrainMesh {
  constructor(scene) {
    // 384x384 grid concentrated around the active camera: ~3.1m vertex spacing near camera, stretching to 6km horizon
    const isMobile = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
    const segs = isMobile ? 160 : 224;
    this.geo = new THREE.PlaneGeometry(2, 2, segs, segs);
    this.geo.rotateX(-Math.PI / 2);
    const pos = this.geo.attributes.position;
    this.baseLocalX = new Float32Array(pos.count);
    this.baseLocalZ = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const nx = pos.getX(i); // -1 .. +1
      const nz = pos.getZ(i); // -1 .. +1
      const wx = Math.sign(nx) * (Math.abs(nx) * 600 + Math.pow(Math.abs(nx), 3.4) * 5400);
      const wz = Math.sign(nz) * (Math.abs(nz) * 600 + Math.pow(Math.abs(nz), 3.4) * 5400);
      this.baseLocalX[i] = wx;
      this.baseLocalZ[i] = wz;
      pos.setX(i, wx);
      pos.setZ(i, wz);
    }

    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));

    this.procTex = createGroundTexture(false);
    this.marsTex = createGroundTexture(true);
    this.mat = new THREE.MeshStandardMaterial({
      map: this.procTex, bumpMap: this.procTex, roughnessMap: this.procTex,
      bumpScale: 0.22, vertexColors: true, side: THREE.DoubleSide, roughness: 0.92, metalness: 0.03
    });
    this.uUseSatDetail = { value: 0.0 };
    this.mat.onBeforeCompile = (shader) => {
      shader.uniforms.uDetailTex = { value: this.procTex };
      shader.uniforms.uUseSatDetail = this.uUseSatDetail;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D uDetailTex;\nuniform float uUseSatDetail;")
        .replace(
          "#include <map_fragment>",
          "#include <map_fragment>\nif (uUseSatDetail > 0.5) { float micro = texture2D(uDetailTex, vMapUv * 220.0).r; float meso = texture2D(uDetailTex, vMapUv * 42.0).r; float turfPatch = texture2D(uDetailTex, vMapUv * 9.0).r; diffuseColor.rgb *= mix(0.82, 1.16, micro * 0.55 + meso * 0.30 + turfPatch * 0.15); diffuseColor.rgb += vec3((turfPatch - 0.5) * 0.05, (meso - 0.5) * 0.04, -(turfPatch - 0.5) * 0.04); }"
        );
    };

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.position.set(0, 0, 12.0);
    scene.add(this.mesh);

    const initPad = getLaunchPadState();
    this.lastSnapX = NaN; this.lastSnapZ = NaN; this.lastRegion = ''; this.lastSatReady = false;
    this.lastPadX = NaN; this.lastPadZ = NaN;
    this.satPendingRegion = '';
    this.satPendingUntil = 0;
    this.update(initPad.x, initPad.z);
  }

  forceRefresh(centerX = 0, centerZ = 12.0) {
    this.lastSnapX = NaN;
    this.update(centerX, centerZ);
  }

  update(centerX, centerZ = 12.0) {
    const snapX = Math.round(centerX / 160) * 160;
    const snapZ = Math.round(centerZ / 160) * 160;
    const region = getTerrainRegion();
    const isMars = region === 'mars_jezero';
    const satSite = (!isMars && isSatelliteRegion(region)) ? getCachedSatelliteSite(region) : null;
    const satReady = Boolean(satSite && satSite.texture);
    const pad = getLaunchPadState();

    const isSatSite = !isMars && isSatelliteRegion(region);
    if (isSatSite && !satReady) {
      if (this.satPendingRegion !== region) {
        this.satPendingRegion = region;
        this.satPendingUntil = performance.now() + 2500;
      }
      if (performance.now() < this.satPendingUntil) {
        this.mesh.visible = false;
        return false;
      }
    } else {
      this.satPendingRegion = '';
    }
    this.mesh.visible = true;
    this.mat.transparent = region === 'mt_tabor';
    this.mat.opacity = region === 'mt_tabor' ? 0.0 : 1.0;

    if (snapX === this.lastSnapX && snapZ === this.lastSnapZ && region === this.lastRegion &&
        satReady === this.lastSatReady && pad.x === this.lastPadX && pad.z === this.lastPadZ) return false;

    this.lastSnapX = snapX; this.lastSnapZ = snapZ; this.lastRegion = region;
    this.lastSatReady = satReady; this.lastPadX = pad.x; this.lastPadZ = pad.z;

    const targetTex = satReady ? satSite.texture : (isMars ? this.marsTex : this.procTex);
    this.uUseSatDetail.value = satReady ? 1.0 : 0.0;
    if (this.mat.map !== targetTex) {
      this.mat.map = targetTex;
      this.mat.bumpMap = isMars ? this.marsTex : this.procTex;
      this.mat.bumpScale = satReady ? 0.45 : (isMars ? 0.52 : 0.16);
      this.mat.needsUpdate = true;
    }

    this.mesh.position.set(snapX, 0, snapZ);
    const pos = this.geo.attributes.position, uv = this.geo.attributes.uv, col = this.geo.attributes.color;
    const c = new THREE.Color();
    const tileMeters = isMars ? 14.0 : 7.5;

    for (let i = 0; i < pos.count; i++) {
      const wx = this.baseLocalX[i] + snapX;
      const wz = this.baseLocalZ[i] + snapZ;
      const h = terrainHeight(wx, wz);
      pos.setY(i, h);

      if (satReady) {
        uv.setXY(i, (wx - satSite.minWx) / satSite.worldSpanX, 1.0 - (wz - satSite.minWz) / satSite.worldSpanZ);
        // Add subtle rock strata & micro-crag shading so steep stretched satellite cliffs have texture
        const strata = Math.sin(h * 0.65) * 0.045 + Math.cos(wx * 0.08 + wz * 0.08) * 0.035;
        const ao = Math.max(0.76, Math.min(1.06, 0.96 + (h - satSite.baseOffset) * 0.0012 + strata));
        c.setRGB(ao, ao * 0.98, ao * 0.95);
      } else {
        uv.setXY(i, wx / tileMeters, wz / tileMeters);
        const grid = (Math.abs(wx % 12) < 0.35 || Math.abs(wz % 12) < 0.35) ? 0.022 : 0;
        if (region === 'mt_tabor') {
          const rx = wx;
          const rz = wz - 12.0;
          const inCourt = Math.abs(rx) <= 11.89 && Math.abs(rz) <= 5.49;
          const onLine = (Math.abs(Math.abs(rx) - 11.89) < 0.14 && Math.abs(rz) <= 5.49) ||
                         (Math.abs(Math.abs(rz) - 5.49) < 0.14 && Math.abs(rx) <= 11.89) ||
                         (Math.abs(Math.abs(rz) - 4.115) < 0.12 && Math.abs(rx) <= 11.89) ||
                         (Math.abs(rx) < 0.12 && Math.abs(rz) <= 5.49) ||
                         (Math.abs(Math.abs(rx) - 6.40) < 0.12 && Math.abs(rz) <= 4.115) ||
                         (Math.abs(rz) < 0.10 && Math.abs(rx) <= 6.40);
          if (onLine) c.setRGB(0.95, 0.96, 0.98);
          else if (inCourt) c.setRGB(0.18, 0.36, 0.28);
          else c.setRGB(0.24, 0.30, 0.26);
        } else if (region === 'mariana_trench') {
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
