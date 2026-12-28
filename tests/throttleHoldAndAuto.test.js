import { describe, it, expect, beforeEach } from 'vitest';
import { setTerrainRegion } from '../js/core/math.js';
import { setLaunchPad } from '../js/core/launchPad.js';
import { HeliPhysics } from '../js/physics/heliPhysics.js';
import { Mode2Input } from '../js/input/mode2Input.js';

function makePad(buttonsPressed = [], axes = Array.of(0, 0, 0, 0, 0, 0)) {
  return {
    id: 'ELRS BLE Joystick',
    connected: true,
    axes,
    buttons: Array.from({ length: 12 }, (_, i) => ({
      pressed: buttonsPressed.includes(i),
      value: buttonsPressed.includes(i) ? 1 : 0
    }))
  };
}

describe('Throttle Hold Switch Latching (USB & ELRS Bluetooth)', () => {
  let holdLog;
  let cfg;

  beforeEach(() => {
    holdLog = [];
    cfg = {
      heliModel: 'pro700_nitro',
      colAxis: 1, yawAxis: 0, pitchAxis: 3, rollAxis: 2,
      colMin: -1, colMax: 1, yawPeak: 1, pitchPeak: 1, rollPeak: 1,
      deadzone: 0.04,
      holdStates: [
        { pressed: [], auxAxes: { 4: -1.0, 5: 0.0 } },
        { pressed: Array.of(4), auxAxes: { 4: 0.0, 5: 0.0 } },
        { pressed: Array.of(5), auxAxes: { 4: 1.0, 5: 0.0 } }
      ],
      bankStates: [null, null, null],
      opt1States: [null, null]
    };
    globalThis.window = { addEventListener: () => {} };
  });

  it('Gate 1: never drops Hold during break-before-make BLE switch transitions between Auto and Off', () => {
    let activePad = makePad(Array.of(4), Array.of(0, 0, 0, 0, 0.0, 0.0));
    Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [activePad] }, configurable: true });

    const input = new Mode2Input(cfg, {
      onTxStatus: () => {},
      onSetHold: (v, b) => holdLog.push({ v, b }),
      onSetBank: () => {},
      onToggleHold: () => {},
      onReset: () => {},
      onToggleAudio: () => {},
      onToggleDrawer: () => {}
    });

    input.poll(1 / 60);
    expect(holdLog.at(-1)).toEqual({ v: true, b: true });

    // Simulate 2 BLE frames where B4 has released before B5 arrives (transient neutral)
    activePad = makePad([], Array.of(0, 0, 0, 0, 0.15, 0.0));
    input.poll(1 / 60);
    input.poll(1 / 60);

    // Must still be holding true (no false drop to Fly!)
    expect(holdLog.some((e) => e.v === false)).toBe(false);

    // Now B5 (Motor Off) arrives
    activePad = makePad(Array.of(5), Array.of(0, 0, 0, 0, 1.0, 0.0));
    input.poll(1 / 60);
    expect(holdLog.at(-1)).toEqual({ v: true, b: false });
  });

  it('Gate 2: ignores unmapped auxiliary slider drift (auxAxis 5) while in Throttle Hold', () => {
    let activePad = makePad(Array.of(4), Array.of(0, 0, 0, 0, 0.0, 0.0));
    Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [activePad] }, configurable: true });

    const input = new Mode2Input(cfg, {
      onTxStatus: () => {},
      onSetHold: (v, b) => holdLog.push({ v, b }),
      onSetBank: () => {},
      onToggleHold: () => {},
      onReset: () => {},
      onToggleAudio: () => {},
      onToggleDrawer: () => {}
    });

    input.poll(1 / 60);
    expect(holdLog.at(-1)?.v).toBe(true);

    // Unmapped pot/slider on axis 5 drifts by +0.65
    activePad = makePad(Array.of(4), Array.of(0, 0, 0, 0, 0.0, 0.65));
    input.poll(1 / 60);
    expect(holdLog.some((e) => e.v === false)).toBe(false);
  });
});

describe('Autorotation Headspeed Bleed & Low-Altitude Buoyancy Gates', () => {
  beforeEach(() => {
    globalThis.window = {};
    setTerrainRegion('chmc');
    setLaunchPad(0, 0, Math.PI);
  });

  it('Gate 4 & 5: bleeds headspeed at >= 75 RPM/s in flat hover Hold and >= 280 RPM/s under +10 deg load', () => {
    const dt = 1 / 240;
    const hFlat = new HeliPhysics();
    hFlat.applyConfig({ heliModel: 'pro700', rpm: 2150, maxCollectiveDeg: 14.0 });
    hFlat.reset();
    hFlat.grounded = false;
    hFlat.y += 60;
    hFlat.hold = true;

    for (let i = 0; i < 240 * 3; i++) hFlat.step(dt, { col: 0, yaw: 0, pitch: 0, roll: 0 }, 0);
    const flatBleedPerSec = (2150 - hFlat.rpm) / 3.0;
    expect(flatBleedPerSec).toBeGreaterThanOrEqual(75);

    const hLoad = new HeliPhysics();
    hLoad.applyConfig({ heliModel: 'pro700', rpm: 2150, maxCollectiveDeg: 14.0 });
    hLoad.reset();
    hLoad.grounded = false;
    hLoad.y += 60;
    hLoad.hold = true;

    for (let i = 0; i < 240; i++) hLoad.step(dt, { col: 10 / 14, yaw: 0, pitch: 0, roll: 0 }, 0);
    const loadBleedPerSec = 2150 - hLoad.rpm;
    expect(loadBleedPerSec).toBeGreaterThanOrEqual(280);
  });

  it('Gate 6: does not buoy/float at low altitude (AGL < 3m) with flat 0-deg collective in Hold', () => {
    const dt = 1 / 240;
    const h = new HeliPhysics();
    h.applyConfig({ heliModel: 'pro700', rpm: 1850, maxCollectiveDeg: 14.0 });
    h.reset();
    h.grounded = false;
    h.y += 2.6;
    h.vy = -4.5;
    h.vx = 6.0;
    h.hold = true;

    for (let i = 0; i < 120; i++) h.step(dt, { col: 0, yaw: 0, pitch: 0, roll: 0 }, 0);
    expect(h.vy).toBeLessThan(-2.0);
  });
});
