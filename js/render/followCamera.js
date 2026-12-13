import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { Q } from '../core/math.js';

export class FollowCamera {
  constructor() {
    this.pos = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.heading = 0;
    this.seeded = false;
  }

  reset() {
    this.seeded = false;
  }

  update(camera, heli, dt, visualScale = 1.35) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const groundSpd = Math.hypot(heli.vx || 0, heli.vz || 0);

    // Follow travel direction when moving (> 2.5 m/s) so pirouettes don't spin the camera;
    // gently align behind nose only during slow upright/inverted hover
    if (groundSpd > 2.5) {
      const travelHeading = Math.atan2(heli.vz, heli.vx);
      this.steerHeading(travelHeading, safeDt, 3.2);
    } else {
      const nose = heli.q ? Q.rotateVec(heli.q, Array.of(1, 0, 0)) : Array.of(1, 0, 0);
      if (Math.hypot(nose[0], nose[2]) > 0.35) {
        const noseHeading = Math.atan2(nose[2], nose[0]);
        this.steerHeading(noseHeading, safeDt, 1.1);
      }
    }

    const scaleDist = 0.85 + (visualScale - 1.0) * 0.45;
    const speedPullback = Math.min(8.0, groundSpd * 0.35);
    const backDist = (13.5 + speedPullback) * scaleDist;
    const upOffset = (2.6 + speedPullback * 0.15) * scaleDist;

    const fx = Math.cos(this.heading);
    const fz = Math.sin(this.heading);

    const desiredX = heli.x - fx * backDist;
    const desiredY = heli.y + upOffset;
    const desiredZ = heli.z - fz * backDist;

    if (!this.seeded) {
      this.pos.set(desiredX, desiredY, desiredZ);
      this.lookTarget.set(heli.x, heli.y + 0.3, heli.z);
      this.seeded = true;
    } else {
      const posLerp = 1 - Math.exp(-safeDt * 7.5);
      this.pos.x += (desiredX - this.pos.x) * posLerp;
      this.pos.y += (desiredY - this.pos.y) * posLerp;
      this.pos.z += (desiredZ - this.pos.z) * posLerp;
      this.lookTarget.lerp(new THREE.Vector3(heli.x, heli.y + 0.3, heli.z), 1 - Math.exp(-safeDt * 18.0));
    }

    const groundY = terrainHeight(this.pos.x, this.pos.z);
    if (this.pos.y < groundY + 1.4) {
      this.pos.y = groundY + 1.4;
    }

    camera.up.set(0, 1, 0);
    camera.position.copy(this.pos);
    camera.lookAt(this.lookTarget);
  }

  steerHeading(target, dt, rate) {
    if (!this.seeded) {
      this.heading = target;
      return;
    }
    let diff = target - this.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.heading += diff * (1 - Math.exp(-dt * rate));
  }
}
