const STORAGE_KEY = 'sim_audio_config_v6';

const PRESERVED_KEYS = Array.of(
  'colAxis', 'colInv', 'colMin', 'colMax',
  'yawAxis', 'yawInv', 'yawPeak',
  'pitchAxis', 'pitchInv', 'pitchPeak',
  'rollAxis', 'rollInv', 'rollPeak',
  'holdType', 'holdIndex', 'holdInv',
  'bankType', 'bankIndex', 'bankInv',
  'deadzone', 'radioProfile',
  'audioMode', 'scaleId', 'lastTuningPage'
);

export const DEFAULT_LAUNCH_PADS = {
  gorge: { x: 15.0, z: -18.0, heading: 2.55 },
  sahel: { x: 0, z: 12.0, heading: 0 },
  everest: { x: 0, z: 12.0, heading: 1.35 },
  mars_jezero: { x: 0, z: 12.0, heading: 1.45 },
  mariana_trench: { x: 0, z: 12.0, heading: 2.36 }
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
};


export function getPresetValues(presetKey, radioProfile = 'spektrum') {
  const base = (PRESETS[presetKey] || PRESETS.smack).values;
  if (radioProfile !== 'vbar') return { ...base };
  // VBar Control Classic: boost FBL stop-gain & reduce double-stacked center expo for crisp hard stops
  return {
    ...base,
    style: Math.min(100, base.style + 18),
    collectivePop: Math.min(170, base.collectivePop + 10),
    collectiveExpo: -35,
    cyclicExpo: Math.max(0, Math.round(base.cyclicExpo * 0.45)),
    yawExpo: Math.max(0, Math.round(base.yawExpo * 0.45))
  };
}

export const DEFAULT_CONFIG = {
  preset: 'smack',
  ...PRESETS.smack.values,
  region: 'mariana_trench',
  launchPads: {
    gorge: { x: 15.0, z: -18.0, heading: 2.55 },
    sahel: { ...DEFAULT_LAUNCH_PADS.sahel },
    everest: { ...DEFAULT_LAUNCH_PADS.everest },
    mars_jezero: { ...DEFAULT_LAUNCH_PADS.mars_jezero },
    mariana_trench: { ...DEFAULT_LAUNCH_PADS.mariana_trench }
  },
  windMode: '0', cameraZoom: 1.0, cameraMode: 'pilot', heliScale: 1.35, heliModel: 'pro700',
  lightingMode: 'day', seaboardSnap: 68, audioMode: 'off', scaleId: 'g3_11',
  synthMode: 'fm', scaleKey: 'minorPent',
  colAxis: 1, colInv: true, colMin: -0.58, colMax: 0.58,
  yawAxis: 0, yawInv: true, yawPeak: 0.55,
  pitchAxis: 3, pitchInv: false, pitchPeak: 0.55,
  rollAxis: 2, rollInv: false, rollPeak: 0.55,
  holdType: 'button', holdIndex: 4, holdInv: false,
  bankType: 'none', bankIndex: -1, bankInv: false,
  deadzone: 0.04,
  radioProfile: 'spektrum'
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
    gorge: { x: 15.0, z: -18.0, heading: 2.55 },
    sahel: { ...DEFAULT_LAUNCH_PADS.sahel },
    everest: { ...DEFAULT_LAUNCH_PADS.everest },
    mars_jezero: { ...DEFAULT_LAUNCH_PADS.mars_jezero },
    mariana_trench: { ...DEFAULT_LAUNCH_PADS.mariana_trench }
  }
      };
    }
    const parsed = JSON.parse(raw);
    const legacyRegionMap = { gorge_sat: 'gorge', sahel_sat: 'sahel', everest_sat: 'everest', santacruz_sat: 'gorge', santacruz: 'gorge' };
    if (parsed.region && legacyRegionMap[parsed.region]) parsed.region = legacyRegionMap[parsed.region];
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      launchPads: {
    gorge: { x: 15.0, z: -18.0, heading: 2.55 },
    sahel: { ...DEFAULT_LAUNCH_PADS.sahel },
    everest: { ...DEFAULT_LAUNCH_PADS.everest },
    mars_jezero: { ...DEFAULT_LAUNCH_PADS.mars_jezero },
    mariana_trench: { ...DEFAULT_LAUNCH_PADS.mariana_trench }
  }
    };
  } catch (_) {
    return {
      ...DEFAULT_CONFIG,
      launchPads: {
    gorge: { x: 15.0, z: -18.0, heading: 2.55 },
    sahel: { ...DEFAULT_LAUNCH_PADS.sahel },
    everest: { ...DEFAULT_LAUNCH_PADS.everest },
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
  const radioProfile = preserved.radioProfile || DEFAULT_CONFIG.radioProfile;
  const presetValues = getPresetValues('smack', radioProfile);
  const next = {
    ...DEFAULT_CONFIG,
    ...presetValues,
    launchPads: {
      gorge: { x: 15.0, z: -18.0, heading: 2.55 },
      sahel: { ...DEFAULT_LAUNCH_PADS.sahel },
      everest: { ...DEFAULT_LAUNCH_PADS.everest },
      mars_jezero: { ...DEFAULT_LAUNCH_PADS.mars_jezero },
      mariana_trench: { ...DEFAULT_LAUNCH_PADS.mariana_trench }
    },
    ...preserved
  };
  saveConfig(next);
  return next;
}
