import * as THREE from 'three';
import { solveHorizonFromLocalRays } from './panoHorizonMath.js';

export class PanoCalibrator {
  constructor(scene, sphere) {
    this.sphere = sphere;
    this.mode = 'idle';
    this.localRays = [];
    this.lastFitErrorDeg = null;
    this.showGrid = false;
    this.onCalibChange = null;
    this.onStateChange = null;

    this.markerMeshes = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(145, 16, 12),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', depthTest: false, fog: false, toneMapped: false })
      );
      m.visible = false;
      m.renderOrder = 10;
      this.sphere.add(m);
      return m;
    });

    this.gridGroup = new THREE.Group();
    this.gridGroup.visible = false;
    scene.add(this.gridGroup);

    const hPts = Array.from({ length: 181 }, (_, i) => {
      const a = (i / 180) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * 4200, 0, Math.sin(a) * 4200);
    });
    this.horizonLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(hPts),
      new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.78, depthTest: false, fog: false })
    );
    this.horizonLine.renderOrder = 5;
    this.gridGroup.add(this.horizonLine);

    const axisPts = [];
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const cx = Math.cos(a) * 4200;
      const cz = Math.sin(a) * 4200;
      axisPts.push(new THREE.Vector3(cx, -520, cz), new THREE.Vector3(cx, 520, cz));
    }
    this.axisGuides = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(axisPts),
      new THREE.LineBasicMaterial({ color: "#fde047", transparent: true, opacity: 0.72, depthTest: false, fog: false })
    );
    this.axisGuides.renderOrder = 6;
    this.gridGroup.add(this.axisGuides);

    this.distanceRings = [6.0, 15.0, 35.0, 75.0, 150.0, 250.0].map((r, idx) => {
      const pts = Array.from({ length: 97 }, (_, i) => {
        const a = (i / 96) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(a) * r, 0.02, Math.sin(a) * r);
      });
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: idx === 0 ? '#fde047' : '#38bdf8', transparent: true, opacity: idx === 0 ? 0.85 : 0.45, fog: false })
      );
      this.gridGroup.add(line);
      return line;
    });
  }

  startHorizon4() { this.mode = 'horizon4'; this.localRays = []; this.lastFitErrorDeg = null; this.setGridVisible(true); this.syncMarkers(); this.onStateChange?.(); }
  startGround20() { this.mode = 'ground20'; this.setGridVisible(true); this.onStateChange?.(); }
  cancel() { this.mode = 'idle'; this.localRays = []; this.syncMarkers(); this.onStateChange?.(); }
  setGridVisible(vis, isPanoActive = true) { this.showGrid = Boolean(vis); this.gridGroup.visible = Boolean(isPanoActive) && this.showGrid; }
  syncMarkers() {
    for (let i = 0; i < 4; i++) {
      const d = this.localRays[i];
      this.markerMeshes[i].visible = Boolean(d);
      if (d) this.markerMeshes[i].position.copy(d).multiplyScalar(8100);
    }
  }

  handleViewportClick(ndcX, ndcY, camera) {
    if (this.mode === 'idle' || !camera) return false;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const worldDir = raycaster.ray.direction.clone().normalize();

    if (this.mode === 'horizon4') {
      const localDir = worldDir.clone().applyQuaternion(this.sphere.quaternion.clone().invert()).normalize();
      this.localRays.push(localDir);
      this.syncMarkers();
      if (this.localRays.length >= 4) {
        const solved = solveHorizonFromLocalRays(this.localRays);
        if (!solved || solved.error) {
          this.lastErrorMsg = solved?.error || "Spread clicks around all 4 sides (N, E, S, W).";
          this.localRays = [];
          this.syncMarkers();
          this.onStateChange?.();
          return true;
        }
        this.lastErrorMsg = null;
        this.lastFitErrorDeg = solved.rmsDeg;
        this.mode = 'idle';
        this.onCalibChange?.({ horizonPitchDeg: solved.horizonPitchDeg, horizonRollDeg: solved.horizonRollDeg });
        setTimeout(() => { if (this.mode === 'idle') { this.localRays = []; this.syncMarkers(); } }, 1800);
      }
      this.onStateChange?.();
      return true;
    }

    if (this.mode === 'ground20') {
      const horiz = Math.hypot(worldDir.x, worldDir.z);
      if (worldDir.y < -0.02 && horiz > 0.05) {
        const solvedHeight = Math.max(0.15, Math.min(12.0, Number((6.0 * (-worldDir.y / horiz)).toFixed(2))));
        this.mode = 'idle';
        this.onCalibChange?.({ tripodHeightM: solvedHeight });
        this.onStateChange?.();
      }
      return true;
    }
    return false;
  }

  update(pilotPos, isPanoActive) {
    this.gridGroup.visible = Boolean(isPanoActive) && this.showGrid;
    if (!this.gridGroup.visible || !pilotPos) return;
    this.horizonLine.position.set(pilotPos.x, pilotPos.y, pilotPos.z);
    if (this.axisGuides) this.axisGuides.position.set(pilotPos.x, pilotPos.y, pilotPos.z);
    for (const ring of this.distanceRings) ring.position.set(pilotPos.x, 0.02, pilotPos.z);
  }
}
