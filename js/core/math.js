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

const VALID_REGIONS = new Set(['gorge', 'chmc', 'monument_valley', 'sahel', 'everest', 'mars_jezero', 'mariana_trench', 'photo_360', 'photo_autumn_field', 'photo_ingwe_beach', 'photo_alps_field']);
let activeRegion = 'gorge';
let photoFieldRadiusM = 180;
export function setPhotoFieldRadius(r) { photoFieldRadiusM = Math.max(80, Math.min(500, Number(r) || 180)); }

const LEGACY_MAP = { gorge_sat: 'gorge', sahel_sat: 'sahel', everest_sat: 'everest', santacruz_sat: 'gorge', santacruz: 'gorge' };
export function setTerrainRegion(region) {
  const mapped = LEGACY_MAP[region] || region;
  activeRegion = VALID_REGIONS.has(mapped) ? mapped : 'gorge';
}

export function getTerrainRegion() {
  return activeRegion;
}

const MARS_CRATERS = [
  { x: 140,  z: 120,  r: 170, depth: 15.0, rim: 9.5 },
  { x: -135, z: 95,   r: 82,  depth: 8.5,  rim: 4.8 },
  { x: 195,  z: -140, r: 95,  depth: 9.0,  rim: 5.2 },
  { x: -195, z: -165, r: 68,  depth: 7.0,  rim: 4.0 },
  { x: 48,   z: -85,  r: 36,  depth: 4.2,  rim: 2.4 },
  { x: -55,  z: 185,  r: 44,  depth: 4.8,  rim: 2.6 }
];

function marsHeight(x, z) {
  let h = 14.0;
  for (let i = 0; i < MARS_CRATERS.length; i++) {
    const c = MARS_CRATERS[i];
    const d = Math.hypot(x - c.x, z - c.z) / c.r;
    if (d < 1.55) {
      const bowl = d < 1.0 ? -c.depth * (1 - d * d) : 0;
      const rim = Math.exp(-Math.pow((d - 1.0) / 0.16, 2)) * c.rim;
      h += bowl + rim;
    }
  }
  // Terraced Jezero river-delta escarpments & wind-carved yardang ridges
  const deltaStep = Math.tanh(Math.sin(x * 0.011 + Math.cos(z * 0.009) * 1.4) * 2.6) * 4.2;
  const yardangs = Math.sin(x * 0.032 + z * 0.018) * 1.6 + Math.cos(x * 0.065 - z * 0.048) * 0.75;
  return Math.max(2.0, h + deltaStep + yardangs);
}

function rawRidgeHeight(x, z = 0) {
  if (activeRegion === 'mars_jezero') {
    const demH = isSatelliteRegion(activeRegion) ? sampleSatelliteElevation(activeRegion, x, z) : null;
    const base = marsHeight(x, z);
    return demH !== null ? base + (demH - 14.0) * 0.45 : base;
  }

  if (isSatelliteRegion(activeRegion)) {
    const demH = sampleSatelliteElevation(activeRegion, x, z);
    if (demH !== null) return demH;
  }

  const k = x * 0.014;
  const zRoll = Math.sin(z * 0.035) * 1.1;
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
  if (activeRegion === 'photo_360' || activeRegion === 'photo_autumn_field' || activeRegion === 'photo_ingwe_beach' || activeRegion === 'photo_alps_field') {
    const d = Math.hypot(x, z);
    return d <= photoFieldRadiusM ? 0 : Math.min(11.0, (d - photoFieldRadiusM) * 0.065);
  }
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

let activeWindFromDeg = 90; // Default: wind FROM East (90 deg) blowing toward West (-X)
export function setWindDirectionDeg(deg) {
  const n = Number(deg);
  activeWindFromDeg = Number.isFinite(n) ? ((n % 360) + 360) % 360 : 90;
}
export function getWindDirectionDeg() {
  return activeWindFromDeg;
}
export function getWindVectorXZ(speedMs) {
  // Meteorological wind direction is where wind blows FROM (0 deg = North/-Z, 90 deg = East/+X)
  const rad = (activeWindFromDeg * Math.PI) / 180;
  return {
    vx: -Math.sin(rad) * speedMs,
    vz: Math.cos(rad) * speedMs
  };
}
