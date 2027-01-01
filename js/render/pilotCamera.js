import * as THREE from 'three';
import { getTerrainRegion, terrainHeight } from '../core/math.js';
import { getPilotStandPos } from '../core/launchPad.js';

export class PilotCamera {
  constructor() {
    this.tripodHeightM = 1.45;
    const isP360 = (getTerrainRegion() === 'photo_360' || getTerrainRegion() === 'photo_autumn_field' || getTerrainRegion() === 'photo_ingwe_beach' || getTerrainRegion() === 'photo_alps_field');
    const stand = getPilotStandPos(isP360 ? 6.0 : 10.0);
    this.pilotPos = new THREE.Vector3(stand.x, terrainHeight(stand.x, stand.z) + (isP360 ? this.tripodHeightM : 1.95), stand.z);
    this.lookTarget = new THREE.Vector3(stand.x, this.pilotPos.y, stand.z + 10.0);
    this.lookDir = new THREE.Vector3(0, 0, 1);
    this.targetDir = new THREE.Vector3(0, 0, 1);
    this.stepQuat = new THREE.Quaternion();
    this.parallelQuat = new THREE.Quaternion();
    this.seeded = false;
    this.freeLookActive = false;
    this.freeYaw = 0;
    this.freePitch = 0;
  }

  reset(sampleGroundFn) {
    const isP360 = (getTerrainRegion() === 'photo_360' || getTerrainRegion() === 'photo_autumn_field' || getTerrainRegion() === 'photo_ingwe_beach' || getTerrainRegion() === 'photo_alps_field');
    const stand = getPilotStandPos(isP360 ? 6.0 : 10.0);
    const ground = sampleGroundFn ? sampleGroundFn(stand.x, stand.z) : { y: terrainHeight(stand.x, stand.z) };
    this.pilotPos.set(stand.x, Math.max(terrainHeight(stand.x, stand.z), ground.y) + (isP360 ? this.tripodHeightM : 1.95), stand.z);
    this.seeded = false;
  }

  update(camera, heli, dt, zoom, autoZoomPct = 75) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    camera.position.copy(this.pilotPos);
    if (this.freeLookActive) { camera.rotation.order = "YXZ"; camera.rotation.set(this.freePitch, this.freeYaw, 0); return; }

    const dx0 = heli.x - this.pilotPos.x;
    const dy0 = heli.y - this.pilotPos.y;
    const dz0 = heli.z - this.pilotPos.z;
    const rawDist = Math.hypot(dx0, dy0, dz0);
    const autoAmt = Math.max(0, Math.min(1, (Number(autoZoomPct) || 0) / 100));
    const distT = Math.max(0, Math.min(1, (rawDist - 16) / 54));
    const smoothT = distT * distT * (3 - 2 * distT);
    const effectiveZoom = zoom * (1 + autoAmt * 0.85 * smoothT);

    const naturalFov = Math.max(18, Math.min(72, 52 / effectiveZoom));
    if (Math.abs(camera.fov - naturalFov) > 0.05) {
      camera.fov += (naturalFov - camera.fov) * Math.min(1, safeDt * 6.0);
      camera.updateProjectionMatrix();
    }

    const dx = heli.x - this.pilotPos.x;
    const dy = heli.y - this.pilotPos.y;
    const dz = heli.z - this.pilotPos.z;
    const dist = Math.max(0.5, Math.hypot(dx, dy, dz));
    this.targetDir.set(dx / dist, dy / dist, dz / dist);

    if (!this.seeded) {
      this.lookDir.copy(this.targetDir);
      this.lookTarget.copy(this.pilotPos).addScaledVector(this.lookDir, dist);
      camera.up.set(0, 1, 0);
      camera.lookAt(this.lookTarget);
      this.parallelQuat.copy(camera.quaternion);
      this.seeded = true;
      return;
    }

    // Linear, constant-time angular tracking along the unit sightline sphere
    const dot = Math.max(-1, Math.min(1, this.lookDir.dot(this.targetDir)));
    const angleErr = Math.acos(dot);
    const halfFovRad = (camera.fov * Math.PI) / 360;
    const edgeUrgency = Math.min(1.0, angleErr / Math.max(0.15, halfFovRad * 0.85));
    const panRate = 8.5 + 4.0 * edgeUrgency;
    const alpha = 1 - Math.exp(-safeDt * panRate);

    if (angleErr > 1e-5) {
      this.stepQuat.setFromUnitVectors(this.lookDir, this.targetDir);
      const slerpAngle = angleErr * alpha;
      const axis = new THREE.Vector3().crossVectors(this.lookDir, this.targetDir).normalize();
      this.stepQuat.setFromAxisAngle(axis, slerpAngle);
      this.lookDir.applyQuaternion(this.stepQuat).normalize();
      this.parallelQuat.premultiply(this.stepQuat).normalize();
    }

    this.lookTarget.copy(this.pilotPos).addScaledVector(this.lookDir, dist);

    const horizR = Math.hypot(this.lookDir.x, this.lookDir.z);
    const elevSlope = Math.abs(this.lookDir.y) / Math.max(0.02, horizR);

    if (elevSlope <= 4.6) {
      camera.up.set(0, 1, 0);
      camera.lookAt(this.lookTarget);
      this.parallelQuat.copy(camera.quaternion);
    } else {
      camera.up.set(0, 1, 0);
      camera.lookAt(this.lookTarget);
      const t = Math.max(0, Math.min(1, (10.0 - elevSlope) / 5.4));
      const smoothWeight = t * t * (3 - 2 * t);
      const unwindRate = 1.2 + 8.0 * smoothWeight;
      this.parallelQuat.slerp(camera.quaternion, 1 - Math.exp(-safeDt * unwindRate)).normalize();
      camera.quaternion.copy(this.parallelQuat);
    }
  }
}
