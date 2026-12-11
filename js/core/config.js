const STORAGE_KEY = 'sim_audio_config_v5';

const PRESERVED_KEYS = Array.of(
  'colAxis', 'colInv', 'colMin', 'colMax',
  'yawAxis', 'yawInv', 'yawPeak',
  'pitchAxis', 'pitchInv', 'pitchPeak',
  'rollAxis', 'rollInv', 'rollPeak',
  'holdType', 'holdIndex', 'holdInv',
  'bankType', 'bankIndex', 'bankInv',
  'deadzone',
  'audioMode', 'scaleId'
);

export const DEFAULT_LAUNCH_PADS = {
  gorge: { x: 34.0, z: -6.28, heading: 2.65 },
  sahel: { x: 0, z: 12.0, heading: 0 },
  everest: { x: 0, z: 12.0, heading: 1.35 },
  santacruz: { x: 0, z: 12.0, heading: 0.45 },
  mars_jezero: { x: 0, z: 12.0, heading: 1.45 },
  mariana_trench: { x: 0, z: 12.0, heading: 1.57 }
};

export const PRESETS = {
  smack: {
    label: 'Smack 3D',
    values: {
      rpm: 2300, style: 85, maxCollectiveDeg: 13.5, collectivePop: 115,
      cyclicRate: 585, yawRate: 765, collectiveExpo: -8, cyclicExpo: 22, yawExpo: 25,
      autoDragScale: 100, flareGain: 105, windmillGain: 110, vrsPenalty: 100
    }
  },
  standard3d: {
    label: 'Standard 3D',
    values: {
      rpm: 2150, style: 65, maxCollectiveDeg: 12.5, collectivePop: 95,
      cyclicRate: 510, yawRate: 650, collectiveExpo: 0, cyclicExpo: 25, yawExpo: 28,
      autoDragScale: 100, flareGain: 105, windmillGain: 110, vrsPenalty: 100
    }
  },
  sport: {
    label: 'Scale / Sport',
    values: {
      rpm: 1850, style: 30, maxCollectiveDeg: 10.5, collectivePop: 75,
      cyclicRate: 360, yawRate: 420, collectiveExpo: 15, cyclicExpo: 30, yawExpo: 35,
      autoDragScale: 90, flareGain: 115, windmillGain: 115, vrsPenalty: 85
    }
  },
  auto: {
    label: 'Auto Trainer',
    values: {
      rpm: 2000, style: 55, maxCollectiveDeg: 12.0, collectivePop: 95,
      cyclicRate: 495, yawRate: 540, collectiveExpo: 5, cyclicExpo: 22, yawExpo: 25,
      autoDragScale: 85, flareGain: 125, windmillGain: 125, vrsPenalty: 90
    }
  }
};

export const DEFAULT_CONFIG = {
  preset: 'smack',
  ...PRESETS.smack.values,
  region: 'gorge',
  launchPads: {
    gorge: { x: 34.0, z: -6.28, heading: 2.65 },
    sahel: { ...DEFAULT_LAUNCH_PADS.sahel },
    everest: { ...DEFAULT_LAUNCH_PADS.everest },
    santacruz: { ...DEFAULT_LAUNCH_PADS.santacruz },
    mars_jezero: { ...DEFAULT_LAUNCH_PADS.mars_jezero },
    mariana_trench: { ...DEFAULT_LAUNCH_PADS.mariana_trench }
  },
  windMode: 'live', cameraZoom: 1.0, heliScale: 1.35, heliModel: 'pro700',
  lightingMode: 'day', seaboardSnap: 68, audioMode: 'off', scaleId: 'monk_everything',
  synthMode: 'fm', scaleKey: 'minorPent',
  colAxis: 1, colInv: true, colMin: -0.85, colMax: 0.85,
  yawAxis: 0, yawInv: false, yawPeak: 0.85,
  pitchAxis: 3, pitchInv: true, pitchPeak: 0.85,
  rollAxis: 2, rollInv: false, rollPeak: 0.85,
  holdType: 'button', holdIndex: 4, holdInv: false,
  bankType: 'none', bankIndex: -1, bankInv: false,
  deadzone: 0.04
};

export function getLaunchPad(cfg) {
  const region = DEFAULT_LAUNCH_PADS[cfg?.region] ? cfg.region : 'gorge';
  const saved = cfg?.launchPads?.[region];
  const fallback = DEFAULT_LAUNCH_PADS[region];
  return {
    x: Number.isFinite(Number(saved?.x)) ? Number(saved.x) : fallback.x,
    z: Number.isFinite(Number(saved?.z)) ? Number(saved.z) : fallback.z,
    heading: Number.isFinite(Number(saved?.heading)) ? Number(saved.heading) : fallback.heading
  };
}

export function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_CONFIG,
        launchPads: {
    gorge: { x: 34.0, z: -6.28, heading: 2.65 },
    sahel: { ...DEFAULT_LAUNCH_PADS.sahel },
    everest: { ...DEFAULT_LAUNCH_PADS.everest },
    santacruz: { ...DEFAULT_LAUNCH_PADS.santacruz },
    mars_jezero: { ...DEFAULT_LAUNCH_PADS.mars_jezero },
    mariana_trench: { ...DEFAULT_LAUNCH_PADS.mariana_trench }
  }
      };
    }
    const parsed = JSON.parse(raw);
    const legacyRegionMap = { gorge_sat: 'gorge', sahel_sat: 'sahel', everest_sat: 'everest', santacruz_sat: 'santacruz' };
    if (parsed.region && legacyRegionMap[parsed.region]) parsed.region = legacyRegionMap[parsed.region];
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      launchPads: {
    gorge: { x: 34.0, z: -6.28, heading: 2.65 },
    sahel: { ...DEFAULT_LAUNCH_PADS.sahel },
    everest: { ...DEFAULT_LAUNCH_PADS.everest },
    santacruz: { ...DEFAULT_LAUNCH_PADS.santacruz },
    mars_jezero: { ...DEFAULT_LAUNCH_PADS.mars_jezero },
    mariana_trench: { ...DEFAULT_LAUNCH_PADS.mariana_trench }
  }
    };
  } catch (_) {
    return {
      ...DEFAULT_CONFIG,
      launchPads: {
    gorge: { x: 34.0, z: -6.28, heading: 2.65 },
    sahel: { ...DEFAULT_LAUNCH_PADS.sahel },
    everest: { ...DEFAULT_LAUNCH_PADS.everest },
    santacruz: { ...DEFAULT_LAUNCH_PADS.santacruz },
    mars_jezero: { ...DEFAULT_LAUNCH_PADS.mars_jezero },
    mariana_trench: { ...DEFAULT_LAUNCH_PADS.mariana_trench }
  }
    };
  }
}

export function saveConfig(cfg) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg)); } catch (_) {}
}

export function resetConfig(currentCfg = null) {
  const preserved = {};
  if (currentCfg) {
    PRESERVED_KEYS.forEach((k) => { if (currentCfg[k] !== undefined) preserved[k] = currentCfg[k]; });
  }
  const next = {
    ...DEFAULT_CONFIG,
    launchPads: {
    gorge: { x: 34.0, z: -6.28, heading: 2.65 },
    sahel: { ...DEFAULT_LAUNCH_PADS.sahel },
    everest: { ...DEFAULT_LAUNCH_PADS.everest },
    santacruz: { ...DEFAULT_LAUNCH_PADS.santacruz },
    mars_jezero: { ...DEFAULT_LAUNCH_PADS.mars_jezero },
    mariana_trench: { ...DEFAULT_LAUNCH_PADS.mariana_trench }
  },
    ...preserved
  };
  saveConfig(next);
  return next;
}
