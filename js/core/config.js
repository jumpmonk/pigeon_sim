export const STORAGE_KEY = 'sim_audio_config_v2';

export const PRESETS = {
  smack: {
    label: 'Smack 3D',
    values: {
      rpm: 2450,
      maxCollectiveDeg: 14.5,
      style: 72,
      collectivePop: 115,
      cyclicRate: 585,
      yawRate: 765,
      collectiveExpo: -8,
      cyclicExpo: 22,
      yawExpo: 24,
      autoDragScale: 100,
      flareGain: 105,
      windmillGain: 105,
      vrsPenalty: 100
    }
  },
  standard3d: {
    label: 'Standard 3D',
    values: {
      rpm: 2150,
      maxCollectiveDeg: 13.5,
      style: 65,
      collectivePop: 95,
      cyclicRate: 510,
      yawRate: 650,
      collectiveExpo: 0,
      cyclicExpo: 25,
      yawExpo: 25,
      autoDragScale: 100,
      flareGain: 100,
      windmillGain: 100,
      vrsPenalty: 100
    }
  },
  sport: {
    label: 'Scale / Sport',
    values: {
      rpm: 1850,
      maxCollectiveDeg: 11.5,
      style: 35,
      collectivePop: 75,
      cyclicRate: 360,
      yawRate: 420,
      collectiveExpo: 15,
      cyclicExpo: 30,
      yawExpo: 28,
      autoDragScale: 95,
      flareGain: 100,
      windmillGain: 100,
      vrsPenalty: 100
    }
  },
  auto: {
    label: 'Auto Trainer',
    values: {
      rpm: 2150,
      maxCollectiveDeg: 13.5,
      style: 60,
      collectivePop: 95,
      cyclicRate: 495,
      yawRate: 540,
      collectiveExpo: 5,
      cyclicExpo: 22,
      yawExpo: 22,
      autoDragScale: 85,
      flareGain: 125,
      windmillGain: 120,
      vrsPenalty: 90
    }
  }
};

export const PRESET_KEYS = new Set(Object.keys(PRESETS.smack.values));

export const DEFAULT_CONFIG = {
  preset: 'standard3d',
  ...PRESETS.standard3d.values,
  region: 'gorge',
  windMode: '0',
  cameraZoom: 1.0,
  heliModel: 'pro700',
  lightingMode: 'day',
  seaboardSnap: 68,
  txMap: { col: 6, yaw: 1, pitch: 4, roll: 3 },
  txInv: { col: false, yaw: false, pitch: true, roll: false },
  holdBinding: 'none',
  invHold: false,
  bankBinding: 'none',
  invBank: false
};

export function resolvePresetKey(cfg) {
  const matches = (key) => {
    const p = PRESETS[key];
    return p && Object.entries(p.values).every(([k, v]) => cfg[k] === v);
  };
  if (cfg.preset && cfg.preset !== 'user' && matches(cfg.preset)) return cfg.preset;
  return Object.keys(PRESETS).find(matches) || 'user';
}

export function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_CONFIG);
    const parsed = JSON.parse(raw);
    const merged = {
      ...structuredClone(DEFAULT_CONFIG),
      ...parsed,
      txMap: { ...DEFAULT_CONFIG.txMap, ...parsed.txMap },
      txInv: { ...DEFAULT_CONFIG.txInv, ...parsed.txInv }
    };
    merged.preset = resolvePresetKey(merged);
    return merged;
  } catch (_) {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export function saveConfig(cfg) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch (_) {}
}
