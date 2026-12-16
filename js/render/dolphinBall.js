import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';

function createBeachBallTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');

  const panels = ['#ef4444', '#f8fafc', '#3b82f6', '#f8fafc', '#facc15', '#f8fafc'];
  const pw = 256 / panels.length;
  panels.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(i * pw, 0, pw + 1, 128);
  });

  g.fillStyle = '#f8fafc';
  g.fillRect(0, 0, 256, 14);
  g.fillRect(0, 114, 256, 14);

  g.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  g.lineWidth = 2;
  for (let i = 0; i <= panels.length; i++) {
    g.beginPath();
    g.moveTo(i * pw, 0);
    g.lineTo(i * pw, 128);
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const BODY_ZONES = [
  { offset: new THREE.Vector3(0.42, 0.02, 0), radius: 0.14 },  // Head / melon
  { offset: new THREE.Vector3(0.06, 0.01, 0), radius: 0.18 },  // Chest / dorsal torso
  { offset: new THREE.Vector3(-0.35, 0.0, 0), radius: 0.12 },  // Aft peduncle
  { offset: new THREE.Vector3(-0.90, 0.0, 0), radius: 0.22 }   // Tail fluke paddle
];

export class DolphinBeachBall {
  constructor(scene) {
    this.scene = scene;
    this.radius = 0.28;

    const geo = new THREE.SphereGeometry(this.radius, 24, 18);
    const mat = new THREE.MeshPhysicalMaterial({
      map: createBeachBallTexture(),
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.visible = false;
    scene.add(this.mesh);

    this.active = false;
    this.fallingFree = false;
    this.ticTocAccum = 0;
    this.prevPitch = 0;
    this.prevCol = 0;
    this.balanceTime = 0;
    this.hasPrevRostrum = false;

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.spin = new THREE.Vector3();

    this.rostrumLocal = new THREE.Vector3(0.74, 0.01, 0);
    this.rostrumWorld = new THREE.Vector3();
    this.prevRostrumWorld = new THREE.Vector3();
    this.rostrumVel = new THREE.Vector3();
    this.noseAxis = new THREE.Vector3();
    this.heliQuat = new THREE.Quaternion();
    this.heliPos = new THREE.Vector3();
    this.zoneWorld = new THREE.Vector3();
    this.hitNormal = new THREE.Vector3();
    this.relVel = new THREE.Vector3();
  }

  reset() {
    this.active = false;
    this.fallingFree = false;
    this.ticTocAccum = 0;
    this.balanceTime = 0;
    this.hasPrevRostrum = false;
    this.mesh.visible = false;
  }

  dispose() {
    this.reset();
    this.scene.remove(this.mesh);
  }

  spawnOnRostrum(heli, visualScale = 1.35) {
    this.active = true;
    this.fallingFree = false;
    this.balanceTime = 0;
    this.mesh.visible = true;

    const rScaled = this.radius * Math.max(0.9, visualScale * 0.85);
    this.pos.copy(this.rostrumWorld);
    this.pos.y += rScaled + 0.08;
    this.vel.copy(this.rostrumVel);
    this.vel.y += 0.9;
    this.spin.set(0.5, 1.4, 0.5);
    this.mesh.position.copy(this.pos);
    heli.statusMsg = 'Beach Ball! Keep the dolphin balanced underneath it';
  }

  collideWithBody(heli, rScaled, visualScale) {
    const bodyVel = new THREE.Vector3(heli.vx || 0, heli.vy || 0, heli.vz || 0);
    for (let i = 0; i < BODY_ZONES.length; i++) {
      const z = BODY_ZONES[i];
      const zRad = z.radius * visualScale;
      this.zoneWorld
        .copy(z.offset)
        .multiplyScalar(visualScale)
        .applyQuaternion(this.heliQuat)
        .add(this.heliPos);

      const dist = this.pos.distanceTo(this.zoneWorld);
      const minDist = rScaled + zRad;
      if (dist < minDist && dist > 1e-4) {
        this.hitNormal.subVectors(this.pos, this.zoneWorld).divideScalar(dist);
        this.pos.copy(this.zoneWorld).addScaledVector(this.hitNormal, minDist + 0.01);

        this.relVel.subVectors(this.vel, bodyVel);
        const vn = this.relVel.dot(this.hitNormal);
        if (vn < 0) {
          const restitution = 0.82;
          this.vel.addScaledVector(this.hitNormal, -(1 + restitution) * vn);
          this.spin.set(
            (Math.random() - 0.5) * 6.0 + this.hitNormal.z * 5.0,
            (Math.random() - 0.5) * 4.0,
            (Math.random() - 0.5) * 6.0 - this.hitNormal.x * 5.0
          );
        }
        return true;
      }
    }
    return false;
  }

  update(heli, dt, sticks = null, visualScale = 1.35) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const inAir = !heli.grounded && !heli.crashed;
    const pitchCmd = sticks?.pitch ?? 0;
    const colCmd = sticks?.col ?? 0;
    const dPitch = Math.abs(pitchCmd - this.prevPitch) / safeDt;
    const dCol = Math.abs(colCmd - this.prevCol) / safeDt;
    this.prevPitch = pitchCmd;
    this.prevCol = colCmd;

    const groundLift = (visualScale - 1.0) * 0.25;
    this.heliPos.set(heli.x, heli.y + groundLift, heli.z);
    this.heliQuat.set(heli.q[1], heli.q[2], heli.q[3], heli.q[0]);
    this.rostrumWorld
      .copy(this.rostrumLocal)
      .multiplyScalar(visualScale)
      .applyQuaternion(this.heliQuat)
      .add(this.heliPos);
    this.noseAxis.set(1, 0, 0).applyQuaternion(this.heliQuat).normalize();

    if (this.hasPrevRostrum) {
      this.rostrumVel.subVectors(this.rostrumWorld, this.prevRostrumWorld).divideScalar(safeDt);
    } else {
      this.rostrumVel.set(heli.vx || 0, heli.vy || 0, heli.vz || 0);
      this.hasPrevRostrum = true;
    }
    this.prevRostrumWorld.copy(this.rostrumWorld);

    if (!this.active) {
      const isVerticalTicToc =
        dPitch > 0.85 ||
        Math.abs(pitchCmd) > 0.35 ||
        dCol > 0.9 ||
        (Math.abs(this.noseAxis.y) > 0.50 && Math.abs(colCmd) > 0.35);
      if (inAir && isVerticalTicToc) {
        this.ticTocAccum += safeDt;
      } else {
        this.ticTocAccum = Math.max(0, this.ticTocAccum - safeDt * 0.6);
      }
      if (this.ticTocAccum >= 2.0) {
        this.ticTocAccum = 0;
        this.spawnOnRostrum(heli, visualScale);
      }
      return;
    }

    const gravity = -5.4;
    this.vel.y += gravity * safeDt;
    const airDrag = Math.exp(-safeDt * 1.8);
    this.vel.x *= airDrag;
    this.vel.z *= airDrag;
    this.vel.y *= Math.exp(-safeDt * 0.8);

    this.pos.addScaledVector(this.vel, safeDt);
    this.mesh.rotation.x += this.spin.x * safeDt;
    this.mesh.rotation.y += this.spin.y * safeDt;
    this.mesh.rotation.z += this.spin.z * safeDt;

    const rScaled = this.radius * Math.max(0.9, visualScale * 0.85);
    this.mesh.scale.setScalar(rScaled / this.radius);

    if (inAir) {
      const dx = this.pos.x - this.rostrumWorld.x;
      const dy = this.pos.y - this.rostrumWorld.y;
      const dz = this.pos.z - this.rostrumWorld.z;
      const radialHoriz = Math.hypot(dx, dz);
      const catchRadius = rScaled + 0.36 * visualScale;

      const inNoseCup = dy >= -rScaled * 0.8 && dy <= rScaled * 2.2 && radialHoriz <= catchRadius;
      const relImpactSpeed = this.vel.distanceTo(this.rostrumVel);

      if (inNoseCup && (!this.fallingFree || relImpactSpeed < 5.2)) {
        if (this.fallingFree) {
          this.fallingFree = false;
          heli.statusMsg = 'Re-caught beach ball!';
        }
        this.balanceTime += safeDt;

        const restY = this.rostrumWorld.y + rScaled * 0.92;
        if (this.pos.y <= restY) {
          this.pos.y = restY;
          const relVy = this.vel.y - this.rostrumVel.y;
          const pop = Math.max(0.25, Math.min(2.2, -relVy * 0.45 + Math.max(0, this.rostrumVel.y) * 0.18));
          this.vel.y = this.rostrumVel.y + pop;
        }

        const tipGrip = 1 - Math.exp(-safeDt * 11.0);
        this.vel.x += (this.rostrumVel.x - this.vel.x) * tipGrip;
        this.vel.z += (this.rostrumVel.z - this.vel.z) * tipGrip;

        const offCenter = radialHoriz / Math.max(0.05, catchRadius);
        const tiltSlipX = this.noseAxis.x * Math.max(0, 0.85 - Math.abs(this.noseAxis.y)) * 2.4;
        const tiltSlipZ = this.noseAxis.z * Math.max(0, 0.85 - Math.abs(this.noseAxis.y)) * 2.4;

        if (offCenter < 0.40) {
          this.vel.x -= dx * 2.2 * safeDt;
          this.vel.z -= dz * 2.2 * safeDt;
        } else if (radialHoriz > 1e-4) {
          const excess = offCenter - 0.40;
          const tipAccel = 3.2 * excess * excess;
          this.vel.x += (dx / radialHoriz) * tipAccel * safeDt;
          this.vel.z += (dz / radialHoriz) * tipAccel * safeDt;
        }
        this.vel.x += tiltSlipX * safeDt;
        this.vel.z += tiltSlipZ * safeDt;

        if (radialHoriz > 1e-4) {
          this.spin.z = -(dx / rScaled) * 3.0;
          this.spin.x = (dz / rScaled) * 3.0;
        }
      } else {
        if (!this.fallingFree && (dy < -rScaled * 0.9 || radialHoriz > catchRadius * 1.25)) {
          this.fallingFree = true;
          if (this.balanceTime >= 2.0) {
            heli.statusMsg = `Dropped beach ball after ${this.balanceTime.toFixed(1)}s balance!`;
          }
        }
        this.collideWithBody(heli, rScaled, visualScale);
      }
    } else {
      this.fallingFree = true;
    }

    const groundY = terrainHeight(this.pos.x, this.pos.z) + rScaled;
    if (this.pos.y <= groundY) {
      this.pos.y = groundY;
      if (Math.abs(this.vel.y) > 0.8) {
        this.vel.y = -this.vel.y * 0.55;
        this.vel.x *= 0.75;
        this.vel.z *= 0.75;
      } else {
        this.reset();
        return;
      }
    }

    this.mesh.position.copy(this.pos);
  }
}
