import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { getPilotStandPos } from '../core/launchPad.js';

const UP_VEC = new THREE.Vector3(0, 1, 0);
const BODY_UP_LOCAL = new THREE.Vector3(0, 1, 0);
const FWD_LOCAL = new THREE.Vector3(1, 0, 0);
const PILOT_LOCK_RADIUS_M = 9.14; // 30 feet close-range gaze lock

export function updateOwlHeadLock(rig, heli, safeDt, inAir) {
  if (!rig?.headBone) return;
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
    .set(0.180, 0.047, 0)
    .applyQuaternion(rig.bodyQuat)
    .add(new THREE.Vector3(heli.x, heli.y, heli.z));

  const fwdWorld = FWD_LOCAL.clone().applyQuaternion(rig.bodyQuat).normalize();
  const flightDir = fwdWorld;

  const stand = getPilotStandPos(10.0);
  const pilotX = heli.pilotPos?.x ?? stand.x;
  const pilotZ = heli.pilotPos?.z ?? stand.z;
  const pilotY = heli.pilotPos?.y ?? (terrainHeight(pilotX, pilotZ) + 1.75);

  const distToPilot = Math.hypot(rig.headWorldPos.x - pilotX, rig.headWorldPos.y - pilotY, rig.headWorldPos.z - pilotZ);

  const forwardAim = rig.headWorldPos.clone().addScaledVector(flightDir, 24.0);
  if (!inAir) {
    rig.headWorldTarget.set(pilotX, pilotY, pilotZ);
  } else if (distToPilot <= PILOT_LOCK_RADIUS_M) {
    const closeWeight = Math.min(1.0, Math.max(0.0, (PILOT_LOCK_RADIUS_M - distToPilot) / 2.4));
    rig.headWorldTarget.copy(forwardAim).lerp(new THREE.Vector3(pilotX, pilotY, pilotZ), closeWeight);
  } else {
    rig.headWorldTarget.copy(forwardAim);
  }

  const saccadeAlpha = 1 - Math.exp(-safeDt * 16.0);
  rig.lockedAimPos.lerp(rig.headWorldTarget, saccadeAlpha);

  rig.lookDir.subVectors(rig.lockedAimPos, rig.headWorldPos);
  if (rig.lookDir.lengthSq() > 1e-4) {
    rig.lookDir.normalize();
    // Use body dorsal axis (blended gently toward world UP when upright) so inverted flight never hits a 180-deg roll/yaw gimbal lock
    const bodyUp = BODY_UP_LOCAL.clone().applyQuaternion(rig.bodyQuat);
    const uprightness = Math.max(0, bodyUp.y);
    const refUp = bodyUp.lerp(UP_VEC, uprightness * 0.35).normalize();

    rig.rightVec.crossVectors(rig.lookDir, refUp);
    if (rig.rightVec.lengthSq() < 1e-4) rig.rightVec.set(0, 0, 1);
    else rig.rightVec.normalize();

    rig.headUp.crossVectors(rig.rightVec, rig.lookDir).normalize();
    rig.rotMat.makeBasis(rig.lookDir, rig.headUp, rig.rightVec);
    rig.desiredWorldQuat.setFromRotationMatrix(rig.rotMat);

    rig.localHeadQuat.copy(rig.invBodyQuat).multiply(rig.desiredWorldQuat);
    rig.localEuler.setFromQuaternion(rig.localHeadQuat, 'YXZ');

    // Unwrap yaw continuously & add rear-hemisphere hysteresis so crossing behind 180 deg never whips 270 deg
    let rawYaw = rig.localEuler.y;
    const prevYaw = rig.smoothYaw ?? rawYaw;
    while (rawYaw - prevYaw > Math.PI) rawYaw -= Math.PI * 2;
    while (rawYaw - prevYaw < -Math.PI) rawYaw += Math.PI * 2;

    const maxYaw = 2.18; // ~125 deg anatomical limit per side
    let clampedYaw = Math.max(-maxYaw, Math.min(maxYaw, rawYaw));
    // Hysteresis: if target is directly behind (> 2.35 rad), hold current side until target crosses at least 0.32 rad past 180 deg
    if (Math.abs(rawYaw) > 2.35 && Math.sign(rawYaw) !== Math.sign(prevYaw) && Math.abs(prevYaw) > 1.5) {
      clampedYaw = Math.sign(prevYaw) * maxYaw;
    }

    const clampedPitch = Math.max(-0.72, Math.min(0.82, rig.localEuler.z));
    const clampedRoll = Math.max(-0.75, Math.min(0.75, rig.localEuler.x));

    const headAlpha = 1 - Math.exp(-safeDt * 9.5);
    rig.smoothYaw = prevYaw + (clampedYaw - prevYaw) * headAlpha;
    rig.smoothPitch = (rig.smoothPitch ?? clampedPitch) + (clampedPitch - (rig.smoothPitch ?? clampedPitch)) * headAlpha;
    rig.smoothRoll = (rig.smoothRoll ?? clampedRoll) + (clampedRoll - (rig.smoothRoll ?? clampedRoll)) * headAlpha;

    // Share 35% of cervical rotation across neckBone and 65% on headBone for smooth plumage deformation
    if (rig.neckBone) {
      rig.neckBone.rotation.set(rig.smoothRoll * 0.35, rig.smoothYaw * 0.35, rig.smoothPitch * 0.35, 'YXZ');
    }
    rig.headBone.rotation.set(rig.smoothRoll * 0.65, rig.smoothYaw * 0.65, rig.smoothPitch * 0.65, 'YXZ');
  }
}
