export const DEFAULT_LAUNCH_PADS = {
  gorge: { x: 15.0, z: -18.0, heading: 2.55 },
  monument_valley: { x: -120.0, z: 140.0, heading: 2.35 },
  sahel: { x: 0, z: 12.0, heading: 0 },
  everest: { x: 0, z: 12.0, heading: 1.35 },
  mars_jezero: { x: 0, z: 12.0, heading: 1.45 },
  mariana_trench: { x: 0, z: 12.0, heading: 2.36 }
};

export const PRESETS = {
  smack: {
    label: 'Smack 3D',
    values: { rpm: 2300, style: 85, maxCollectiveDeg: 13.5, collectivePop: 115, cyclicRate: 585, yawRate: 765, collectiveExpo: -8, cyclicExpo: 22, yawExpo: 25, autoDragScale: 100, flareGain: 105, windmillGain: 110, vrsPenalty: 100 }
  },
  standard3d: {
    label: 'Standard 3D',
    values: { rpm: 2150, style: 65, maxCollectiveDeg: 12.5, collectivePop: 95, cyclicRate: 510, yawRate: 650, collectiveExpo: 0, cyclicExpo: 25, yawExpo: 28, autoDragScale: 100, flareGain: 105, windmillGain: 110, vrsPenalty: 100 }
  },
  sport: {
    label: 'Scale / Sport',
    values: { rpm: 1850, style: 30, maxCollectiveDeg: 10.5, collectivePop: 75, cyclicRate: 360, yawRate: 420, collectiveExpo: 15, cyclicExpo: 30, yawExpo: 35, autoDragScale: 90, flareGain: 115, windmillGain: 115, vrsPenalty: 85 }
  }
};

export function getPresetValues(presetKey, radioProfile = 'spektrum') {
  const base = (PRESETS[presetKey] || PRESETS.smack).values;
  if (radioProfile !== 'vbar') return { ...base };
  return { ...base, style: Math.min(100, base.style + 18), collectivePop: Math.min(170, base.collectivePop + 10), collectiveExpo: -35, cyclicExpo: Math.max(0, Math.round(base.cyclicExpo * 0.45)), yawExpo: Math.max(0, Math.round(base.yawExpo * 0.45)) };
}
