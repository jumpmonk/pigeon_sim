import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { getPilotStandPos } from '../core/launchPad.js';

const UP_VEC = new THREE.Vector3(0, 1, 0);
const FWD_LOCAL = new THREE.Vector3(1, 0, 0);
const PILOT_LOCK_RADIUS_M = 30.48; // 100 feet

export function updateOwlHeadLock(rig, heli, safeDt, inAir) {
  if (!rig.headWorldTarget) {
    rig.headWorldTarget = new THREE.Vector3(heli.x + 12, heli.y, heli.z);
    rig.lockedAimPos = rig.headWorldTarget.clone();
    rig.bodyQuat = new THREE.Quaternion();
    rig.invBodyQuat = new THREE.Quaternion();
    rig.headWorldPos = new THREE.Vector3();
    rig.lookDir = new THREE.Vector3();
    rig.rightVec = new THREE.Vector3();
    rig.headUp = new THREE.Vector3();
    rig.rotMat = new THREE.Matrix4();
    rig.desiredWorldQuat = new THREE.Quaternion();
    rig.localHeadQuat = new THREE.Quaternion();
    rig.localEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  }

  rig.bodyQuat.set(heli.q[1], heli.q[2], heli.q[3], heli.q[0]).normalize();
  rig.invBodyQuat.copy(rig.bodyQuat).invert();
  rig.headWorldPos
    .set(0.162, 0.036, 0)
    .applyQuaternion(rig.bodyQuat)
    .add(new THREE.Vector3(heli.x, heli.y, heli.z));

  const spd = Math.hypot(heli.vx || 0, heli.vy || 0, heli.vz || 0);
  const fwdWorld = FWD_LOCAL.clone().applyQuaternion(rig.bodyQuat);
  const flightDir = spd > 1.8
    ? new THREE.Vector3(heli.vx / spd, Math.max(-0.45, Math.min(0.45, (heli.vy || 0) / spd)), heli.vz / spd).normalize()
    : new THREE.Vector3(fwdWorld.x, 0, fwdWorld.z).normalize();

  // Compute exact 3D world eye-level position of the pilot stand
  const stand = getPilotStandPos(10.0);
  const pilotX = heli.pilotPos?.x ?? stand.x;
  const pilotZ = heli.pilotPos?.z ?? stand.z;
  const pilotY = heli.pilotPos?.y ?? (terrainHeight(pilotX, pilotZ) + 1.75);

  const distToPilot = Math.hypot(rig.headWorldPos.x - pilotX, rig.headWorldPos.y - pilotY, rig.headWorldPos.z - pilotZ);

  if (!inAir || distToPilot <= PILOT_LOCK_RADIUS_M) {
    // Within 100 ft of the pilot (or perched): lock gaze steadily onto the pilot
    rig.headWorldTarget.set(pilotX, pilotY, pilotZ);
  } else {
    // Beyond 100 ft: keep head stabilized steadily along the direction of flight
    rig.headWorldTarget.copy(rig.headWorldPos).addScaledVector(flightDir, 24.0);
  }

  const saccadeAlpha = 1 - Math.exp(-safeDt * 16.0);
  rig.lockedAimPos.lerp(rig.headWorldTarget, saccadeAlpha);

  rig.lookDir.subVectors(rig.lockedAimPos, rig.headWorldPos);
  if (rig.lookDir.lengthSq() > 1e-4) {
    rig.lookDir.normalize();
    rig.rightVec.crossVectors(rig.lookDir, UP_VEC);
    if (rig.rightVec.lengthSq() < 1e-4) rig.rightVec.set(0, 0, 1);
    else rig.rightVec.normalize();

    rig.headUp.crossVectors(rig.rightVec, rig.lookDir).normalize();
    rig.rotMat.makeBasis(rig.lookDir, rig.headUp, rig.rightVec);
    rig.desiredWorldQuat.setFromRotationMatrix(rig.rotMat);

    rig.localHeadQuat.copy(rig.invBodyQuat).multiply(rig.desiredWorldQuat);
    rig.localEuler.setFromQuaternion(rig.localHeadQuat, 'YXZ');
    rig.localEuler.y = Math.max(-2.20, Math.min(2.20, rig.localEuler.y));
    const yawRatio = Math.min(1.0, Math.abs(rig.localEuler.y) / 1.4);
    const minPitch = -0.38 + 0.32 * yawRatio;
    rig.localEuler.z = Math.max(minPitch, Math.min(0.95, rig.localEuler.z));
    rig.localEuler.x = Math.max(-0.85, Math.min(0.85, rig.localEuler.x));
    rig.headGroup.rotation.copy(rig.localEuler);

    const pitchDown = Math.max(0, -rig.localEuler.z);
    const turnMag = Math.min(1.0, Math.hypot(yawRatio, pitchDown / 0.45));
    const sideShift = -Math.sin(rig.localEuler.y) * 0.024 * yawRatio;
    rig.headGroup.position.set(0.068 * turnMag, 0.044 * turnMag, sideShift);
  }
}
