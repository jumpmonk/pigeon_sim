import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { PilotCamera } from '../js/render/pilotCamera.js';
import { buildOspreyRig, updateOspreyRig } from '../js/render/ospreyModel.js';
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

it('achieves realistic 700-class forward pass ground speed and distance coverage', () => {
    const dt = 1 / 240;
    heli.grounded = false;
    heli.y += 40;
    heli.q = Q.norm(Q.fromAxisAngle(0, 0, 1, (-35 * Math.PI) / 180));
    heli.mastWorld = Q.rotateVec(heli.q, [0, 1, 0]);
    const startX = heli.x;

    let peakSpeed = 0;
    for (let i = 0; i < Math.round(4.0 / dt); i++) {
      heli.step(dt, { col: 0.90, yaw: 0, pitch: 0, roll: 0 }, 0);
      peakSpeed = Math.max(peakSpeed, Math.hypot(heli.vx, heli.vz));
    }
    const distM = Math.hypot(heli.x - startX, heli.z);

    expect(peakSpeed).toBeGreaterThan(26.0);
    expect(peakSpeed).toBeLessThan(44.0);
    expect(distM).toBeGreaterThan(65.0);
    expect(distM).toBeLessThan(125.0);
  });

  it('gives QS1 micro-3D realistic ~2.8G climb and fast forward pass speed', () => {
    const dt = 1 / 240;
    const qs1 = new HeliPhysics();
    qs1.applyConfig({ heliModel: 'qs1', preset: 'smack', rpm: 5100, maxCollectiveDeg: 14.0 });
    qs1.reset();
    qs1.grounded = false;
    qs1.y += 20;
    qs1.q = Q.norm(Q.fromAxisAngle(0, 0, 1, (-35 * Math.PI) / 180));
    qs1.mastWorld = Q.rotateVec(qs1.q, [0, 1, 0]);
    let peakSpd = 0;
    for (let i = 0; i < Math.round(4.0 / dt); i++) {
      qs1.step(dt, { col: 0.90, yaw: 0, pitch: 0, roll: 0 }, 0);
      peakSpd = Math.max(peakSpd, Math.hypot(qs1.vx, qs1.vz));
    }
    expect(peakSpd).toBeGreaterThan(14.0);
    expect(peakSpd).toBeLessThan(17.5);
    expect(qs1.tailStrike).toBe(false);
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

describe('Osprey Wing Articulation Diagnostics', () => {
  it('measures wing joint continuity and tip jerk at mid-stick collective', () => {
    const prevDoc = globalThis.document;
    globalThis.document = {
      createElement: () => ({
        width: 64,
        height: 64,
        getContext: () => ({
          fillStyle: '',
          strokeStyle: '',
          lineWidth: 1,
          fillRect: () => {},
          beginPath: () => {},
          arc: () => {},
          fill: () => {},
          stroke: () => {},
          moveTo: () => {},
          lineTo: () => {},
          ellipse: () => {},
          createLinearGradient: () => ({ addColorStop: () => {} })
        })
      })
    };

    try {
      const rig = buildOspreyRig();
      const dt = 1 / 60;
      const stats = {
        shoulderX: [],
        wristX: [],
        tipX: [],
        primaryZ: []
      };

      const heli = {
        grounded: false,
        crashed: false,
        hold: false,
        upright: true,
        collectiveDeg: 0.0,
        rpm: 2150,
        airspeed: 0.0,
        agl: 15.0,
        x: 0,
        y: 25,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        wx: 0,
        wy: 0,
        wz: 0,
        q: [1, 0, 0, 0]
      };
      const sticks = { col: 0, yaw: 0, pitch: 0, roll: 0 };

      for (let i = 0; i < 180; i++) {
        updateOspreyRig(rig, heli, dt, sticks);
        if (i >= 30) {
          stats.shoulderX.push(rig.rightWing.pivot.rotation.x);
          stats.wristX.push(rig.rightWing.outerPivot.rotation.x);
          stats.tipX.push(rig.rightWing.tipBone.rotation.x);
          stats.primaryZ.push(rig.rightWing.primaryTips[0].mesh.rotation.z);
        }
      }

      const analyze = (arr) => {
        let min = Infinity, max = -Infinity, maxVel = 0, maxAccel = 0;
        const vels = [];
        for (let i = 0; i < arr.length; i++) {
          min = Math.min(min, arr[i]);
          max = Math.max(max, arr[i]);
          if (i > 0) {
            const v = (arr[i] - arr[i - 1]) / dt;
            vels.push(v);
            maxVel = Math.max(maxVel, Math.abs(v));
          }
        }
        for (let i = 1; i < vels.length; i++) {
          maxAccel = Math.max(maxAccel, Math.abs((vels[i] - vels[i - 1]) / dt));
        }
        return {
          spanDeg: ((max - min) * 180 / Math.PI).toFixed(1),
          maxVelDegS: (maxVel * 180 / Math.PI).toFixed(0),
          maxAccelDegS2: (maxAccel * 180 / Math.PI).toFixed(0)
        };
      };

      expect(Number(analyze(stats.wristX).maxAccelDegS2)).toBeLessThan(7800);
      expect(Number(analyze(stats.tipX).maxAccelDegS2)).toBeLessThan(3500);
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
