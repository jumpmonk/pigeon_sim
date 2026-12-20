import { terrainHeight } from '../core/math.js';

// Sprawling dark-green blackberry brambles nested in the golden-tan grass (strongest on the left/west side per field photos)
export const CHMC_BLACKBERRY_BUSHES = [
  { x: -64, z: -72, rx: 9.5, rz: 6.8, h: 3.1 },
  { x: -42, z: -76, rx: 8.8, rz: 6.4, h: 2.9 },
  { x: -18, z: -80, rx: 7.4, rz: 5.6, h: 2.7 },
  { x:  36, z: -84, rx: 7.8, rz: 5.8, h: 2.8 }
];

export function checkChmcBlackberryCollision(heli) {
  if (heli.region !== 'chmc' || heli.crashed) return false;
  for (let i = 0; i < CHMC_BLACKBERRY_BUSHES.length; i++) {
    const b = CHMC_BLACKBERRY_BUSHES[i];
    const dx = heli.x - b.x;
    const dz = heli.z - b.z;
    const nx = dx / (b.rx + 0.72);
    const nz = dz / (b.rz + 0.72);
    const horizNormSq = nx * nx + nz * nz;
    if (horizNormSq >= 1.0) continue;

    const baseY = terrainHeight(b.x, b.z);
    const domeTop = baseY + (b.h + 0.35) * Math.sqrt(Math.max(0, 1.0 - horizNormSq * 0.72));
    if (heli.y >= baseY - 0.2 && heli.y <= domeTop) {
      heli.crashed = true;
      heli.payloadMass = 0;
      heli.rpm = 0;
      heli.vx = 0;
      heli.vy = 0;
      heli.vz = 0;
      return true;
    }
  }
  return false;
}
