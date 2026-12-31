import { describe, it, expect, beforeEach } from 'vitest';
import { Q, setTerrainRegion, terrainHeight } from '../js/core/math.js';
import { setLaunchPad } from '../js/core/launchPad.js';
import { HeliPhysics } from '../js/physics/heliPhysics.js';
import { getActiveThermals, setThermalLighting } from '../js/physics/thermals.js';

describe('Bird & Hawk Thermal Soaring (Gorge & Monument Valley)', () => {
  beforeEach(() => {
    globalThis.window = {};
    setTerrainRegion('monument_valley');
    setLaunchPad(-120, 140, 2.35);
    setThermalLighting('day');
  });

  it('rises in a strong thermal core both with and without Throttle Hold, even at 0 mph wind', () => {
    const dt = 1 / 240;
    const thermals = getActiveThermals(-120, 140);
    const core = thermals.sort((a, b) => b.strength - a.strength)[0];
    expect(core).toBeDefined();

    // 1. Bird in Throttle Hold inside strong thermal core at 0 mph wind -> climbs upward
    const birdHold = new HeliPhysics();
    birdHold.applyConfig({ heliModel: 'osprey', preset: 'smack', rpm: 2150 });
    birdHold.reset();
    birdHold.grounded = false;
    birdHold.hold = true;
    birdHold.x = core.x;
    birdHold.z = core.z;
    birdHold.y = terrainHeight(core.x, core.z) + 45;
    birdHold.vx = 8.0;

    for (let i = 0; i < 240 * 3; i++) {
      birdHold.step(dt, { col: 0, yaw: 0, pitch: 0, roll: 0 }, 0);
    }
    expect(birdHold.vy).toBeGreaterThan(1.4);
    expect(birdHold.vy).toBeLessThan(4.4);

    // 2. Bird NOT in Throttle Hold (neutral sticks) inside same thermal core -> still gains positive thermal lift
    const birdFree = new HeliPhysics();
    birdFree.applyConfig({ heliModel: 'harpy', preset: 'smack', rpm: 2150 });
    birdFree.reset();
    birdFree.grounded = false;
    birdFree.hold = false;
    birdFree.x = core.x;
    birdFree.z = core.z;
    birdFree.y = terrainHeight(core.x, core.z) + 45;
    birdFree.vx = 8.0;

    for (let i = 0; i < 240 * 3; i++) {
      birdFree.step(dt, { col: 0, yaw: 0, pitch: 0, roll: 0 }, 0);
    }
    expect(birdFree.vy).toBeGreaterThan(0.4);
  });

  it('varies lift by thermal strength and tops out naturally near the thermal ceiling', () => {
    const dt = 1 / 240;
    const thermals = getActiveThermals(-120, 140);
    const core = thermals.sort((a, b) => b.strength - a.strength)[0];

    // High near top of thermal boundary layer (~460m AGL) -> climb rate tops out & levels off
    const highBird = new HeliPhysics();
    highBird.applyConfig({ heliModel: 'osprey', preset: 'smack', rpm: 2150 });
    highBird.reset();
    highBird.grounded = false;
    highBird.hold = true;
    highBird.x = core.x;
    highBird.z = core.z;
    highBird.y = terrainHeight(core.x, core.z) + 465;
    highBird.vx = 8.0;

    for (let i = 0; i < 240 * 2; i++) {
      highBird.step(dt, { col: 0, yaw: 0, pitch: 0, roll: 0 }, 0);
    }
    expect(highBird.vy).toBeLessThan(0.6);

    // 35-deg banked circling in an outer thermal ring (radius * 0.65) still climbs smoothly
    const bankedBird = new HeliPhysics();
    bankedBird.applyConfig({ heliModel: "osprey", preset: "smack", rpm: 2150 });
    bankedBird.reset();
    bankedBird.grounded = false;
    bankedBird.hold = true;
    bankedBird.x = core.x + core.radius * 0.65;
    bankedBird.z = core.z;
    bankedBird.y = terrainHeight(bankedBird.x, bankedBird.z) + 55;
    bankedBird.vx = 8.5;
    bankedBird.q = Q.norm(Q.fromAxisAngle(1, 0, 0, (35 * Math.PI) / 180));
    bankedBird.mastWorld = Q.rotateVec(bankedBird.q, [0, 1, 0]);
    for (let i = 0; i < 240 * 2; i++) bankedBird.step(dt, { col: 0, yaw: 0, pitch: 0, roll: 0 }, 0);
    expect(bankedBird.vy).toBeGreaterThan(0.5);

    // Still-air raptor glide sink rate matches real 14:1-16:1 L/D (-0.45 to -0.90 m/s)
    const stillBird = new HeliPhysics();
    stillBird.applyConfig({ heliModel: "osprey", preset: "smack", rpm: 2150 });
    stillBird.reset();
    stillBird.grounded = false;
    stillBird.hold = true;
    stillBird.x = core.x + 400;
    stillBird.z = core.z + 400;
    stillBird.y = terrainHeight(stillBird.x, stillBird.z) + 60;
    stillBird.vx = 9.8;
    for (let i = 0; i < 240 * 3; i++) stillBird.step(dt, { col: 0, yaw: 0, pitch: 0, roll: 0 }, 0);
    expect(stillBird.vy).toBeGreaterThan(-0.90);
    expect(stillBird.vy).toBeLessThan(-0.40);

    // Helicopter in calm 0 mph wind inside thermal core is completely unaffected
    const heli = new HeliPhysics();
    heli.applyConfig({ heliModel: 'pro700', preset: 'smack', rpm: 2300 });
    heli.reset();
    heli.grounded = false;
    heli.x = core.x;
    heli.z = core.z;
    heli.y = terrainHeight(core.x, core.z) + 45;
    heli.step(dt, { col: 0, yaw: 0, pitch: 0, roll: 0 }, 0);
    expect(heli.vy).toBeLessThan(0);
  });
});
