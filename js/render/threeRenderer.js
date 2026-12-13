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
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' });
    } catch (_) {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.4, 14000);
    const stand = getPilotStandPos(10.0);
    this.pilotPos = new THREE.Vector3(stand.x, terrainHeight(stand.x, stand.z) + 1.95, stand.z);
    this.camZoom = 1.0;
    this.cameraMode = 'pilot';
    this.followCam = new FollowCamera();
    this.raycaster = new THREE.Raycaster();

    this.setupLights();
    this.sky = new SkyEnvironment(this.scene);
    this.terrain = new TerrainMesh(this.scene);
    this.heliModel = new HeliModel(this.scene);
    this.windField = new WindField(this.scene);
    this.murmuration = new SwiftMurmuration(this.scene);

    this.setLightingMode('day');
    this.resize();
  }

  setupLights() {
    this.hemi = new THREE.HemisphereLight('#e0f2fe', '#6b5b45', 1.48);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fffbeb', 2.75);
    this.sun.position.set(85, 130, 110);
    this.scene.add(this.sun);
  }

  setLightingMode(mode) {
    if (this.sky) this.sky.setMode(mode, this.hemi, this.sun);
  }

  setTerrainRegion(region) {
    if (this.sky?.setRegion) this.sky.setRegion(region, this.hemi, this.sun);
  }

  setHeliModel(style) {
    if (this.heliModel?.setModelStyle) {
      this.heliModel.setModelStyle(style);
    }
  }

  setHeliScale(scale) {
    if (this.heliModel?.setVisualScale) {
      this.heliModel.setVisualScale(scale);
    }
  }

  setCameraMode(mode) {
    this.cameraMode = mode === 'follow' ? 'follow' : 'pilot';
    this.followCam.reset();
    if (this.cameraMode === 'pilot') this.camera.up.set(0, 1, 0);
  }

  setZoom(zoom) {
    this.camZoom = Math.max(0.6, Math.min(2.2, Number(zoom) || 1.0));
  }

  sampleRenderedGround(x, z) {
    if (!this.terrain?.mesh) {
      return { y: terrainHeight(x, z), normal: null };
    }
    RAY_ORIGIN.set(x, 600, z);
    this.raycaster.set(RAY_ORIGIN, DOWN_VEC);
    const hits = this.raycaster.intersectObject(this.terrain.mesh, false);
    if (hits.length > 0) {
      return { y: hits[0].point.y, normal: hits[0].face?.normal || null };
    }
    return { y: terrainHeight(x, z), normal: null };
  }

  resetCamera(heli) {
    const stand = getPilotStandPos(10.0);
    const ground = this.sampleRenderedGround(stand.x, stand.z);
    this.pilotPos.set(stand.x, Math.max(terrainHeight(stand.x, stand.z), ground.y) + 1.95, stand.z);
    if (heli?.pilotPos) {
      heli.pilotPos.x = this.pilotPos.x;
      heli.pilotPos.y = this.pilotPos.y;
      heli.pilotPos.z = this.pilotPos.z;
    }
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
    this.sky.update(this.pilotPos.x, this.pilotPos.z, windMph, dt, heli);
    this.terrain.update(heli.x, heli.z);
    this.windField.update(heli.x, heli.z, windMph, dt);
    this.murmuration.update(heli, dt, sticks, this.heliModel?.currentStyle);

    // Raycast exact rendered ground beneath the heli so drop shadow never floats on cliff edges
    const heliGround = this.sampleRenderedGround(heli.x, heli.z);
    heli.renderedGroundY = heliGround.y;
    this.heliModel.update(heli, heliGround, dt, sticks, { jellies: this.sky?.jellyField?.jellies, martians: this.sky?.marsExplorers?.explorers });

    // Keep pilot on high ground: follow horizontally beyond 55m ONLY if destination stays on safe, non-cliff terrain
    const dx = heli.x - this.pilotPos.x;
    const dz = heli.z - this.pilotPos.z;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist > 55) {
      const excess = horizDist - 55;
      const pull = 1 - Math.exp(-dt * 2.5);
      const nextX = this.pilotPos.x + (dx / horizDist) * excess * pull;
      const nextZ = this.pilotPos.z + (dz / horizDist) * excess * pull;

      const pad = getLaunchPadState();
      const padFloorY = terrainHeight(pad.x, pad.z) - 2.5;
      const nextGround = this.sampleRenderedGround(nextX, nextZ);
      const flatEnough = !nextGround.normal || nextGround.normal.y >= 0.86;

      // Stop pilot at cliff rims & steep walls instead of walking down into the gorge
      if (nextGround.y >= padFloorY && flatEnough) {
        this.pilotPos.x = nextX;
        this.pilotPos.z = nextZ;
      }
    }

    // Hard floor on rendered mesh + analytical height so camera never dips underground
    const pilotGround = this.sampleRenderedGround(this.pilotPos.x, this.pilotPos.z);
    const minEyeY = Math.max(terrainHeight(this.pilotPos.x, this.pilotPos.z), pilotGround.y) + 1.95;
    if (this.pilotPos.y < minEyeY) {
      this.pilotPos.y = minEyeY;
    } else {
      this.pilotPos.y += (minEyeY - this.pilotPos.y) * (1 - Math.exp(-dt * 6.0));
    }

    if (heli.pilotPos) {
      heli.pilotPos.x = this.pilotPos.x;
      heli.pilotPos.y = this.pilotPos.y;
      heli.pilotPos.z = this.pilotPos.z;
    }

    if (this.cameraMode === 'follow') {
      this.followCam.update(this.camera, heli, dt, this.heliModel?.visualScale || 1.35);
      const naturalFov = Math.max(28, Math.min(82, 64 / this.camZoom));
      if (Math.abs(this.camera.fov - naturalFov) > 0.05) { this.camera.fov = naturalFov; this.camera.updateProjectionMatrix(); }
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.camera.up.set(0, 1, 0);
    this.camera.position.copy(this.pilotPos);

    const naturalFov = Math.max(20, Math.min(72, 52 / this.camZoom));
    if (Math.abs(this.camera.fov - naturalFov) > 0.05) {
      this.camera.fov = naturalFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(heli.x, heli.y, heli.z);
    this.renderer.render(this.scene, this.camera);
  }
}
