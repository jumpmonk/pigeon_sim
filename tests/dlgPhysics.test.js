globalThis.window = globalThis;
import { describe, it, expect, beforeEach } from 'vitest';
import { HeliPhysics } from '../js/physics/heliPhysics.js';
import { resetDlgLaunch } from '../js/physics/dlgAero.js';
import { setTerrainRegion } from '../js/core/math.js';

function createDlgSim() {
  setTerrainRegion('gorge');
  const h = new HeliPhysics();
  h.heliModel = 'dlg_15m';
  h.reset();
  return h;
}

describe('DLG 1.5M F3K Flight Regimes & Aerodynamics', () => {
  let dlg;

  beforeEach(() => {
    dlg = createDlgSim();
  });

  it('1. Grounded & stationary yaw lockout: zero yaw pirouettes at 0 mph', () => {
    expect(dlg.grounded).toBe(true);
    const qStart = [...dlg.q];
    for (let i = 0; i < 60; i++) {
      dlg.step(1 / 60, { col: 0, roll: 0, pitch: 0, yaw: 1.0 }, 0);
    }
    expect(Math.abs(dlg.wy)).toBeLessThan(1e-4);
    expect(Math.abs(dlg.q[1] - qStart[1])).toBeLessThan(1e-3);
  });

  it('2. Discus launch zoom: climbs cleanly to ~75m apex and levels off into glide', () => {
    resetDlgLaunch(dlg);
    let maxAgl = 0;
    for (let i = 0; i < 360; i++) {
      dlg.step(1 / 60, { col: 0, roll: 0, pitch: 0, yaw: 0 }, 0);
      if (dlg.agl > maxAgl) maxAgl = dlg.agl;
    }
    expect(maxAgl).toBeGreaterThan(60);
    expect(maxAgl).toBeLessThan(95);
    expect(dlg.upright).toBe(true);
    expect(dlg.dlgFwdAirspeed).toBeGreaterThan(7.5);
  });

  it('3. Fast forward penetration (-camber / full-up stick) vs slow forward searching (neutral camber)', () => {
    // Fast penetration trim (stick pushed forward -> negative camber reflex)
    resetDlgLaunch(dlg);
    for (let i = 0; i < 240; i++) dlg.step(1 / 60, { col: 0, roll: 0, pitch: 0, yaw: 0 }, 0);
    for (let i = 0; i < 180; i++) dlg.step(1 / 60, { col: 0.85, roll: 0, pitch: 0.14, yaw: 0 }, 0);
    const fastSpeed = dlg.dlgFwdAirspeed;

    // Slow searching trim (stick slightly back -> mild positive camber)
    const slowDlg = createDlgSim();
    resetDlgLaunch(slowDlg);
    for (let i = 0; i < 240; i++) slowDlg.step(1 / 60, { col: 0, roll: 0, pitch: 0, yaw: 0 }, 0);
    for (let i = 0; i < 180; i++) slowDlg.step(1 / 60, { col: -0.30, roll: 0, pitch: 0.0, yaw: 0 }, 0);
    const slowSpeed = slowDlg.dlgFwdAirspeed;

    expect(fastSpeed).toBeGreaterThan(slowSpeed + 2.0);
    expect(slowSpeed).toBeGreaterThan(7.2);
  });

  it('4. Slower thermaling: mild positive camber improves climb inside active thermal', () => {
    // Place two gliders inside the center of a thermal at 120m AGL
    const cleanDlg = createDlgSim();
    const camberDlg = createDlgSim();
    for (const g of [cleanDlg, camberDlg]) {
      resetDlgLaunch(g);
      for (let i = 0; i < 210; i++) g.step(1 / 60, { col: 0, roll: 0, pitch: 0, yaw: 0 }, 0);
      g.x = 70;
      g.z = -45;
      g.y = 120;
      g.vx = 9.5;
      g.vy = 0;
      g.vz = 0;
      g.q = Array.of(1, 0, 0, 0);
      g.mastWorld = Array.of(0, 1, 0);
    }

    for (let i = 0; i < 180; i++) {
      cleanDlg.step(1 / 60, { col: 0.0, roll: 0, pitch: 0.0, yaw: 0 }, 0);
      camberDlg.step(1 / 60, { col: -0.45, roll: 0, pitch: 0.0, yaw: 0 }, 0);
    }
    expect(camberDlg.y).toBeGreaterThan(cleanDlg.y + 0.35);
  });

  it('5. Heavy flaperon deployment slows the glider significantly', () => {
    resetDlgLaunch(dlg);
    for (let i = 0; i < 240; i++) dlg.step(1 / 60, { col: 0, roll: 0, pitch: 0, yaw: 0 }, 0);
    const preBrakeSpeed = dlg.dlgFwdAirspeed;

    // Pull full down throttle stick (heavy flaperon camber brake)
    for (let i = 0; i < 150; i++) {
      dlg.step(1 / 60, { col: -1.0, roll: 0, pitch: 0, yaw: 0 }, 0);
    }
    expect(dlg.dlgFwdAirspeed).toBeLessThan(preBrakeSpeed - 2.2);
    expect(dlg.upright).toBe(true);
  });

  it('6. Stall dynamics: stalls above ~16-17 mph under full back elevator, drops nose cleanly without flipping over', () => {
    resetDlgLaunch(dlg);
    for (let i = 0; i < 240; i++) dlg.step(1 / 60, { col: 0, roll: 0, pitch: 0, yaw: 0 }, 0);

    let peakedStall = false;
    let invertedCount = 0;
    for (let i = 0; i < 240; i++) {
      dlg.step(1 / 60, { col: 0, roll: 0, pitch: -0.62, yaw: 0 }, 0);
      if ((dlg.dlgStall || 0) > 0.35) peakedStall = true;
      if (!dlg.upright) invertedCount++;
    }
    expect(peakedStall).toBe(true);
    // Must not flip upside down during a stall break
    expect(invertedCount).toBe(0);
    expect(dlg.dlgFwdAirspeed).toBeGreaterThan(5.0);
    expect(dlg.dlgFwdAirspeed).toBeLessThan(28.0);
  });

  it("7. Full back elevator + full flaperons pitches nose UP cleanly before stalling at slow speed", () => {
    resetDlgLaunch(dlg);
    for (let i = 0; i < 240; i++) dlg.step(1 / 60, { col: 0, roll: 0, pitch: 0, yaw: 0 }, 0);
    // First 0.35s of pulling back elevator with full flaperons must pitch nose UP (positive wz), never forward
    let maxPitchUpRate = -99;
    let maxStall = 0;
    for (let i = 0; i < 180; i++) {
      dlg.step(1 / 60, { col: -1.0, roll: 0, pitch: -1.0, yaw: 0 }, 0);
      if (i < 25 && dlg.wz > maxPitchUpRate) maxPitchUpRate = dlg.wz;
      if ((dlg.dlgStall || 0) > maxStall) maxStall = dlg.dlgStall;
    }
    expect(maxPitchUpRate).toBeGreaterThan(0.8);
    expect(maxStall).toBeGreaterThan(0.35);
    expect(dlg.upright).toBe(true);
  });
  it("8. DLG 1.0M zooms to ~55m and DLG 2.5M hi-start climbs to ~110m", () => {
    const dlg1m = createDlgSim();
    dlg1m.heliModel = "dlg_10m";
    resetDlgLaunch(dlg1m);
    let max1m = 0;
    for (let i = 0; i < 360; i++) {
      dlg1m.step(1 / 60, { col: 0, roll: 0, pitch: 0, yaw: 0 }, 0);
      if (dlg1m.agl > max1m) max1m = dlg1m.agl;
    }
    expect(max1m).toBeGreaterThan(45);
    expect(max1m).toBeLessThan(65);
    expect(dlg1m.upright).toBe(true);

    const dlg25m = createDlgSim();
    dlg25m.heliModel = "dlg_15m_pink";
    resetDlgLaunch(dlg25m);
    let max25m = 0;
    for (let i = 0; i < 420; i++) {
      dlg25m.step(1 / 60, { col: 0, roll: 0, pitch: 0, yaw: 0 }, 0);
      if (dlg25m.agl > max25m) max25m = dlg25m.agl;
    }
    expect(max25m).toBeGreaterThan(95);
    expect(max25m).toBeLessThan(125);
    expect(dlg25m.upright).toBe(true);
  });
});
