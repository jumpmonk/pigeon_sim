import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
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
    this.camera = new THREE.PerspectiveCamera(44, 1, 0.2, 650);
    this.pilotPos = new THREE.Vector3(0, terrainHeight(0, 12.0) + 1.85, -3.5);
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
    this.hemi = new THREE.HemisphereLight('#e0f2fe', '#6b5b45', 1.45);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fffbeb', 2.65);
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

  setZoom(zoom) {
    this.camZoom = Math.max(0.6, Math.min(2.2, Number(zoom) || 1.0));
  }

  resetCamera(heli) {
    this.pilotPos.set(heli.x, terrainHeight(heli.x, 12.0) + 1.85, -3.5);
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
    this.sky.update(heli.x, windMph, dt);
    this.terrain.update(heli.x);
    this.windField.update(heli.x, windMph, dt);
    this.heliModel.update(heli);

    const dx = heli.x - this.pilotPos.x;
    if (Math.abs(dx) > 38) {
      const targetX = heli.x - Math.sign(dx) * 38;
      this.pilotPos.x += (targetX - this.pilotPos.x) * (1 - Math.exp(-dt * 2.5));
    }
    const targetEyeY = terrainHeight(this.pilotPos.x, -3.5) + 1.85;
    this.pilotPos.y += (targetEyeY - this.pilotPos.y) * (1 - Math.exp(-dt * 3.0));

    this.camera.position.copy(this.pilotPos);
    const slantRange = this.camera.position.distanceTo(this.heliModel.root.position);
    const dynamicFov = Math.max(16, Math.min(54, (46 / this.camZoom) - Math.min(18, slantRange * 0.16)));
    if (Math.abs(this.camera.fov - dynamicFov) > 0.05) {
      this.camera.fov = dynamicFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(heli.x, heli.y + 0.15, heli.z);
    this.renderer.render(this.scene, this.camera);
  }
}
