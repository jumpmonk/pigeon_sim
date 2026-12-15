import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { getLaunchPadState, getPilotStandPos } from '../core/launchPad.js';
import { TerrainMesh } from './terrainMesh.js';
import { HeliModel } from './heliModel.js';
import { WindField } from './windField.js';
import { SkyEnvironment } from './skyEnvironment.js';
import { SwiftMurmuration } from './swiftMurmuration.js';
import { FollowCamera } from './followCamera.js';

const DOWN_VEC = new THREE.Vector3(0, -1, 0);
const RAY_ORIGIN = new THREE.Vector3();

export class ThreeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    try { this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' }); }
    catch (_) { this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false }); }
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
    this.renderer.setPixelRatio(isMobile ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.4, 14000);
    const stand = getPilotStandPos(10.0);
    this.pilotPos = new THREE.Vector3(stand.x, terrainHeight(stand.x, stand.z) + 1.95, stand.z);
    this.camZoom = 1.0;
    this.cameraMode = 'pilot';
    this.followCam = new FollowCamera();
    this.raycaster = new THREE.Raycaster();

    this.hemi = new THREE.HemisphereLight('#e0f2fe', '#6b5b45', 1.48);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fffbeb', 2.75);
    this.sun.position.set(85, 130, 110);
    this.scene.add(this.sun);

    this.terrain = new TerrainMesh(this.scene);
    this.sky = new SkyEnvironment(this.scene);
    this.heliModel = new HeliModel(this.scene);
    this.windField = new WindField(this.scene);
    this.murmuration = new SwiftMurmuration(this.scene);

    this.setLightingMode('day');
    this.resize();
  }

  setLightingMode(mode) { this.sky?.setMode(mode, this.hemi, this.sun, (x, z) => this.sampleRenderedGround(x, z)); }
  setTerrainRegion(region) {
    this.terrain?.forceRefresh(0, 12);
    this.sky?.setRegion(region, this.hemi, this.sun, (x, z) => this.sampleRenderedGround(x, z));
  }
  setHeliModel(style) { this.heliModel?.setModelStyle(style); }
  setHeliScale(scale) { this.heliModel?.setVisualScale(scale); }
  setZoom(zoom) { this.camZoom = Math.max(0.6, Math.min(2.2, Number(zoom) || 1.0)); }

  setCameraMode(mode) {
    this.cameraMode = mode === 'follow' ? 'follow' : 'pilot';
    this.followCam.reset();
    if (this.cameraMode === 'pilot') this.camera.up.set(0, 1, 0);
  }

  sampleRenderedGround(x, z) {
    if (!this.terrain?.mesh) return { y: terrainHeight(x, z), normal: null };
    RAY_ORIGIN.set(x, 600, z);
    this.raycaster.set(RAY_ORIGIN, DOWN_VEC);
    const hits = this.raycaster.intersectObject(this.terrain.mesh, false);
    return hits.length > 0 ? { y: hits[0].point.y, normal: hits[0].face?.normal || null } : { y: terrainHeight(x, z), normal: null };
  }

  resetCamera(heli) {
    const stand = getPilotStandPos(10.0);
    const ground = this.sampleRenderedGround(stand.x, stand.z);
    this.pilotPos.set(stand.x, Math.max(terrainHeight(stand.x, stand.z), ground.y) + 1.95, stand.z);
    if (heli?.pilotPos) Object.assign(heli.pilotPos, { x: this.pilotPos.x, y: this.pilotPos.y, z: this.pilotPos.z });
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect?.width || window.innerWidth));
    const h = Math.max(1, Math.floor(rect?.height || (window.innerHeight - 110)));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(heli, windMph, dt, sticks = null) {
    if (this.canvas.width === 0 || this.canvas.height === 0) this.resize();
    const gFn = (x, z) => this.sampleRenderedGround(x, z);
    const focusX = this.cameraMode === 'follow' ? heli.x : this.pilotPos.x;
    const focusZ = this.cameraMode === 'follow' ? heli.z : this.pilotPos.z;
    if (this.terrain.update(focusX, focusZ)) this.sky.refreshTerrainFeatures(gFn);
    this.sky.update(this.pilotPos.x, this.pilotPos.z, windMph, dt, heli, gFn);
    this.windField.update(heli.x, heli.z, windMph, dt);
    this.murmuration.update(heli, dt, sticks, this.heliModel?.currentStyle);

    const heliGround = this.sampleRenderedGround(heli.x, heli.z);
    heli.renderedGroundY = heliGround.y;
    this.heliModel.update(heli, heliGround, dt, sticks, { jellies: this.sky?.jellyField?.jellies, martians: this.sky?.marsExplorers?.explorers, goats: this.sky?.everestGoats?.goats, goatField: this.sky?.everestGoats });

    const dx = heli.x - this.pilotPos.x, dz = heli.z - this.pilotPos.z, horizDist = Math.hypot(dx, dz);
    if (horizDist > 55) {
      const pull = 1 - Math.exp(-dt * 2.5);
      const nextX = this.pilotPos.x + (dx / horizDist) * (horizDist - 55) * pull;
      const nextZ = this.pilotPos.z + (dz / horizDist) * (horizDist - 55) * pull;
      const pad = getLaunchPadState();
      const nextGround = this.sampleRenderedGround(nextX, nextZ);
      if (nextGround.y >= terrainHeight(pad.x, pad.z) - 2.5 && (!nextGround.normal || nextGround.normal.y >= 0.86)) {
        this.pilotPos.x = nextX; this.pilotPos.z = nextZ;
      }
    }

    const analyticalY = terrainHeight(this.pilotPos.x, this.pilotPos.z);
    const pilotGround = this.sampleRenderedGround(this.pilotPos.x, this.pilotPos.z);
    const smoothGroundY = analyticalY * 0.65 + Math.max(analyticalY, pilotGround.y) * 0.35;
    const targetEyeY = smoothGroundY + 1.95;
    const eyeLerp = 1 - Math.exp(-Math.min(0.05, dt) * 4.5);
    this.pilotPos.y += (targetEyeY - this.pilotPos.y) * eyeLerp;
    if (this.pilotPos.y < analyticalY + 1.55) this.pilotPos.y = analyticalY + 1.55;
    if (heli.pilotPos) Object.assign(heli.pilotPos, { x: this.pilotPos.x, y: this.pilotPos.y, z: this.pilotPos.z });

    if (this.cameraMode === 'follow') {
      this.followCam.update(this.camera, heli, dt, this.heliModel?.visualScale || 1.35);
      const naturalFov = Math.max(28, Math.min(82, 64 / this.camZoom));
      if (Math.abs(this.camera.fov - naturalFov) > 0.05) { this.camera.fov = naturalFov; this.camera.updateProjectionMatrix(); }
    } else {
      this.camera.position.copy(this.pilotPos);
      const naturalFov = Math.max(20, Math.min(72, 52 / this.camZoom));
      if (Math.abs(this.camera.fov - naturalFov) > 0.05) { this.camera.fov = naturalFov; this.camera.updateProjectionMatrix(); }
      // Prevent Three.js lookAt() 180-deg zenith gimbal flip when climbing overhead
      const ldx = heli.x - this.pilotPos.x;
      const ldy = heli.y - this.pilotPos.y;
      const ldz = heli.z - this.pilotPos.z;
      const horizR = Math.hypot(ldx, ldz);
      if (horizR > 0.25) {
        this.lastPilotHorizDir = { x: ldx / horizR, z: ldz / horizR };
      }
      const hDir = this.lastPilotHorizDir || { x: 0, z: 1 };
      const zenithBlend = Math.max(0, Math.min(1, (Math.abs(ldy) / Math.max(0.1, horizR) - 2.5) / 4.0));
      this.camera.up.set(-hDir.x * zenithBlend, 1.0 - zenithBlend * 0.85, -hDir.z * zenithBlend).normalize();
      this.camera.lookAt(heli.x, heli.y, heli.z);
    }

    this.sky.updateCameraFade(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }
}
