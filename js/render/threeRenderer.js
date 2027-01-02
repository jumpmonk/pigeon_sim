import * as THREE from 'three';
import { getTerrainRegion, setPhotoFieldRadius, terrainHeight, terrainNormal } from '../core/math.js';
import { TerrainMesh } from './terrainMesh.js';
import { HeliModel } from './heliModel.js';
import { WindField } from './windField.js';
import { SkyEnvironment } from './skyEnvironment.js';
import { SwiftMurmuration } from './swiftMurmuration.js';
import { FollowCamera } from './followCamera.js';
import { PilotCamera } from './pilotCamera.js';
import { VrStereoRig } from './vrStereo.js';
import { PipCloseUp } from './pipCloseUp.js';
import { getLaunchPadState } from '../core/launchPad.js';

export class ThreeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    try { this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
    catch (_) { this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false }); }
    this.isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
    this.maxPixelRatio = this.isMobile ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.25);
    this.renderer.setPixelRatio(this.maxPixelRatio);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.4, 14000);
    this.pilotCam = new PilotCamera();
    this.pilotPos = this.pilotCam.pilotPos;
    this.camZoom = 1.0;
    this.autoZoom = 75;
    this.cameraMode = 'pilot';
    this.followCam = new FollowCamera();

    this.hemi = new THREE.HemisphereLight('#e0f2fe', '#6b5b45', 1.48);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fffbeb', 2.75);
    this.sun.position.set(85, 130, 110);
    this.scene.add(this.sun);

    this.terrain = new TerrainMesh(this.scene);
    this.sky = new SkyEnvironment(this.scene);
    this.heliModel = new HeliModel(this.scene);
    this.setCanopyStyle = (style) => this.heliModel?.setCanopyStyle?.(style);
    this.windField = new WindField(this.scene);
    this.murmuration = new SwiftMurmuration(this.scene);
    this.vrRig = new VrStereoRig(this.renderer, this.scene, this.camera);
    this.pipCloseUp = new PipCloseUp(this.renderer, this.scene);

    this.setLightingMode('day');
    this.bindPanoCalibrationPointer();
    this.resize();
  }

  setLightingMode(mode) { if (this.heliModel) this.heliModel.lightingMode = mode; this.sky?.setMode(mode, this.hemi, this.sun, (x, z) => this.sampleRenderedGround(x, z)); }
  setTerrainRegion(region) {
    this.terrain?.forceRefresh(0, 12);
    this.sky?.setRegion(region, this.hemi, this.sun, (x, z) => this.sampleRenderedGround(x, z));
  }
  setHeliModel(style) { this.heliModel?.setModelStyle(style); }
  setHeliScale(scale) { this.heliModel?.setVisualScale(scale); }
  setZoom(zoom) { this.camZoom = Math.max(0.6, Math.min(2.2, Number(zoom) || 1.0)); }
  setAutoZoom(pct) { this.autoZoom = Math.max(0, Math.min(100, Number(pct) ?? 75)); }
  setThermalVisibility(pct) { this.sky?.desertThermals?.setVisibilityScale?.(pct); }
  setPhotoFieldCalibration(cal = {}) { this.pilotCam.tripodHeightM = Math.max(0.15, Math.min(12.0, Number(cal.tripodHeightM) || 1.45)); setPhotoFieldRadius(cal.fieldRadiusM ?? 85); this.sky.photoField?.applyCalibration(cal); if ((getTerrainRegion() === 'photo_360' || getTerrainRegion() === 'photo_autumn_field' || getTerrainRegion() === 'photo_ingwe_beach' || getTerrainRegion() === 'photo_alps_field')) { this.pilotPos.y = this.pilotCam.tripodHeightM; this.pilotCam.seeded = false; } }
  setStereoMode(mode) { this.vrRig?.setSbsMode(mode); }
  setStereoIpd(mm) { this.vrRig?.setIpdMm(mm); }
  setVrRenderScale(sc) { this.vrRig?.setRenderScale(sc); }
  setPipEnabled(en) { this.pipCloseUp?.setEnabled(en); }
  setAnimationLoop(fn) { this.renderer.setAnimationLoop(fn); }

  bindPanoCalibrationPointer() {
    let downX = 0, downY = 0, dragging = false;
    this.canvas.addEventListener("pointerdown", (e) => {
      const cal = this.sky?.photoField?.calibrator;
      if (!cal || cal.mode === "idle") return;
      downX = e.clientX; downY = e.clientY; dragging = false;
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    this.canvas.addEventListener("pointermove", (e) => {
      const cal = this.sky?.photoField?.calibrator;
      if (!cal || cal.mode === "idle" || !(e.buttons & 1)) return;
      const dx = e.clientX - downX, dy = e.clientY - downY;
      if (Math.hypot(dx, dy) > 4) dragging = true;
      if (dragging && this.pilotCam.freeLookActive) {
        this.pilotCam.freeYaw += dx * 0.0032;
        this.pilotCam.freePitch = Math.max(-1.2, Math.min(1.2, this.pilotCam.freePitch + dy * 0.0032));
        downX = e.clientX; downY = e.clientY;
      }
    });
    this.canvas.addEventListener("pointerup", (e) => {
      const cal = this.sky?.photoField?.calibrator;
      if (!cal || cal.mode === "idle") return;
      if (!dragging) {
        const rect = this.canvas.getBoundingClientRect();
        cal.handleViewportClick(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1, this.camera);
      }
      dragging = false;
    });
  }

  setCameraMode(mode) {
    this.cameraMode = mode === 'follow' ? 'follow' : 'pilot';
    this.followCam.reset();
    if (this.cameraMode === 'pilot') this.camera.up.set(0, 1, 0);
  }

  sampleRenderedGround(x, z) {
    const n = terrainNormal(x, z);
    return { y: terrainHeight(x, z), normal: new THREE.Vector3(n[0], n[1], n[2]) };
  }

  resetCamera(heli) {
    this.pilotCam.reset((x, z) => this.sampleRenderedGround(x, z));
    if (heli?.pilotPos) Object.assign(heli.pilotPos, { x: this.pilotPos.x, y: this.pilotPos.y, z: this.pilotPos.z });
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const vv = window.visualViewport;
    const w = Math.max(1, Math.floor(vv?.width || rect?.width || window.innerWidth));
    const h = Math.max(1, Math.floor(vv?.height || rect?.height || (window.innerHeight - 110)));
    if (!this.vrRig?.isPresenting()) this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(heli, windMph, dt, sticks = null) {
    if (this.canvas.width === 0 || this.canvas.height === 0) this.resize();
    const gFn = (x, z) => this.sampleRenderedGround(x, z);
    const focusX = this.cameraMode === 'follow' ? heli.x : this.pilotPos.x;
    const focusZ = this.cameraMode === 'follow' ? heli.z : this.pilotPos.z;
    if (this.terrain.update(focusX, focusZ)) this.sky.refreshTerrainFeatures(gFn);
    this.sky.pilotY = this.pilotPos.y;
    this.sky.padState = getLaunchPadState();
    this.sky.update(this.pilotPos.x, this.pilotPos.z, windMph, dt, heli, gFn);
    this.windField.update(heli.x, heli.z, windMph, dt);
    this.murmuration.update(heli, dt, sticks, this.heliModel?.currentStyle);

    if (this.heliModel) this.heliModel.windMph = windMph;
    const heliGround = this.sampleRenderedGround(heli.x, heli.z);
    heli.renderedGroundY = heliGround.y;
    this.heliModel.update(
      heli,
      heliGround,
      dt,
      sticks,
      {
        jellies: this.sky?.jellyField?.jellies,
        martians: this.sky?.marsExplorers?.explorers,
        goats: this.sky?.everestGoats?.goats,
        goatField: this.sky?.everestGoats
      },
      this.renderer
    );

    if (this.vrRig?.isPresenting()) {
      if (this.cameraMode === 'follow') this.followCam.update(this.camera, heli, dt, this.heliModel?.visualScale || 1.35);
      this.vrRig.syncXrAnchor(this.cameraMode, this.pilotPos, this.followCam.pos, this.followCam.heading, getLaunchPadState().heading);
    } else if (this.cameraMode === 'follow') {
      this.followCam.update(this.camera, heli, dt, this.heliModel?.visualScale || 1.35);
      const naturalFov = Math.max(28, Math.min(82, 64 / this.camZoom));
      if (Math.abs(this.camera.fov - naturalFov) > 0.05) { this.camera.fov = naturalFov; this.camera.updateProjectionMatrix(); }
    } else {
      this.pilotCam.update(this.camera, heli, dt, this.camZoom, this.autoZoom);
    }
    if (heli.pilotPos) Object.assign(heli.pilotPos, { x: this.pilotPos.x, y: this.pilotPos.y, z: this.pilotPos.z });
    const activeCamPos = this.vrRig?.isPresenting() ? (this.renderer.xr.getCamera?.()?.position || this.camera.position) : this.camera.position;
    this.sky.updateCameraFade(activeCamPos, heli.y);
    this.vrRig.renderFrame(heli);
    this.pipCloseUp?.render(heli, this.pilotPos, this.heliModel?.visualScale || 1.35);
  }
}
