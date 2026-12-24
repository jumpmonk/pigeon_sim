import { describe, it, expect, beforeEach } from 'vitest';
import { setTerrainRegion } from '../js/core/math.js';
import { setLaunchPad } from '../js/core/launchPad.js';
import { HeliPhysics } from '../js/physics/heliPhysics.js';
import { evaluateHoldSlot } from '../js/ui/holdCapture.js';
import { buildOwlRig } from '../js/render/owlModel.js';
import * as THREE from 'three';
import { updateOwlRig } from '../js/render/owlUpdate.js';

function mockDom() {
  const prevDoc = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      width: 64,
      height: 64,
      getContext: () => ({
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        shadowColor: '',
        shadowBlur: 0,
        save: () => {},
        restore: () => {},
        fillRect: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        bezierCurveTo: () => {},
        arc: () => {},
        closePath: () => {},
        fill: () => {},
        stroke: () => {},
        ellipse: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} })
      })
    })
  };
  return () => { globalThis.document = prevDoc; };
}

describe('Post-Reset Throttle Hold & Spool Readiness', () => {
  it('does not falsely match an uncaptured Fly switch position into Hold', () => {
    const cfg = {
      colAxis: 1, yawAxis: 0, pitchAxis: 3, rollAxis: 2,
      holdStates: Array.of(
        null,
        { pressed: Array.of(4), auxAxes: {} },
        { pressed: Array.of(5), auxAxes: {} }
      )
    };
    const padInFly = {
      connected: true,
      axes: Array.of(0, 0, 0, 0),
      buttons: Array.from({ length: 8 }, () => ({ pressed: false, value: 0 }))
    };
    expect(evaluateHoldSlot(padInFly, cfg)).toBe(-1);
  });

  it('starts ready for immediate takeoff after reset without requiring TH toggle', () => {
    globalThis.window = {};
    setTerrainRegion('chmc');
    setLaunchPad(0, 0, Math.PI);
    const heli = new HeliPhysics();
    heli.applyConfig({ heliModel: 'barn_owl', rpm: 2150, maxCollectiveDeg: 13.5 });
    heli.hold = true;
    heli.spoolRate = 0.58;
    heli.rpm = 0;

    heli.reset();
    expect(heli.hold).toBe(false);
    expect(heli.rpm).toBe(2150);
    expect(heli.spoolRate).toBeGreaterThanOrEqual(28.0);
  });
});

describe('Barn Owl 3-Stage Leg Joint Articulation', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = mockDom();
  });

  it('articulates hip, knee, and ankle joints distinctly across cruise, landing approach, and ground stance', () => {
    try {
      const rig = buildOwlRig();
      const joint = rig.legsGroup.userData.legJoints.at(0);
      expect(joint.hipPivot).toBeDefined();
      expect(joint.kneePivot).toBeDefined();
      expect(joint.anklePivot).toBeDefined();

      const cruiseHeli = {
        grounded: false, crashed: false, hold: false, upright: true,
        collectiveDeg: 4.0, rpm: 2150, airspeed: 14.0, agl: 18.0,
        x: 0, y: 30, z: 0, vx: 14, vy: 0, vz: 0, q: Array.of(1, 0, 0, 0)
      };
      for (let i = 0; i < 60; i++) updateOwlRig(rig, cruiseHeli, 1 / 60);
      const cruiseAngles = {
        hip: joint.hipPivot.rotation.z,
        knee: joint.kneePivot.rotation.z,
        ankle: joint.anklePivot.rotation.z
      };

      const approachHeli = {
        ...cruiseHeli, airspeed: 2.0, agl: 0.6, vx: 2.0, vy: -0.6
      };
      for (let i = 0; i < 60; i++) updateOwlRig(rig, approachHeli, 1 / 60);
      const approachAngles = {
        hip: joint.hipPivot.rotation.z,
        knee: joint.kneePivot.rotation.z,
        ankle: joint.anklePivot.rotation.z
      };

      const groundHeli = {
        ...cruiseHeli, grounded: true, airspeed: 0, agl: 0, vx: 0, vy: 0
      };
      for (let i = 0; i < 60; i++) updateOwlRig(rig, groundHeli, 1 / 60);
      const groundAngles = {
        hip: joint.hipPivot.rotation.z,
        knee: joint.kneePivot.rotation.z,
        ankle: joint.anklePivot.rotation.z
      };

      expect(Math.abs(cruiseAngles.hip - approachAngles.hip)).toBeGreaterThan(0.25);
      expect(Math.abs(cruiseAngles.knee - approachAngles.knee)).toBeGreaterThan(0.55);
      expect(Math.abs(approachAngles.knee - groundAngles.knee)).toBeGreaterThan(0.45);
      expect(Math.abs(approachAngles.ankle - groundAngles.ankle)).toBeGreaterThan(0.35);
    } finally {
      restoreDom();
    }
  });
});

describe('Barn Owl Inverted Gaze Tracking', () => {
  it('tracks pilot accurately when flying inverted without 180-deg roll gimbal lock', () => {
    const restore = mockDom();
    try {
      const rig = buildOwlRig();
      // Owl inverted (180-deg roll around X), 12m in front of pilot stand looking toward pilot
      const invQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
      const heli = {
        grounded: false, crashed: false, hold: false, upright: false,
        collectiveDeg: -4.0, rpm: 2150, airspeed: 6.0, agl: 12.0,
        x: 0, y: 24, z: 22, vx: 0, vy: 0, vz: 0,
        pilotPos: { x: 0, y: 14, z: 10 },
        q: Array.of(invQ.w, invQ.x, invQ.y, invQ.z)
      };
      for (let i = 0; i < 60; i++) updateOwlRig(rig, heli, 1 / 60);
      rig.group.position.set(heli.x, heli.y, heli.z);
      rig.group.quaternion.copy(invQ);
      rig.group.updateMatrixWorld(true);

      const headWorldPos = new THREE.Vector3();
      const headWorldQuat = new THREE.Quaternion();
      rig.headBone.getWorldPosition(headWorldPos);
      rig.headBone.getWorldQuaternion(headWorldQuat);

      const faceForward = new THREE.Vector3(1, 0, 0).applyQuaternion(headWorldQuat).normalize();
      const toPilot = new THREE.Vector3(0 - headWorldPos.x, 14 - headWorldPos.y, 10 - headWorldPos.z).normalize();
      expect(faceForward.dot(toPilot)).toBeGreaterThan(0.95);
    } finally {
      restore();
    }
  });
});
