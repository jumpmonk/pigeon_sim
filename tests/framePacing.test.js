import { describe, it, expect } from 'vitest';
import { Q, setTerrainRegion } from '../js/core/math.js';
import { setLaunchPad } from '../js/core/launchPad.js';
import { HeliPhysics } from '../js/physics/heliPhysics.js';

function simulateDisplayLoop(frameDts, totalSec) {
  globalThis.window = {};
  setTerrainRegion('chmc');
  setLaunchPad(0, 0, Math.PI);

  const heli = new HeliPhysics();
  heli.applyConfig({ preset: 'smack', rpm: 2300, maxCollectiveDeg: 14.0 });
  heli.reset();
  heli.levelAttitude(0);
  heli.grounded = false;
  heli.y += 30;
  heli.vx = 24.0;

  const FIXED_DT = 1 / 240;
  let accumulator = 0;
  let clockTime = 0;
  let frameIdx = 0;
  const prevState = { x: heli.x, y: heli.y, z: heli.z, q: Array.of(heli.q[0], heli.q[1], heli.q[2], heli.q[3]) };

  let prevRenderX = heli.x;
  let renderX = heli.x;
  let renderY = heli.y;
  const renderStepSpeeds = [];

  while (clockTime + 1e-6 < totalSec) {
    const rawDt = frameDts[frameIdx % frameDts.length];
    frameIdx++;
    const stepClock = Math.min(rawDt, totalSec - clockTime);
    const frameDt = Math.min(0.05, Math.max(0, stepClock));
    accumulator = Math.min(FIXED_DT * 12, accumulator + frameDt);
    clockTime += frameDt;

    while (accumulator >= FIXED_DT) {
      prevState.x = heli.x;
      prevState.y = heli.y;
      prevState.z = heli.z;
      prevState.q = Array.of(heli.q[0], heli.q[1], heli.q[2], heli.q[3]);
      heli.step(FIXED_DT, { col: 0.25, yaw: 0, pitch: 0, roll: 0 }, 0);
      accumulator -= FIXED_DT;
    }

    const alpha = Math.max(0, Math.min(1, accumulator / FIXED_DT));
    renderX = prevState.x + (heli.x - prevState.x) * alpha;
    renderY = prevState.y + (heli.y - prevState.y) * alpha;
    const pQ = prevState.q;
    const dotQ = pQ[0] * heli.q[0] + pQ[1] * heli.q[1] + pQ[2] * heli.q[2] + pQ[3] * heli.q[3];
    const sSign = dotQ < 0 ? -1 : 1;
    const renderQ = Q.norm(Array.of(
      pQ[0] + (heli.q[0] * sSign - pQ[0]) * alpha,
      pQ[1] + (heli.q[1] * sSign - pQ[1]) * alpha,
      pQ[2] + (heli.q[2] * sSign - pQ[2]) * alpha,
      pQ[3] + (heli.q[3] * sSign - pQ[3]) * alpha
    ));

    if (frameIdx > 3 && stepClock >= rawDt * 0.99) {
      renderStepSpeeds.push((renderX - prevRenderX) / frameDt);
    }
    prevRenderX = renderX;
    expect(Math.hypot(...renderQ)).toBeCloseTo(1.0, 6);
  }

  return { renderX, renderY, renderStepSpeeds };
}

describe('Accumulator & Refresh-Rate Interpolation Invariance', () => {
  it('produces smooth, judder-free apparent velocity under jittery 120 Hz ProMotion frame times', () => {
    const jitter120Hz = Array.of(0.0038, 0.0086, 0.0082, 0.0124, 0.0080, 0.0087);
    const { renderStepSpeeds } = simulateDisplayLoop(jitter120Hz, 0.5);

    const minV = Math.min(...renderStepSpeeds);
    const maxV = Math.max(...renderStepSpeeds);
    expect(maxV / Math.max(1, minV)).toBeLessThan(1.65);
  });

  it('converges to identical rendered pose across 60 Hz, 90 Hz VR, and 120 Hz displays', () => {
    const res30 = simulateDisplayLoop(Array.of(1 / 30), 1.0);
    const res60 = simulateDisplayLoop(Array.of(1 / 60), 1.0);
    const res90 = simulateDisplayLoop(Array.of(1 / 90), 1.0);
    const res120 = simulateDisplayLoop(Array.of(1 / 120), 1.0);

    expect(Math.abs(res30.renderX - res120.renderX)).toBeLessThan(0.02);
    expect(Math.abs(res60.renderX - res120.renderX)).toBeLessThan(0.01);
    expect(Math.abs(res90.renderX - res120.renderX)).toBeLessThan(0.01);
    expect(Math.abs(res60.renderY - res120.renderY)).toBeLessThan(0.005);
  });
});
