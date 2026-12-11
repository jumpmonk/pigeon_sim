const STORAGE_KEY = 'sim_audio_config_v5';

const TX_KEYS = Array.of(
  'colAxis', 'colInv', 'colMin', 'colMax',
  'yawAxis', 'yawInv', 'yawPeak',
  'pitchAxis', 'pitchInv', 'pitchPeak',
  'rollAxis', 'rollInv', 'rollPeak',
  'holdType', 'holdIndex', 'holdInv',
  'bankType', 'bankIndex', 'bankInv',
  'deadzone'
);

export const PRESETS = {
  smack: {
    label: 'Smack 3D',
    values: {
      rpm: 2450,
      style: 85,
      maxCollectiveDeg: 13.5,
      collectivePop: 115,
      cyclicRate: 585,
      yawRate: 765,
      collectiveExpo: -8,
      cyclicExpo: 22,
      yawExpo: 25,
      autoDragScale: 100,
      flareGain: 105,
      windmillGain: 110,
      vrsPenalty: 100
    }
  },
  standard3d: {
    label: 'Standard 3D',
    values: {
      rpm: 2250,
      style: 65,
      maxCollectiveDeg: 12.5,
      collectivePop: 95,
      cyclicRate: 510,
      yawRate: 650,
      collectiveExpo: 0,
      cyclicExpo: 25,
      yawExpo: 28,
      autoDragScale: 100,
      flareGain: 105,
      windmillGain: 110,
      vrsPenalty: 100
    }
  },
  sport: {
    label: 'Scale / Sport',
    values: {
      rpm: 1950,
      style: 30,
      maxCollectiveDeg: 10.5,
      collectivePop: 75,
      cyclicRate: 360,
      yawRate: 420,
      collectiveExpo: 15,
      cyclicExpo: 30,
      yawExpo: 35,
      autoDragScale: 90,
      flareGain: 115,
      windmillGain: 115,
      vrsPenalty: 85
    }
  },
  auto: {
    label: 'Auto Trainer',
    values: {
      rpm: 2150,
      style: 55,
      maxCollectiveDeg: 12.0,
      collectivePop: 95,
      cyclicRate: 495,
      yawRate: 540,
      collectiveExpo: 5,
      cyclicExpo: 22,
      yawExpo: 25,
      autoDragScale: 85,
      flareGain: 125,
      windmillGain: 125,
      vrsPenalty: 90
    }
  }
};

export const DEFAULT_CONFIG = {
  preset: 'smack',
  ...PRESETS.smack.values,
  region: 'gorge',
  windMode: 'live',
  cameraZoom: 1.0,
  heliScale: 1.35,
  heliModel: 'pro700',
  lightingMode: 'day',
  seaboardSnap: 68,
  audioMode: 'music',
  synthMode: 'fm',
  scaleKey: 'minorPent',
  colAxis: 1,
  colInv: true,
  colMin: -0.85,
  colMax: 0.85,
  yawAxis: 0,
  yawInv: false,
  yawPeak: 0.85,
  pitchAxis: 3,
  pitchInv: true,
  pitchPeak: 0.85,
  rollAxis: 2,
  rollInv: false,
  rollPeak: 0.85,
  holdType: 'button',
  holdIndex: 4,
  holdInv: false,
  bankType: 'none',
  bankIndex: -1,
  bankInv: false,
  deadzone: 0.04
};

export function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch (_) {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(cfg) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch (_) {}
}

export function resetConfig(currentCfg = null) {
  const preservedTx = {};
  if (currentCfg) {
    TX_KEYS.forEach((k) => {
      if (currentCfg[k] !== undefined) preservedTx[k] = currentCfg[k];
    });
  }
  const next = { ...DEFAULT_CONFIG, ...preservedTx };
  saveConfig(next);
  return next;
}
