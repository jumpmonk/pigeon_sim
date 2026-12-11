import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { getPilotStandPos } from '../core/launchPad.js';
import { TerrainMesh } from './terrainMesh.js';
import { HeliModel } from './heliModel.js';
import { WindField } from './windField.js';
import { SkyEnvironment } from './skyEnvironment.js';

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
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.25, 650);
    const stand = getPilotStandPos(10.0);
    this.pilotPos = new THREE.Vector3(stand.x, terrainHeight(stand.x, stand.z) + 1.85, stand.z);
    this.camZoom = 1.0;

    this.setupLights();
    this.sky = new SkyEnvironment(this.scene);
    this.terrain = new TerrainMesh(this.scene);
    this.heliModel = new HeliModel(this.scene);
    this.windField = new WindField(this.scene);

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
    if (this.sky) {
      this.sky.setMode(mode, this.hemi, this.sun);
    }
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

  setZoom(zoom) {
    this.camZoom = Math.max(0.6, Math.min(2.2, Number(zoom) || 1.0));
  }

  resetCamera(heli) {
    const stand = getPilotStandPos(10.0);
    this.pilotPos.set(stand.x, terrainHeight(stand.x, stand.z) + 1.85, stand.z);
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

  render(heli, windMph, dt) {
    if (this.canvas.width === 0 || this.canvas.height === 0) this.resize();
    this.sky.update(this.pilotPos.x, this.pilotPos.z, windMph, dt);
    this.terrain.update(heli.x, heli.z);
    this.windField.update(heli.x, heli.z, windMph, dt);
    this.heliModel.update(heli);

    const dx = heli.x - this.pilotPos.x;
    const dz = heli.z - this.pilotPos.z;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist > 55) {
      const excess = horizDist - 55;
      const pull = 1 - Math.exp(-dt * 2.5);
      this.pilotPos.x += (dx / horizDist) * excess * pull;
      this.pilotPos.z += (dz / horizDist) * excess * pull;
    }

    const targetEyeY = terrainHeight(this.pilotPos.x, this.pilotPos.z) + 1.85;
    this.pilotPos.y += (targetEyeY - this.pilotPos.y) * (1 - Math.exp(-dt * 3.0));

    if (heli.pilotPos) {
      heli.pilotPos.x = this.pilotPos.x;
      heli.pilotPos.y = this.pilotPos.y;
      heli.pilotPos.z = this.pilotPos.z;
    }

    this.camera.position.copy(this.pilotPos);

    // Natural HELI-X style fixed lens (52° at 1.0x) so distance & speed changes stay proportional
    const naturalFov = Math.max(20, Math.min(72, 52 / this.camZoom));
    if (Math.abs(this.camera.fov - naturalFov) > 0.05) {
      this.camera.fov = naturalFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(heli.x, heli.y, heli.z);
    this.renderer.render(this.scene, this.camera);
  }
}
