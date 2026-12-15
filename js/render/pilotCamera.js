import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { getPilotStandPos } from '../core/launchPad.js';

export class PilotCamera {
  constructor() {
    const stand = getPilotStandPos(10.0);
    this.pilotPos = new THREE.Vector3(stand.x, terrainHeight(stand.x, stand.z) + 1.95, stand.z);
    this.lookTarget = new THREE.Vector3(stand.x, this.pilotPos.y, stand.z + 10.0);
    this.lookDir = new THREE.Vector3(0, 0, 1);
    this.targetDir = new THREE.Vector3(0, 0, 1);
    this.lastHorizDir = { x: 0, z: 1 };
    this.seeded = false;
  }

  reset(sampleGroundFn) {
    const stand = getPilotStandPos(10.0);
    const ground = sampleGroundFn ? sampleGroundFn(stand.x, stand.z) : { y: terrainHeight(stand.x, stand.z) };
    this.pilotPos.set(stand.x, Math.max(terrainHeight(stand.x, stand.z), ground.y) + 1.95, stand.z);
    this.seeded = false;
  }

  update(camera, heli, dt, zoom) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    camera.position.copy(this.pilotPos);

    const naturalFov = Math.max(20, Math.min(72, 52 / zoom));
    if (Math.abs(camera.fov - naturalFov) > 0.05) {
      camera.fov = naturalFov;
      camera.updateProjectionMatrix();
    }

    const dx = heli.x - this.pilotPos.x;
    const dy = heli.y - this.pilotPos.y;
    const dz = heli.z - this.pilotPos.z;
    const dist = Math.max(0.5, Math.hypot(dx, dy, dz));

    if (!this.seeded) {
      this.lookTarget.set(heli.x, heli.y, heli.z);
      this.seeded = true;
    } else {
      this.targetDir.set(dx / dist, dy / dist, dz / dist);
      const ldx = this.lookTarget.x - this.pilotPos.x;
      const ldy = this.lookTarget.y - this.pilotPos.y;
      const ldz = this.lookTarget.z - this.pilotPos.z;
      const lDist = Math.max(0.5, Math.hypot(ldx, ldy, ldz));
      this.lookDir.set(ldx / lDist, ldy / lDist, ldz / lDist);

      const dot = Math.max(-1, Math.min(1, this.lookDir.dot(this.targetDir)));
      const angleErr = Math.acos(dot);
      const halfFovRad = (camera.fov * Math.PI) / 360;

      const normOffset = Math.min(1.6, angleErr / Math.max(0.12, halfFovRad * 0.72));
      const panRate = 2.2 + 8.5 * Math.pow(normOffset, 1.35);
      const alpha = 1 - Math.exp(-safeDt * panRate);

      this.lookTarget.x += (heli.x - this.lookTarget.x) * alpha;
      this.lookTarget.y += (heli.y - this.lookTarget.y) * alpha;
      this.lookTarget.z += (heli.z - this.lookTarget.z) * alpha;
    }

    const gdx = this.lookTarget.x - this.pilotPos.x;
    const gdy = this.lookTarget.y - this.pilotPos.y;
    const gdz = this.lookTarget.z - this.pilotPos.z;
    const horizR = Math.hypot(gdx, gdz);
    if (horizR > 0.25) {
      this.lastHorizDir.x = gdx / horizR;
      this.lastHorizDir.z = gdz / horizR;
    }
    const zenithBlend = Math.max(0, Math.min(1, (Math.abs(gdy) / Math.max(0.1, horizR) - 2.5) / 4.0));
    camera.up.set(
      -this.lastHorizDir.x * zenithBlend,
      1.0 - zenithBlend * 0.85,
      -this.lastHorizDir.z * zenithBlend
    ).normalize();

    camera.lookAt(this.lookTarget);
  }
}
