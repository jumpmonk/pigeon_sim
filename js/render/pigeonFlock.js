import * as THREE from 'three';
import { buildPigeon2Rig } from './pigeon2Model.js';
import { updatePigeon2Rig } from './pigeon2Update.js';
import { applyFlockBirdMorph } from './pigeonMorphs.js';
import { terrainHeight, terrainNormal } from '../core/math.js';

const FLOCK_COUNT = 10;

export class PigeonFlock {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);

    this.elapsed = 0;
    this.seeded = false;
    this.leadQuat = new THREE.Quaternion();
    this.upVec = new THREE.Vector3(0, 1, 0);
    this.normVec = new THREE.Vector3();
    this.slopeQuat = new THREE.Quaternion();
    this.yawQuat = new THREE.Quaternion();
    this.fwdVec = new THREE.Vector3();
    this.sideVec = new THREE.Vector3();
    this.rotMat = new THREE.Matrix4();

    this.birds = Array.from({ length: FLOCK_COUNT }, (_, i) => {
      const rig = buildPigeon2Rig();
      rig.flapPhase = (i * 2.17) % (Math.PI * 2);
      applyFlockBirdMorph(rig, i);

      const holder = new THREE.Group();
      holder.add(rig.group);
      this.root.add(holder);

      const initAngle = (i / FLOCK_COUNT) * Math.PI * 2;
      const initDist = 1.45 + (i % 5) * 0.58;

      return {
        rig,
        holder,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        targetQuat: new THREE.Quaternion(),
        orbitAngle: initAngle,
        orbitRadius: 2.2 + ((i * 17) % 10) * 0.34,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (1.1 + ((i * 13) % 10) * 0.11),
        jinkTimer: 0.2 + (i * 0.17),
        jinkX: 0,
        jinkY: 0,
        jinkZ: 0,
        glideTimer: 0.4 + (i * 0.23),
        isGliding: i % 3 === 0,
        agility: 5.5 + ((i * 7) % 10) * 0.45,
        damping: 3.1 + ((i * 5) % 10) * 0.16,
        rateMult: 0.90 + ((i * 13) % 11) * 0.022,
        scaleMult: 0.86 + ((i * 19) % 11) * 0.012,
        // Forward-only ground foraging state
        groundOffX: Math.cos(initAngle) * initDist,
        groundOffZ: Math.sin(initAngle) * initDist,
        groundHeading: ((i * 2.39996) % (Math.PI * 2)),
        groundTurnTimer: 0.8 + i * 0.45,
        walkSpeed: 0,
        peckTimer: 0.4 + i * 0.31,
        peckProgress: 0,
        isPecking: false,
        lookYaw: 0
      };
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
    this.elapsed += safeDt;

    const inAir = !heli.grounded && !heli.crashed && (heli.agl ?? 1) > 0.12;
    this.leadQuat.set(heli.q[1], heli.q[2], heli.q[3], heli.q[0]);

    for (let i = 0; i < FLOCK_COUNT; i++) {
      const b = this.birds[i];
      const bScale = visualScale * b.scaleMult;
      const groundLift = (bScale - 1.0) * 0.25;

      b.jinkTimer -= safeDt;
      if (b.jinkTimer <= 0) {
        b.jinkTimer = 0.35 + Math.random() * 1.15;
        b.jinkX = (Math.random() - 0.5) * 6.5;
        b.jinkY = (Math.random() - 0.45) * 3.8;
        b.jinkZ = (Math.random() - 0.5) * 6.5;
        if (Math.random() < 0.35) b.orbitSpeed = -b.orbitSpeed;
      }

      b.glideTimer -= safeDt;
      if (b.glideTimer <= 0) {
        b.isGliding = !b.isGliding;
        b.glideTimer = b.isGliding ? (0.45 + Math.random() * 0.85) : (0.7 + Math.random() * 1.4);
      }

      let tx, ty, tz;
      if (!inAir) {
        b.groundTurnTimer -= safeDt;
        if (b.groundTurnTimer <= 0) {
          b.groundTurnTimer = 1.1 + Math.random() * 2.4;
          const distFromLead = Math.hypot(b.groundOffX, b.groundOffZ);
          if (distFromLead > 4.4) {
            // Steer forward heading back toward the flock center
            b.groundHeading = Math.atan2(b.groundOffZ, -b.groundOffX) + (Math.random() - 0.5) * 0.7;
          } else {
            b.groundHeading += (Math.random() - 0.5) * 1.9;
          }
          b.lookYaw = (Math.random() - 0.5) * 0.65;
          // Either take a brief forward foraging walk (0.35..0.65 m/s) or stand still to peck
          b.walkSpeed = Math.random() < 0.45 ? (0.35 + Math.random() * 0.30) : 0;
        }

        b.peckTimer -= safeDt;
        if (!b.isPecking && b.peckTimer <= 0) {
          b.isPecking = true;
          b.peckProgress = 0;
          b.walkSpeed = 0; // Pause forward steps while pecking
        }
        if (b.isPecking) {
          b.peckProgress += safeDt * 5.8;
          if (b.peckProgress >= 1.0) {
            b.isPecking = false;
            b.peckProgress = 0;
            b.peckTimer = Math.random() < 0.48 ? (0.08 + Math.random() * 0.16) : (0.65 + Math.random() * 2.4);
          }
        }

        // Advance strictly along the bird's own forward nose vector (cos(h), -sin(h))
        if (b.walkSpeed > 0) {
          const fwdX = Math.cos(b.groundHeading);
          const fwdZ = -Math.sin(b.groundHeading);
          b.groundOffX += fwdX * b.walkSpeed * safeDt;
          b.groundOffZ += fwdZ * b.walkSpeed * safeDt;
        }

        tx = heli.x + b.groundOffX;
        tz = heli.z + b.groundOffZ;
        ty = terrainHeight(tx, tz) + 0.35 * bScale + groundLift;
      } else {
        b.isPecking = false;
        b.peckProgress = 0;
        b.walkSpeed = 0;
        // Re-sync ground offset to current landing spot so next touchdown starts where it lands
        b.groundOffX = b.pos.x - heli.x;
        b.groundOffZ = b.pos.z - heli.z;

        b.orbitAngle += b.orbitSpeed * safeDt;
        const rPulse = b.orbitRadius * (0.75 + 0.35 * Math.sin(this.elapsed * 1.9 + i));
        tx = heli.x + Math.cos(b.orbitAngle) * rPulse + b.jinkX;
        ty = heli.y + groundLift + 0.8 + b.jinkY;
        tz = heli.z + Math.sin(b.orbitAngle) * rPulse + b.jinkZ;
      }

      if (!this.seeded) {
        b.pos.set(tx, ty, tz);
        b.vel.set(heli.vx || 0, heli.vy || 0, heli.vz || 0);
        if (inAir) {
          b.quat.copy(this.leadQuat);
        } else {
          const n0 = terrainNormal(b.pos.x, b.pos.z);
          this.normVec.set(n0[0], n0[1], n0[2]);
          this.slopeQuat.setFromUnitVectors(this.upVec, this.normVec);
          this.yawQuat.setFromAxisAngle(this.upVec, b.groundHeading);
          b.quat.copy(this.slopeQuat).multiply(this.yawQuat);
        }
      }

      let ax = (tx - b.pos.x) * b.agility - b.vel.x * b.damping;
      let ay = (ty - b.pos.y) * b.agility - b.vel.y * b.damping;
      let az = (tz - b.pos.z) * b.agility - b.vel.z * b.damping;

      for (let j = 0; j < FLOCK_COUNT; j++) {
        if (i === j) continue;
        const other = this.birds[j];
        const dx = b.pos.x - other.pos.x;
        const dy = b.pos.y - other.pos.y;
        const dz = b.pos.z - other.pos.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq > 0.001 && dSq < 1.8) {
          const push = (1.8 - dSq) * 11.0;
          ax += dx * push;
          ay += dy * push;
          az += dz * push;
        }
      }

      b.vel.x += ax * safeDt;
      b.vel.y += ay * safeDt;
      b.vel.z += az * safeDt;
      b.pos.addScaledVector(b.vel, safeDt);

      const perchY = terrainHeight(b.pos.x, b.pos.z) + 0.35 * bScale + groundLift;
      if (!inAir) {
        b.pos.y = perchY;
        b.vel.set(0, 0, 0);

        const n = terrainNormal(b.pos.x, b.pos.z);
        this.normVec.set(n[0], n[1], n[2]);
        this.slopeQuat.setFromUnitVectors(this.upVec, this.normVec);
        this.yawQuat.setFromAxisAngle(this.upVec, b.groundHeading);
        b.targetQuat.copy(this.slopeQuat).multiply(this.yawQuat);
        b.quat.slerp(b.targetQuat, 1 - Math.exp(-safeDt * 6.5));
      } else {
        if (b.pos.y < perchY + 0.35) {
          b.pos.y = perchY + 0.35;
          if (b.vel.y < 0) b.vel.y = 0;
        }

        const spd = Math.hypot(b.vel.x, b.vel.y, b.vel.z);
        if (spd > 0.35) {
          const inv = 1 / spd;
          this.fwdVec.set(b.vel.x * inv, b.vel.y * inv, b.vel.z * inv);
          const horizSpd = Math.hypot(this.fwdVec.x, this.fwdVec.z) || 0.001;
          const latAccel = (-this.fwdVec.z * ax + this.fwdVec.x * az) / horizSpd;
          const bank = Math.max(-1.15, Math.min(1.15, latAccel * 0.075));

          this.sideVec.crossVectors(this.fwdVec, this.upVec);
          if (this.sideVec.lengthSq() < 1e-5) this.sideVec.set(0, 0, 1);
          else this.sideVec.normalize();

          const localUp = new THREE.Vector3().crossVectors(this.sideVec, this.fwdVec).normalize();
          localUp.applyAxisAngle(this.fwdVec, bank);
          this.sideVec.crossVectors(this.fwdVec, localUp).normalize();

          this.rotMat.makeBasis(this.fwdVec, localUp, this.sideVec);
          b.targetQuat.setFromRotationMatrix(this.rotMat);
          b.quat.slerp(b.targetQuat, 1 - Math.exp(-safeDt * 8.5));
        }
      }

      b.holder.position.copy(b.pos);
      b.holder.quaternion.copy(b.quat);
      b.holder.scale.set(bScale, bScale * 0.96, bScale * 0.91);

      const peckAmt = b.isPecking ? Math.pow(Math.sin(b.peckProgress * Math.PI), 0.7) : 0;
      const climbDrive = Math.max(-12, Math.min(14, b.vel.y * 2.2 + ay * 0.6));
      const proxy = {
        grounded: !inAir,
        crashed: false,
        hold: b.isGliding && b.vel.y < 1.2,
        q: [b.quat.w, b.quat.x, b.quat.y, b.quat.z],
        collectiveDeg: climbDrive,
        rpm: heli.rpm,
        airspeed: Math.hypot(b.vel.x, b.vel.y, b.vel.z),
        groundPeck: peckAmt,
        groundLookYaw: b.lookYaw
      };
      const birdRoll = Math.max(-1, Math.min(1, (-b.vel.z * ax + b.vel.x * az) * 0.04));
      const birdPitch = Math.max(-1, Math.min(1, -b.vel.y * 0.12));

      updatePigeon2Rig(b.rig, proxy, safeDt * b.rateMult, { roll: birdRoll, pitch: birdPitch });
      if (proxy.wingBeat) {
        heli.companionBeats = heli.companionBeats || [];
        heli.companionBeats.push({ ...proxy.wingBeat, x: b.pos.x, y: b.pos.y, z: b.pos.z, scale: b.scaleMult });
      }
    }
    this.seeded = true;
  }
}
