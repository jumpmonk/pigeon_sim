import * as THREE from 'three';
import { createOceanWaveMaterial } from './photoWaveShader.js';
import { PanoCalibrator } from './panoCalibrator.js';

export const DEFAULT_PANORAMA_URL = './assets/panoramas/grasslands_sunset_4k.jpg';
export const PANORAMA_URLS = { photo_360: DEFAULT_PANORAMA_URL, photo_autumn_field: './assets/panoramas/autumn_field_4k.jpg', photo_ingwe_beach: './assets/panoramas/ingwe_beach_sunny_4k.jpg', photo_alps_field: './assets/panoramas/alps_field_4k.jpg' };
export const GRASSLANDS_SUNSET_CALIB = { yawDeg: 282, horizonPitchDeg: 0.3, horizonRollDeg: -0.12, tripodHeightM: 1.67, fieldRadiusM: 180 };
export const AUTUMN_FIELD_CALIB = { yawDeg: 40, horizonPitchDeg: -0.51, horizonRollDeg: 0.33, tripodHeightM: 0.83, fieldRadiusM: 180 };
export const PHOTO_SCENE_PRESETS = {
  photo_360: GRASSLANDS_SUNSET_CALIB,
  photo_autumn_field: AUTUMN_FIELD_CALIB,
  photo_ingwe_beach: { yawDeg: 265, horizonPitchDeg: -0.11, horizonRollDeg: 0.13, tripodHeightM: 1.65, fieldRadiusM: 180 },
  photo_alps_field: { yawDeg: 282, horizonPitchDeg: -0.49, horizonRollDeg: 2.31, tripodHeightM: 1.82, fieldRadiusM: 180 }
};

function createMarkerRingTex(labelText) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(250, 204, 21, 0.92)';
  g.lineWidth = 8;
  g.beginPath();
  g.arc(128, 128, 108, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(128, 12); g.lineTo(128, 244);
  g.moveTo(12, 128); g.lineTo(244, 128);
  g.stroke();
  g.fillStyle = 'rgba(15, 23, 42, 0.85)';
  g.fillRect(58, 108, 140, 40);
  g.fillStyle = '#fde047';
  g.font = 'bold 26px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(labelText, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PhotoField360 {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.showMarkers = false;
    this.calib = { ...GRASSLANDS_SUNSET_CALIB };
    this.rawSunAzimuth = 0;
    this.rawSunElev = 0.25;
    this.sunVector = new THREE.Vector3(85, 130, 110);

    const geo = new THREE.SphereGeometry(8500, 64, 40);
    geo.scale(-1, 1, 1);
    const waveMat = createOceanWaveMaterial();
    this.mat = waveMat.mat;
    this.mat.color = waveMat.uniforms.uTint.value;
    this.waveUniforms = waveMat.uniforms;
    this.sphere = new THREE.Mesh(geo, this.mat);
    this.sphere.rotation.order = 'YXZ';
    this.sphere.renderOrder = -2;
    this.sphere.frustumCulled = false;
    this.sphere.visible = false;
    scene.add(this.sphere);

    this.nearMarker = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: createMarkerRingTex('20 ft (6m)'), transparent: true, depthWrite: false, fog: false, toneMapped: false })
    );
    this.farMarker = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 5.5).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: createMarkerRingTex('115 ft (35m)'), transparent: true, depthWrite: false, fog: false, toneMapped: false })
    );
    this.nearMarker.renderOrder = -1;
    this.farMarker.renderOrder = -1;
    this.nearMarker.visible = false;
    this.farMarker.visible = false;
    scene.add(this.nearMarker);
    scene.add(this.farMarker);

    const floodCanvas = document.createElement("canvas");
    floodCanvas.width = 256; floodCanvas.height = 256;
    const fg = floodCanvas.getContext("2d");
    const fGrad = fg.createRadialGradient(128, 128, 8, 128, 128, 126);
    fGrad.addColorStop(0.0, "rgba(255, 246, 220, 0.24)");
    fGrad.addColorStop(0.45, "rgba(248, 236, 204, 0.10)");
    fGrad.addColorStop(0.80, "rgba(235, 224, 198, 0.025)");
    fGrad.addColorStop(1.0, "rgba(235, 224, 198, 0.0)");
    fg.fillStyle = fGrad; fg.fillRect(0, 0, 256, 256);
    const floodTex = new THREE.CanvasTexture(floodCanvas);
    floodTex.colorSpace = THREE.SRGBColorSpace;
    this.backFloodMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: floodTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    );
    this.backFloodMesh.renderOrder = -1;
    this.backFloodMesh.visible = false;
    scene.add(this.backFloodMesh);


    this.calibrator = new PanoCalibrator(scene, this.sphere);
    this.loader = new THREE.TextureLoader();
    this.loadedUrl = '';
    this.applyCalibration(this.calib);
  }

  applyCalibration(nextCalib = {}) {
    Object.assign(this.calib, nextCalib);
    const yawRad = ((Number(this.calib.yawDeg) || 0) * Math.PI) / 180;
    const pitchRad = ((Number(this.calib.horizonPitchDeg) || 0) * Math.PI) / 180;
    const rollRad = ((Number(this.calib.horizonRollDeg) || 0) * Math.PI) / 180;
    this.sphere.rotation.set(pitchRad, yawRad, rollRad);
    this.syncSunLighting();
  }

  setLightingMode(mode) {
    if (this.backFloodMesh) this.backFloodMesh.visible = this.active && mode === "spotlight";
    this.lightingMode = mode || "day";
    if (this.waveUniforms) this.waveUniforms.uNightMode.value = (mode === "night" || mode === "spotlight") ? 1.0 : 0.0;
    if (mode === "spotlight") {
      this.mat.color.set("#0c1220");
    } else if (mode === "night") {
      this.mat.color.set("#22304a");
    } else {
      this.mat.color.set("#ebeef2");
    }
    this.mat.needsUpdate = true;
  }

  setMarkersVisible(vis) {
    this.showMarkers = Boolean(vis);
    this.nearMarker.visible = this.active && this.showMarkers;
    this.farMarker.visible = this.active && this.showMarkers;
    this.calibrator?.setGridVisible(this.showMarkers, this.active);
    this.calibrator?.setGridVisible(this.showMarkers, this.active);
  }

  loadUrl(url = DEFAULT_PANORAMA_URL) {
    if (this.waveUniforms) {
      this.waveUniforms.uWaveActive.value = String(url || "").includes("ingwe_beach") ? 1.0 : 0.0;
      this.waveUniforms.uAuroraActive.value = String(url || "").includes("alps_field") ? 1.0 : 0.0;
    }
    if (!url || url === this.loadedUrl) return;
    this.loadedUrl = url;
    this.loader.load(url, (tex) => {
      let finalTex = tex;
      if ((url.includes("grasslands_sunset") || url.includes("alps_field")) && tex.image) {
        try {
          const c = document.createElement("canvas");
          c.width = tex.image.width || 4096;
          c.height = tex.image.height || 2048;
          const g = c.getContext("2d");
          g.filter = url.includes("alps_field") ? "saturate(1.04) contrast(1.04)" : "saturate(1.00) contrast(1.02)";
          g.drawImage(tex.image, 0, 0, c.width, c.height);
          finalTex = new THREE.CanvasTexture(c);
          tex.dispose();
        } catch (_) {}
      }
      finalTex.colorSpace = THREE.SRGBColorSpace;
      finalTex.generateMipmaps = false;
      finalTex.minFilter = THREE.LinearFilter;
      finalTex.magFilter = THREE.LinearFilter;
      if (finalTex.image) this.detectSunFromImage(finalTex.image);
      if (this.mat.map) this.mat.map.dispose();
      this.mat.map = finalTex;
      if (this.waveUniforms) this.waveUniforms.uMap.value = finalTex;
      this.mat.needsUpdate = true;
    });
  }

  detectSunFromImage(img) {
    try {
      const w = 128, h = 64;
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data;
      let bestScore = -1, bestX = 0, bestY = 16;
      for (let y = 2; y < Math.floor(h * 0.52); y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const lum = d[i] * 0.35 + d[i + 1] * 0.45 + d[i + 2] * 0.20;
          if (lum > bestScore) { bestScore = lum; bestX = x; bestY = y; }
        }
      }
      // Equirectangular u -> local azimuth before sphere.rotation.y
      this.rawSunAzimuth = (0.5 - (bestX / w)) * Math.PI * 2;
      this.rawSunElev = Math.max(0.08, (0.5 - bestY / h) * Math.PI);
      this.syncSunLighting();
    } catch (_) {}
  }

  syncSunLighting() {
    const yawRad = ((Number(this.calib.yawDeg) || 0) * Math.PI) / 180;
    const worldAz = this.rawSunAzimuth + yawRad;
    const cosE = Math.cos(this.rawSunElev);
    const sx = Math.sin(worldAz) * cosE;
    const sy = Math.sin(this.rawSunElev);
    const sz = Math.cos(worldAz) * cosE;
    this.sunVector.set(sx * 180, sy * 180, sz * 180);
    // Shadow points opposite the sun; clamp horizontal stretch for low sunset angles
    const stretch = Math.min(3.8, Math.max(0.32, (cosE / Math.max(0.16, sy)) * 0.62));
    const shadowElongation = Math.min(3.2, Math.max(1.0, (cosE / Math.max(0.20, sy)) * 0.72));
    const horizLen = Math.max(0.001, Math.hypot(sx, sz));
    if (typeof window !== "undefined") {
      window.__pigeonPanoSun = {
        x: (-sx / horizLen) * stretch,
        z: (-sz / horizLen) * stretch,
        isLowSun: this.rawSunElev < 0.26,
        elongation: shadowElongation
      };
    }
  }

  setVisible(vis) {
    this.active = Boolean(vis);
    if (this.backFloodMesh) this.backFloodMesh.visible = this.active && this.lightingMode === "spotlight";
    this.sphere.visible = this.active;
    this.nearMarker.visible = this.active && this.showMarkers;
    this.farMarker.visible = this.active && this.showMarkers;
    if (this.active) this.syncSunLighting();
    if (typeof window !== "undefined" && !this.active) window.__pigeonPanoSun = null;
    if (this.active && !this.loadedUrl) this.loadUrl(DEFAULT_PANORAMA_URL);
  }

  update(camPos, padState = null, dt = 0.016) {
    if (this.waveUniforms && (this.waveUniforms.uWaveActive.value > 0.5 || this.waveUniforms.uAuroraActive.value > 0.5)) {
      this.waveUniforms.uWaveTime.value += Math.min(0.05, Math.max(0.001, dt || 0.016));
    }
    if (!this.active) return;
    const pos = camPos?.position || camPos;
    if (pos) {
      this.sphere.position.set(pos.x, pos.y, pos.z);
      const hdg = padState?.heading || 0;
      const fx = Math.sin(hdg);
      const fz = Math.cos(hdg);
      this.nearMarker.position.set(pos.x + fx * 6.0, 0.015, pos.z + fz * 6.0);
      this.farMarker.position.set(pos.x + fx * 35.0, 0.015, pos.z + fz * 35.0);
      this.calibrator?.update(pos, this.active);
      if (this.backFloodMesh) {
        this.backFloodMesh.position.set(pos.x + fx * 16.0, 0.01, pos.z + fz * 16.0);
        this.backFloodMesh.rotation.y = Math.atan2(fx, fz);
      }
    }
  }
}
