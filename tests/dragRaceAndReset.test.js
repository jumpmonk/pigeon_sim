import { describe, it, expect, beforeEach } from 'vitest';
import { setTerrainRegion } from '../js/core/math.js';
import { setLaunchPad } from '../js/core/launchPad.js';
import { HeliPhysics } from '../js/physics/heliPhysics.js';
import { evaluateHoldSlot } from '../js/ui/holdCapture.js';

describe('Drag-Race Takeoff & Post-Reset TH Readiness', () => {
  let heli;

  beforeEach(() => {
    globalThis.window = {};
    setTerrainRegion('chmc');
    setLaunchPad(0, 0, Math.PI);
    heli = new HeliPhysics();
    heli.applyConfig({ preset: 'smack', rpm: 2300, maxCollectiveDeg: 14.0 });
    heli.reset();
  });

  it('lifts off cleanly and accelerates forward when collective and forward cyclic are applied simultaneously on the ground', () => {
    const dt = 1 / 240;
    expect(heli.grounded).toBe(true);

    // Hold full collective + full forward cyclic simultaneously for 0.6s from standstill
    for (let i = 0; i < Math.round(0.6 / dt); i++) {
      const elapsed = i * dt;
      heli.step(dt, { col: 1.0, yaw: 0, pitch: elapsed < 0.15 ? 0.75 : 0, roll: 0 }, 0);
    }

    const speedHoriz = Math.hypot(heli.vx, heli.vz);
    expect(heli.grounded).toBe(false);
    expect(heli.agl).toBeGreaterThan(0.35);
    expect(speedHoriz).toBeGreaterThan(2.5);
  });

  it('does not falsely engage Throttle Hold when Fly slot (0) is uncaptured', () => {
    const cfg = {
      colAxis: 1, yawAxis: 0, pitchAxis: 3, rollAxis: 2,
      holdStates: Array.of(
        null,
        { pressed: Array.of(4), auxAxes: {} },
        { pressed: Array.of(5), auxAxes: {} }
      )
    };
    const padAtRest = {
      connected: true,
      axes: Array.of(0, 0, 0, 0),
      buttons: Array.from({ length: 8 }, () => ({ pressed: false, value: 0 }))
    };
    expect(evaluateHoldSlot(padAtRest, cfg)).toBe(-1);
  });
});
