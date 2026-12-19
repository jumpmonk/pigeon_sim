import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { PilotCamera } from '../js/render/pilotCamera.js';
import { Q, terrainHeight, terrainNormal, setTerrainRegion, getWindShearFactor } from '../js/core/math.js';
import { setLaunchPad } from '../js/core/launchPad.js';
import { HeliPhysics } from '../js/physics/heliPhysics.js';
import { conditionInputs } from '../js/physics/inputConditioner.js';

const NEUTRAL = { col: 0, yaw: 0, pitch: 0, roll: 0 };

describe('Quaternion & Coordinate Transforms', () => {
  it('preserves vector magnitude under arbitrary 3D rotations', () => {
    const q = Q.norm(Q.mul(
      Q.fromAxisAngle(0, 1, 0, 1.15),
      Q.fromAxisAngle(1, 0, 0, -0.62)
    ));
    const v = [3.4, -1.8, 5.1];
    const rotated = Q.rotateVec(q, v);
    expect(Math.hypot(...rotated)).toBeCloseTo(Math.hypot(...v), 8);
  });

  it('produces unit-length terrain surface normals with positive upward Y', () => {
    setTerrainRegion('gorge');
    setLaunchPad(15, -18, 2.55);
    const n = terrainNormal(42, -31);
    expect(Math.hypot(...n)).toBeCloseTo(1.0, 6);
    expect(n[1]).toBeGreaterThan(0);
  });

  it('scales wind shear monotonically with altitude AGL', () => {
    expect(getWindShearFactor(2)).toBeLessThan(getWindShearFactor(25));
    expect(getWindShearFactor(25)).toBeCloseTo(1.0, 5);
  });
});

describe('6-DOF FBL Flight Dynamics Invariants', () => {
  let heli;

  beforeEach(() => {
    globalThis.window = {};
    setTerrainRegion('gorge');
    setLaunchPad(15, -18, 2.55);
    heli = new HeliPhysics();
    heli.applyConfig({ preset: 'smack', rpm: 2300, maxCollectiveDeg: 14.0 });
    heli.reset();
  });

  it('clamps airframe to terrain surface on reset and prevents subterranean penetration', () => {
    const groundY = terrainHeight(heli.x, heli.z);
    expect(heli.grounded).toBe(true);
    expect(heli.agl).toBe(0);
    expect(heli.y).toBeGreaterThan(groundY);
  });

  it('generates symmetric positive and negative vertical thrust upright vs inverted', () => {
    const dt = 1 / 240;
    // Upright climb
    heli.grounded = false;
    heli.y += 20;
    for (let i = 0; i < 120; i++) heli.step(dt, { ...NEUTRAL, col: 0.8 }, 0);
    const uprightVy = heli.vy;

    // Inverted climb (180-deg roll)
    heli.reset();
    heli.grounded = false;
    heli.y += 20;
    heli.q = Q.fromAxisAngle(1, 0, 0, Math.PI);
    heli.mastWorld = Q.rotateVec(heli.q, [0, 1, 0]);
    heli.upright = false;
    for (let i = 0; i < 120; i++) heli.step(dt, { ...NEUTRAL, col: -0.8 }, 0);
    const invertedVy = heli.vy;

    expect(uprightVy).toBeGreaterThan(4.0);
    expect(Math.abs(uprightVy - invertedVy)).toBeLessThan(0.01);
  });

  it('conditions sticks with exact odd symmetry around center', () => {
    const pos = conditionInputs({ col: 0.45, yaw: 0.6, pitch: -0.35, roll: 0.8 }, heli);
    const neg = conditionInputs({ col: -0.45, yaw: -0.6, pitch: 0.35, roll: -0.8 }, heli);
    expect(pos.col).toBeCloseTo(-neg.col, 8);
    expect(pos.yaw).toBeCloseTo(-neg.yaw, 8);
    expect(pos.pitch).toBeCloseTo(-neg.pitch, 8);
    expect(pos.roll).toBeCloseTo(-neg.roll, 8);
  });
});

describe('Pilot Stand Camera High-Altitude Stability', () => {
  it('keeps horizon completely level without pivoting during high-altitude autos out in front', () => {
    setTerrainRegion('gorge');
    setLaunchPad(15, -18, 2.55);
    const pilotCam = new PilotCamera();
    pilotCam.reset();
    const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.4, 14000);

    const dt = 1 / 60;
    let maxRollDeg = 0;
    let maxFrameJumpDeg = 0;
    const prevQuat = new THREE.Quaternion();

    // Climb to 90m high while 25m out in front (~74.5 deg elevation) and drift laterally
    for (let i = 0; i < 240; i++) {
      const tSec = i * dt;
      const heli = {
        x: pilotCam.pilotPos.x + 25 + Math.sin(tSec * 1.4) * 6,
        y: pilotCam.pilotPos.y + 90,
        z: pilotCam.pilotPos.z + Math.cos(tSec * 1.1) * 6
      };
      pilotCam.update(camera, heli, dt, 1.0);

      // Measure horizon roll relative to world up
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const rollDeg = Math.abs(Math.asin(Math.max(-1, Math.min(1, right.y)))) * (180 / Math.PI);
      maxRollDeg = Math.max(maxRollDeg, rollDeg);

      if (i > 0) {
        const jumpDeg = prevQuat.angleTo(camera.quaternion) * (180 / Math.PI);
        maxFrameJumpDeg = Math.max(maxFrameJumpDeg, jumpDeg);
      }
      prevQuat.copy(camera.quaternion);
    }

    expect(maxRollDeg).toBeLessThan(0.01);
    expect(maxFrameJumpDeg).toBeLessThan(1.5);
  });

  it('transits directly overhead across the 90-deg zenith smoothly without gimbal flip discontinuities', () => {
    setTerrainRegion('gorge');
    setLaunchPad(15, -18, 2.55);
    const pilotCam = new PilotCamera();
    pilotCam.reset();
    const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.4, 14000);

    const dt = 1 / 60;
    let maxFrameJumpDeg = 0;
    const prevQuat = new THREE.Quaternion();

    // Fly directly over the pilot stand from +16m to -16m at 90m altitude
    for (let i = 0; i <= 240; i++) {
      const frac = i / 240;
      const heli = {
        x: pilotCam.pilotPos.x + (16 - frac * 32),
        y: pilotCam.pilotPos.y + 90,
        z: pilotCam.pilotPos.z + 0.4
      };
      pilotCam.update(camera, heli, dt, 1.0);

      if (i > 0) {
        const jumpDeg = prevQuat.angleTo(camera.quaternion) * (180 / Math.PI);
        maxFrameJumpDeg = Math.max(maxFrameJumpDeg, jumpDeg);
      }
      prevQuat.copy(camera.quaternion);
    }

    expect(maxFrameJumpDeg).toBeLessThan(3.2);
  });
});
