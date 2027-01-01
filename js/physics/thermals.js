import { getTerrainRegion, terrainHeight, terrainNormal } from '../core/math.js';

const THERMAL_SEEDS = [
  { baseX: -75,  baseZ: 95,   radius: 76, baseStrength: 10.2, cyclePeriod: 68, phase0: 0.4 },
  { baseX: 85,   baseZ: -30,  radius: 84, baseStrength: 11.4, cyclePeriod: 80, phase0: 1.9 },
  { baseX: -210, baseZ: -105, radius: 78, baseStrength: 9.8,  cyclePeriod: 60, phase0: 3.1 },
  { baseX: 220,  baseZ: 145,  radius: 82, baseStrength: 10.8, cyclePeriod: 74, phase0: 4.5 },
  { baseX: 10,   baseZ: -195, radius: 74, baseStrength: 9.6,  cyclePeriod: 64, phase0: 5.2 },
  { baseX: -275, baseZ: 205,  radius: 88, baseStrength: 11.2, cyclePeriod: 86, phase0: 2.4 },
  { baseX: 295,  baseZ: -215, radius: 78, baseStrength: 10.0, cyclePeriod: 70, phase0: 0.9 },
  { baseX: -30,  baseZ: 270,  radius: 75, baseStrength: 9.8,  cyclePeriod: 66, phase0: 3.8 }
];

const BIOME_THERMAL_FACTOR = {
  monument_valley: 1.15,
  gorge: 0.95
};

const DLG_THERMAL_SEEDS = [
  { baseX: -55,  baseZ: 65,   radius: 46, maxAgl: 210, baseStrength: 3.4, cyclePeriod: 64, phase0: 0.3 },
  { baseX: 70,   baseZ: -45,  radius: 68, maxAgl: 310, baseStrength: 4.2, cyclePeriod: 78, phase0: 1.4 },
  { baseX: -145, baseZ: -95,  radius: 88, maxAgl: 380, baseStrength: 4.6, cyclePeriod: 86, phase0: 2.5 },
  { baseX: 165,  baseZ: 120,  radius: 52, maxAgl: 240, baseStrength: 3.8, cyclePeriod: 60, phase0: 3.6 },
  { baseX: 15,   baseZ: -175, radius: 98, maxAgl: 420, baseStrength: 4.8, cyclePeriod: 92, phase0: 4.1 },
  { baseX: -220, baseZ: 165,  radius: 42, maxAgl: 185, baseStrength: 3.2, cyclePeriod: 56, phase0: 5.0 },
  { baseX: 245,  baseZ: -195, radius: 76, maxAgl: 340, baseStrength: 4.4, cyclePeriod: 74, phase0: 0.9 },
  { baseX: -35,  baseZ: 235,  radius: 62, maxAgl: 275, baseStrength: 3.9, cyclePeriod: 68, phase0: 2.1 },
  { baseX: -295, baseZ: -25,  radius: 92, maxAgl: 395, baseStrength: 4.5, cyclePeriod: 84, phase0: 3.3 },
  { baseX: 310,  baseZ: 35,   radius: 48, maxAgl: 220, baseStrength: 3.5, cyclePeriod: 62, phase0: 4.7 },
  { baseX: -115, baseZ: 295,  radius: 82, maxAgl: 360, baseStrength: 4.3, cyclePeriod: 80, phase0: 1.8 },
  { baseX: 135,  baseZ: -310, radius: 58, maxAgl: 260, baseStrength: 3.7, cyclePeriod: 66, phase0: 5.5 },
  { baseX: -340, baseZ: -260, radius: 104, maxAgl: 440, baseStrength: 5.0, cyclePeriod: 96, phase0: 2.9 },
  { baseX: 335,  baseZ: 275,  radius: 72, maxAgl: 300, baseStrength: 4.1, cyclePeriod: 72, phase0: 0.6 }
];

let thermalTime = 0;
let windDriftDist = 0;
let isDaylight = true;
let dlgThermalMode = false;
export function setDlgThermalsActive(active) { dlgThermalMode = Boolean(active); }

export function setThermalLighting(mode) {
  isDaylight = mode !== 'night';
}

export function stepThermals(dt, windMph = 12) {
  const safeDt = Math.min(0.05, Math.max(0, dt));
  thermalTime += safeDt;
  // Gentle downwind drift (~35% of wind speed) so you can easily circle inside a thermal
  const driftMs = Math.max(0.6, (Number(windMph) || 0) * 0.44704 * 0.35);
  windDriftDist += driftMs * safeDt;
}

export function getActiveThermals(refX = 0, refZ = 0) {
  const region = getTerrainRegion();
  const biomeMult = dlgThermalMode ? 1.0 : (BIOME_THERMAL_FACTOR[region] ?? 0);
  if (biomeMult <= 0) return [];

  const dayMult = isDaylight ? 1.0 : 0.20;
  const span = 820;

  const seeds = dlgThermalMode ? DLG_THERMAL_SEEDS : THERMAL_SEEDS;
  return seeds.map((s, idx) => {
    let x = s.baseX - windDriftDist;
    let z = s.baseZ + Math.sin(thermalTime * 0.06 + idx) * 14.0;
    x = refX + ((((x - refX + span * 0.5) % span) + span) % span) - span * 0.5;
    z = refZ + ((((z - refZ + span * 0.5) % span) + span) % span) - span * 0.5;

    const n = terrainNormal(x, z);
    const solarAlignment = n[0] * 0.48 + n[2] * 0.82;
    const slopeSteepness = 1.0 - n[1];
    const solarBoost = Math.max(0.75, Math.min(1.55, 1.05 + solarAlignment * 0.45 + slopeSteepness * 0.65));
    const cycle = 0.92 + 0.16 * Math.sin((thermalTime / s.cyclePeriod) * Math.PI * 2 + s.phase0);

    const strength = s.baseStrength * biomeMult * dayMult * solarBoost * cycle;
    const radius = s.radius * (0.94 + 0.12 * solarBoost);
    return { idx, x, z, radius, maxAgl: s.maxAgl || 480, strength, solarBoost, groundY: terrainHeight(x, z) };
  });
}

export function sampleThermalUpdraft(x, z, agl) {
  const region = getTerrainRegion();
  if (!dlgThermalMode && (BIOME_THERMAL_FACTOR[region] ?? 0) <= 0) return 0;

  const thermals = getActiveThermals(x, z);
  if (agl < 1.5) return 0;

  let updraft = 0;
  for (let i = 0; i < thermals.length; i++) {
    const t = thermals[i];
    const r = Math.hypot(x - t.x, z - t.z);
    if (r < t.radius * 1.5) {
      const norm = r / t.radius;
      const cellTop = t.maxAgl || 480;
      const altEnv = Math.max(0, Math.min(1, agl / 4.0)) * Math.max(0, Math.min(1, (cellTop - agl) / 55.0));
      if (altEnv > 0) updraft += t.strength * Math.exp(-norm * norm * 1.35) * altEnv;
    }
  }
  return updraft;
}
