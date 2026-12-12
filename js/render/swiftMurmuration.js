import * as THREE from 'three';
import { terrainHeight, getTerrainRegion } from '../core/math.js';

const SWIFT_COUNT = 220;

function buildRealisticSwiftGeometry() {
  // Multi-panel sculpted swift: slender tapered fuselage + swept inner & outer sickle wings + forked tail
  const positions = new Float32Array([
    // Fuselage nose -> mid-body -> forked tail tips
     0.22,  0.00,  0.00,   0.02,  0.02, -0.028,   0.02,  0.02,  0.028,
     0.02,  0.02, -0.028, -0.24,  0.00, -0.048,  -0.16,  0.00,  0.00,
     0.02,  0.02,  0.028, -0.16,  0.00,  0.00,   -0.24,  0.00,  0.048,
     0.02,  0.02, -0.028, -0.16,  0.00,  0.00,    0.02,  0.02,  0.028,
    // Left inner wing (root -> carpal elbow -> trailing edge)
     0.11,  0.01, -0.02,   0.04,  0.02, -0.19,   -0.09,  0.00, -0.03,
     0.04,  0.02, -0.19,  -0.07,  0.01, -0.16,   -0.09,  0.00, -0.03,
    // Left outer swept sickle primary blade
     0.04,  0.02, -0.19,  -0.16,  0.01, -0.38,   -0.07,  0.01, -0.16,
    // Right inner wing
     0.11,  0.01,  0.02,  -0.09,  0.00,  0.03,    0.04,  0.02,  0.19,
     0.04,  0.02,  0.19,  -0.09,  0.00,  0.03,   -0.07,  0.01,  0.16,
    // Right outer swept sickle primary blade
     0.04,  0.02,  0.19,  -0.07,  0.01,  0.16,   -0.16,  0.01,  0.38
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export class SwiftMurmuration {
  constructor(scene) {
    const geo = buildRealisticSwiftGeometry();

    const phases = new Float32Array(SWIFT_COUNT);
    const tones = new Float32Array(SWIFT_COUNT * 3);
    this.airTones = tones;
    this.waterTones = new Float32Array(SWIFT_COUNT * 3);
    const col = new THREE.Color();
    for (let i = 0; i < SWIFT_COUNT; i++) {
      phases[i] = (i * 1.6180339) % (Math.PI * 2);
      // Subtle soot-brown to slate-black plumage variation
      const shade = 0.09 + ((i * 37) % 100) * 0.0007;
      col.setRGB(shade * 1.12, shade * 1.06, shade * 1.02);
      tones[i * 3] = col.r;
      tones[i * 3 + 1] = col.g;
      tones[i * 3 + 2] = col.b;
      const wShade = 0.56 + ((i * 37) % 100) * 0.0022;
      this.waterTones[i * 3] = wShade * 0.88;
      this.waterTones[i * 3 + 1] = wShade * 0.98;
      this.waterTones[i * 3 + 2] = Math.min(1.0, wShade * 1.12);
    }
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));

    this.uTime = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.62,
      metalness: 0.08,
      side: THREE.DoubleSide
    });

    // GPU vertex shader bends outer wingtips smoothly with zero extra CPU overhead
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute float aPhase;
           uniform float uTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float spanFrac = max(0.0, (abs(position.z) - 0.03) / 0.35);
           float beat = sin(uTime * 15.0 + aPhase);
           transformed.y += beat * spanFrac * spanFrac * 0.14;
           transformed.x -= abs(beat) * spanFrac * 0.03;`
        );
    };

    this.mesh = new THREE.InstancedMesh(geo, mat, SWIFT_COUNT);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(tones, 3);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this.smoothRadius = 11.0;
    this.smoothRoll = 0;
    this.smoothPitch = 0;
    this.vortexAngle = 0;
    this.wasVisible = false;
    this.lastUnderwater = null;

    this.dummy = new THREE.Object3D();
    this.birds = Array.from({ length: SWIFT_COUNT }, (_, i) => {
      const strand = i % 4;
      return {
        x: 0,
        y: 16,
        z: 12,
        vx: 4,
        vy: 0,
        vz: 0,
        strand,
        phase: (i / SWIFT_COUNT) * Math.PI * 2 + strand * 0.85,
        radialNorm: 0.32 + ((i * 73) % 100) / 148,
        vertNorm: (((i * 41) % 100) / 50) - 1.0,
        speedMult: 0.86 + ((i * 29) % 32) / 100,
        agility: 3.6 + ((i * 19) % 25) / 10,
        scale: 0.78 + ((i * 17) % 34) / 100
      };
    });
  }

  seedAround(cx, cy, cz) {
    for (let i = 0; i < SWIFT_COUNT; i++) {
      const b = this.birds[i];
      const ang = b.phase;
      const r = this.smoothRadius * b.radialNorm;
      b.x = cx + Math.cos(ang) * r;
      b.y = cy + b.vertNorm * 2.5;
      b.z = cz + Math.sin(ang) * r;
      b.vx = -Math.sin(ang) * 7.5;
      b.vy = 0;
      b.vz = Math.cos(ang) * 7.5;
    }
  }

  update(heli, dt, sticks = null, modelStyle = 'pro700') {
    const isUnderwater = getTerrainRegion() === 'mariana_trench';
    const visible = modelStyle === 'osprey_swifts';
    this.mesh.visible = visible;
    if (!visible) {
      this.wasVisible = false;
      return;
    }

    const safeDt = Math.min(0.033, Math.max(0.001, dt));
    this.uTime.value += safeDt;

    const col = Math.max(-1, Math.min(1, sticks?.col ?? 0));
    const roll = Math.max(-1, Math.min(1, sticks?.roll ?? 0));
    const pitch = Math.max(-1, Math.min(1, sticks?.pitch ?? 0));
    const yaw = Math.max(-1, Math.min(1, sticks?.yaw ?? 0));

    // Collective & Throttle Hold expand and contract the murmuration
    const targetRadius = heli.hold
      ? 4.8
      : heli.grounded
        ? 9.0
        : Math.max(4.5, Math.min(34.0, 12.5 + col * 14.0 + (heli.airspeed || 0) * 0.25));

    const lerpRate = 1 - Math.exp(-safeDt * 3.5);
    this.smoothRadius += (targetRadius - this.smoothRadius) * lerpRate;
    this.smoothRoll += (roll - this.smoothRoll) * lerpRate;
    this.smoothPitch += (pitch - this.smoothPitch) * lerpRate;

    const swirlVel = 1.05 + yaw * 1.55 + (heli.airspeed || 0) * 0.035;
    this.vortexAngle += swirlVel * safeDt;

    const centerX = heli.x + (heli.vx || 0) * 0.35 - this.smoothRoll * 3.2;
    const centerY = Math.max(terrainHeight(heli.x, heli.z) + 3.0, heli.y + 1.6 + col * 2.4);
    const centerZ = heli.z + (heli.vz || 0) * 0.35 + this.smoothPitch * 3.2;

    if (this.lastUnderwater !== isUnderwater) {
      this.mesh.instanceColor.array.set(isUnderwater ? this.waterTones : this.airTones);
      this.mesh.instanceColor.needsUpdate = true;
      this.lastUnderwater = isUnderwater;
    }

    if (!this.wasVisible) {
      this.seedAround(centerX, centerY, centerZ);
      this.wasVisible = true;
    }

    const cosR = Math.cos(this.smoothRoll * 0.42);
    const sinR = Math.sin(this.smoothRoll * 0.42);
    const cosP = Math.cos(this.smoothPitch * 0.42);
    const sinP = Math.sin(this.smoothPitch * 0.42);

    for (let i = 0; i < SWIFT_COUNT; i++) {
      const b = this.birds[i];
      const theta = this.vortexAngle * b.speedMult + b.phase;
      const wave = Math.sin(theta * 2.0 + b.strand * 1.4);

      const r = this.smoothRadius * b.radialNorm * (0.86 + 0.20 * wave);
      const lx = Math.cos(theta) * r;
      const lz = Math.sin(theta + b.strand * 0.32) * r * (0.80 + 0.16 * Math.cos(theta));
      const ly = (b.vertNorm * 0.36 + 0.24 * Math.sin(theta * 2.0 + b.strand)) * this.smoothRadius * 0.52;

      // Tilt flock ribbon plane with cyclic pitch & roll
      const y1 = ly * cosR - lz * sinR;
      const z1 = ly * sinR + lz * cosR;
      const x2 = lx * cosP - y1 * sinP;
      const y2 = lx * sinP + y1 * cosP;

      const tx = centerX + x2;
      const tz = centerZ + z1;
      const ty = Math.max(terrainHeight(tx, tz) + 1.5, centerY + y2);

      // Smooth spring-damped boid steering toward dynamic flow target
      const ax = (tx - b.x) * b.agility - b.vx * 1.45;
      const ay = (ty - b.y) * b.agility - b.vy * 1.45;
      const az = (tz - b.z) * b.agility - b.vz * 1.45;

      b.vx += ax * safeDt;
      b.vy += ay * safeDt;
      b.vz += az * safeDt;

      // Clamp flight speed to realistic swift airspeeds (4.5 .. 19 m/s)
      const spd = Math.hypot(b.vx, b.vy, b.vz) || 1;
      const clampedSpd = Math.max(4.5, Math.min(19.0, spd));
      b.vx = (b.vx / spd) * clampedSpd;
      b.vy = (b.vy / spd) * clampedSpd;
      b.vz = (b.vz / spd) * clampedSpd;

      b.x += b.vx * safeDt;
      b.y += b.vy * safeDt;
      b.z += b.vz * safeDt;

      // Orient bird nose along true 3D velocity vector & bank smoothly into lateral acceleration
      const horizSpd = Math.hypot(b.vx, b.vz) || 0.001;
      const heading = Math.atan2(-b.vz, b.vx);
      const pitchAngle = Math.atan2(b.vy, horizSpd);
      const latAccel = (-b.vz * ax + b.vx * az) / horizSpd;
      const bankAngle = Math.max(-1.05, Math.min(1.05, Math.atan2(latAccel, 9.81) * 0.85));

      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.order = 'YXZ';
      this.dummy.rotation.set(bankAngle, heading, pitchAngle);
      this.dummy.scale.setScalar(b.scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
