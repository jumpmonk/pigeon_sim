import { getLaunchPadState } from './launchPad.js';
import { isSatelliteRegion, sampleSatelliteElevation } from '../render/satelliteTerrain.js';

export const Q = {
  id: () => Array.of(1, 0, 0, 0),
  mul: (a, b) => Array.of(
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]
  ),
  norm: (q) => {
    const m = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return Array.of(q[0] / m, q[1] / m, q[2] / m, q[3] / m);
  },
  fromAxisAngle: (ax, ay, az, rad) => {
    const h = rad * 0.5;
    const s = Math.sin(h);
    return Array.of(Math.cos(h), ax * s, ay * s, az * s);
  },
  rotateVec: (q, v) => {
    const w = q[0], x = q[1], y = q[2], z = q[3];
    const vx = v[0], vy = v[1], vz = v[2];
    const tx = 2 * (y * vz - z * vy);
    const ty = 2 * (z * vx - x * vz);
    const tz = 2 * (x * vy - y * vx);
    return Array.of(
      vx + w * tx + (y * tz - z * ty),
      vy + w * ty + (z * tx - x * tz),
      vz + w * tz + (x * ty - y * tx)
    );
  }
};

const VALID_REGIONS = new Set(['gorge', 'sahel', 'everest', 'mars_jezero', 'mariana_trench']);
let activeRegion = 'gorge';

const LEGACY_MAP = { gorge_sat: 'gorge', sahel_sat: 'sahel', everest_sat: 'everest', santacruz_sat: 'gorge', santacruz: 'gorge' };
export function setTerrainRegion(region) {
  const mapped = LEGACY_MAP[region] || region;
  activeRegion = VALID_REGIONS.has(mapped) ? mapped : 'gorge';
}

export function getTerrainRegion() {
  return activeRegion;
}

function rawRidgeHeight(x, z = 0) {
  if (isSatelliteRegion(activeRegion)) {
    const demH = sampleSatelliteElevation(activeRegion, x, z);
    if (demH !== null) return demH;
  }

  const k = x * 0.014;
  const zRoll = Math.sin(z * 0.035) * 1.1;
  if (activeRegion === 'mars_jezero') {
    const distFromCenter = Math.hypot(x - 140, z - 120);
    const craterRim = Math.exp(-Math.pow((distFromCenter - 160) / 45, 2)) * 22.0;
    const basinFloor = distFromCenter < 160 ? -12.0 * (1 - distFromCenter / 160) : 0;
    const regolith = Math.sin(k * 3.1 + z * 0.04) * 1.1;
    return Math.max(2.0, 14.0 + craterRim + basinFloor + regolith);
  }
  if (activeRegion === 'mariana_trench') {
    const abyssDrop = Math.tanh((x - 18) * 0.032) * 14.0;
    const basaltTerrace = Math.sin(k * 1.8) * 2.2 + Math.cos(z * 0.025) * 1.6;
    const hydrothermalRidge = Math.sin(k * 5.2 + z * 0.06) * 0.75;
    return Math.max(2.0, 18.0 - abyssDrop + basaltTerrace + hydrothermalRidge);
  }
  if (activeRegion === 'sahel') {
    const mesaWave = Math.sin(k * 0.68) + 0.35 * Math.sin(k * 1.36);
    const mesa = Math.tanh(mesaWave * 3.6) * 8.5 + 8.5;
    const talus = Math.sin(k * 2.5 + 0.4) * 1.4;
    return Math.max(4, 5.5 + mesa + talus + zRoll);
  }
  const riverCanyon = Math.sin(k * 0.7) * 8.0;
  const basaltBench = Math.tanh(Math.sin(k * 1.2) * 2.4) * 7.0;
  const microRidge = Math.sin(k * 4.2) * 0.85;
  return Math.max(3.5, 12.5 + riverCanyon + basaltBench + microRidge + zRoll);
}

export function terrainHeight(x, z = 0) {
  const raw = rawRidgeHeight(x, z);
  const pad = getLaunchPadState();
  const padDist = Math.hypot(x - pad.x, z - pad.z);
  if (padDist < 28) {
    const padBase = rawRidgeHeight(pad.x, pad.z);
    const blend = Math.max(0, Math.min(1, (padDist - 14) / 14));
    const smooth = blend * blend * (3 - 2 * blend);
    return padBase * (1 - smooth) + raw * smooth;
  }
  return raw;
}

export function terrainSlope(x, z = 0) {
  return (terrainHeight(x + 1, z) - terrainHeight(x - 1, z)) * 0.5;
}

export function terrainNormal(x, z = 0) {
  const dHx = (terrainHeight(x + 0.6, z) - terrainHeight(x - 0.6, z)) / 1.2;
  const dHz = (terrainHeight(x, z + 0.6) - terrainHeight(x, z - 0.6)) / 1.2;
  const len = Math.hypot(-dHx, 1, -dHz) || 1;
  return Array.of(-dHx / len, 1 / len, -dHz / len);
}

export function getWindShearFactor(aglMeters) {
  const h = Math.max(0.5, aglMeters);
  const shear = Math.pow(h / 25, 0.22);
  return Math.max(0.35, Math.min(1.32, shear));
}
