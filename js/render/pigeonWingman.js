import * as THREE from 'three';
import { buildPigeon2Rig } from './pigeon2Model.js';
import { updatePigeon2Rig } from './pigeon2Update.js';
import { terrainHeight } from '../core/math.js';

function createHenWingTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');

  g.fillStyle = '#9c8c84';
  g.fillRect(0, 0, 256, 256);

  for (let y = 14; y < 175; y += 18) {
    for (let x = 0; x < 256; x += 22) {
      g.strokeStyle = 'rgba(122, 68, 52, 0.34)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(x + ((y / 18) % 2) * 11, y, 11, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
    }
  }

  g.fillStyle = '#6e3526';
  g.fillRect(0, 126, 256, 15);
  g.fillRect(0, 154, 256, 14);

  const tip = g.createLinearGradient(0, 180, 0, 256);
  tip.addColorStop(0, 'rgba(92, 74, 68, 0)');
  tip.addColorStop(1, 'rgba(72, 56, 52, 0.90)');
  g.fillStyle = tip;
  g.fillRect(0, 180, 256, 76);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHenNeckTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#6b5350');
  grad.addColorStop(0.45, '#7a5864');
  grad.addColorStop(0.80, '#8d7874');
  grad.addColorStop(1.0, '#9c8c84');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHenTailTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8c7a74';
  g.fillRect(0, 0, 64, 256);
  g.fillStyle = '#6e3526';
  g.fillRect(0, 205, 64, 38);
  g.fillStyle = '#b8a9a2';
  g.fillRect(0, 243, 64, 13);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PigeonWingman {
  constructor(scene) {
    this.rig = buildPigeon2Rig();
    this.rig.flapPhase = 1.9;
    this.applyFemaleMorph();

    this.root = new THREE.Group();
    this.root.add(this.rig.group);
    this.root.visible = false;
    scene.add(this.root);

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.targetPos = new THREE.Vector3();
    this.targetQuat = new THREE.Quaternion();
    this.localOffset = new THREE.Vector3();
    this.phase = 0;
    this.seeded = false;
  }

  applyFemaleMorph() {
    const henWingTex = createHenWingTexture();
    const henNeckTex = createHenNeckTexture();
    const henTailTex = createHenTailTexture();

    this.rig.headGroup?.scale.multiplyScalar(0.92);
    this.rig.group.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const hex = obj.material.color?.getHexString?.();
      if (obj.material.map && hex === 'ffffff') {
        obj.material = obj.material.clone();
        if (obj.material.roughness < 0.55) {
          obj.material.map = henNeckTex;
          obj.material.metalness = 0.12;
        } else if (obj.material.side === THREE.DoubleSide) {
          obj.material.map = henTailTex;
        } else if (obj.material.roughness < 0.72) {
          obj.material.map = henWingTex;
        } else {
          obj.material.color.set('#d6ccc6');
        }
        obj.material.needsUpdate = true;
      } else if (hex === '7c8796') {
        obj.material = obj.material.clone();
        obj.material.color.set('#9c8c84');
        obj.scale.y *= 0.94;
        obj.scale.z *= 0.92;
      } else if (hex === '3b424e') {
        obj.material = obj.material.clone();
        obj.material.color.set('#6b5350');
      }
    });
  }

  setVisible(v) {
    const next = Boolean(v);
    if (!next) this.seeded = false;
    this.root.visible = next;
  }

  update(heli, dt = 0.016, sticks = null, visualScale = 1.35) {
    if (!this.root.visible) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.phase += safeDt;

    const henScale = visualScale * 0.88;
    const groundLift = (henScale - 1.0) * 0.25;
    this.targetQuat.set(heli.q[1], heli.q[2], heli.q[3], heli.q[0]);

    const weaveX = Math.sin(this.phase * 1.15) * 0.28;
    const weaveY = Math.sin(this.phase * 1.65) * 0.22;
    const weaveZ = Math.cos(this.phase * 0.95) * 0.34;
    const inAir = !heli.grounded && !heli.crashed;

    this.localOffset.set(
      -2.45 + (inAir ? weaveX : 0),
      inAir ? 0.28 + weaveY : 0,
      1.25 + (inAir ? weaveZ : 0)
    );
    this.localOffset.applyQuaternion(this.targetQuat);
    this.targetPos.set(heli.x, heli.y + groundLift, heli.z).add(this.localOffset);

    if (!this.seeded) {
      this.pos.copy(this.targetPos);
      this.vel.set(0, 0, 0);
      this.quat.copy(this.targetQuat);
      this.seeded = true;
    }

    const stiffness = inAir ? 14.0 : 28.0;
    const damping = inAir ? 6.8 : 10.5;
    const ax = (this.targetPos.x - this.pos.x) * stiffness - this.vel.x * damping;
    const ay = (this.targetPos.y - this.pos.y) * stiffness - this.vel.y * damping;
    const az = (this.targetPos.z - this.pos.z) * stiffness - this.vel.z * damping;

    this.vel.x += ax * safeDt;
    this.vel.y += ay * safeDt;
    this.vel.z += az * safeDt;
    this.pos.addScaledVector(this.vel, safeDt);

    const localGroundY = terrainHeight(this.pos.x, this.pos.z);
    const perchY = localGroundY + 0.35 * henScale + groundLift;
    if (!inAir) {
      this.pos.y = perchY;
      this.vel.y = 0;
    } else if (this.pos.y < perchY + 0.35) {
      this.pos.y = perchY + 0.35;
      if (this.vel.y < 0) this.vel.y = 0;
    }

    this.quat.slerp(this.targetQuat, 1 - Math.exp(-safeDt * 6.5));
    this.root.position.copy(this.pos);
    this.root.quaternion.copy(this.quat);
    this.root.scale.set(henScale, henScale * 0.96, henScale * 0.90);

    const wingmanProxy = {
      grounded: heli.grounded,
      crashed: false,
      hold: heli.hold,
      q: [this.quat.w, this.quat.x, this.quat.y, this.quat.z],
      collectiveDeg: (heli.collectiveDeg || 0) + Math.sin(this.phase * 2.1) * 0.9,
      rpm: heli.rpm,
      airspeed: Math.hypot(this.vel.x, this.vel.y, this.vel.z) + (heli.airspeed || 0) * 0.5
    };
    const laggedSticks = sticks ? {
      roll: sticks.roll * 0.92,
      pitch: sticks.pitch * 0.92
    } : null;

    updatePigeon2Rig(this.rig, wingmanProxy, safeDt * 1.06, laggedSticks);
    if (wingmanProxy.wingBeat) {
      heli.companionBeats = heli.companionBeats || [];
      heli.companionBeats.push({ ...wingmanProxy.wingBeat, x: this.pos.x, y: this.pos.y, z: this.pos.z, scale: 0.90 });
    }
  }
}
