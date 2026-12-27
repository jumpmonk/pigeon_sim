export const DEFAULT_LAUNCH_PADS = {
  gorge: { x: 15.0, z: -18.0, heading: 2.55 },
  chmc: { x: 0, z: 0, heading: Math.PI },
  mt_tabor: { x: 0, z: 12.0, heading: 0 },
  monument_valley: { x: -120.0, z: 140.0, heading: 2.35 },
  sahel: { x: 0, z: 12.0, heading: 0 },
  everest: { x: 0, z: 12.0, heading: 1.35 },
  mars_jezero: { x: 0, z: 12.0, heading: 1.45 },
  mariana_trench: { x: 0, z: 12.0, heading: 2.36 }
};

export const PRESETS = {
  smack: {
    label: 'Smack 3D',
    values: { style: 78, maxCollectiveDeg: 13.5, collectivePop: 100, cyclicRate: 349, yawRate: 527, collectiveExpo: -6, cyclicExpo: 32, yawExpo: 28, autoDragScale: 87, flareGain: 115, windmillGain: 115, vrsPenalty: 100 }
  },
  standard3d: {
    label: 'Standard 3D',
    values: { style: 62, maxCollectiveDeg: 12.5, collectivePop: 90, cyclicRate: 298, yawRate: 442, collectiveExpo: 0, cyclicExpo: 34, yawExpo: 30, autoDragScale: 87, flareGain: 115, windmillGain: 115, vrsPenalty: 100 }
  },
  sport: {
    label: 'Scale / Sport',
    values: { style: 40, maxCollectiveDeg: 10.5, collectivePop: 75, cyclicRate: 270, yawRate: 380, collectiveExpo: 15, cyclicExpo: 36, yawExpo: 35, autoDragScale: 87, flareGain: 125, windmillGain: 115, vrsPenalty: 85 }
  }
};

export function getPresetValues(presetKey) {
  return { ...(PRESETS[presetKey] || PRESETS.smack).values };
}
