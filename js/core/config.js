import { DEFAULT_LAUNCH_PADS, PRESETS, getPresetValues } from './presets.js';
import { getMobileDefaultOverrides } from './mobileDefaults.js';
import { ensureRadioProfiles, applyRadioProfile } from './radioProfiles.js';

export { DEFAULT_LAUNCH_PADS, PRESETS, getPresetValues };

const STORAGE_KEY = 'sim_audio_config_v6';
const PRESERVED_KEYS = Array.of('colAxis', 'colInv', 'colMin', 'colMax', 'yawAxis', 'yawInv', 'yawPeak', 'pitchAxis', 'pitchInv', 'pitchPeak', 'rollAxis', 'rollInv', 'rollPeak', 'holdType', 'holdIndex', 'holdInv', 'bankType', 'bankIndex', 'bankInv', 'bankStates', 'holdStates', 'opt1States', 'deadzone', 'radioConfigured', 'radioProfiles', 'activeRadioProfileId', 'audioMode', 'scaleId', 'lastTuningPage');

function cloneDefaultPads() {
  return {
    gorge: { x: 15.0, z: -18.0, heading: 2.55 },
    chmc: { ...DEFAULT_LAUNCH_PADS.chmc },
    monument_valley: { ...DEFAULT_LAUNCH_PADS.monument_valley },
    sahel: { ...DEFAULT_LAUNCH_PADS.sahel },
    everest: { ...DEFAULT_LAUNCH_PADS.everest },
    mars_jezero: { ...DEFAULT_LAUNCH_PADS.mars_jezero },
    mariana_trench: { ...DEFAULT_LAUNCH_PADS.mariana_trench },
    photo_360: { x: 0, z: 12.0, heading: 0 },
    photo_autumn_field: { x: 0, z: 12.0, heading: 0 },
    photo_ingwe_beach: { x: 0, z: 12.0, heading: 0 },
    photo_alps_field: { x: 0, z: 12.0, heading: 0 }
  };
}

export const DEFAULT_CONFIG = {
  preset: 'smack', rpm: 2150, ...PRESETS.smack.values, region: 'photo_360', launchPads: cloneDefaultPads(),
  photoFieldCalib: { yawDeg: 282, horizonPitchDeg: 0.3, horizonRollDeg: -0.12, tripodHeightM: 1.67, fieldRadiusM: 180 },
  photoFieldCalibs: {
    photo_360: { yawDeg: 282, horizonPitchDeg: 0.3, horizonRollDeg: -0.12, tripodHeightM: 1.67, fieldRadiusM: 180 },
    photo_autumn_field: { yawDeg: 40, horizonPitchDeg: -0.51, horizonRollDeg: 0.33, tripodHeightM: 0.83, fieldRadiusM: 180 },
    photo_ingwe_beach: { yawDeg: 265, horizonPitchDeg: -0.12, horizonRollDeg: 0.09, tripodHeightM: 1.65, fieldRadiusM: 180 },
    photo_alps_field: { yawDeg: 282, horizonPitchDeg: -0.49, horizonRollDeg: 2.31, tripodHeightM: 1.82, fieldRadiusM: 180 }
  },
  windMode: '0', thermalVisibility: 100, cameraZoom: 1.0, autoZoom: 75, cameraMode: 'pilot', stereoMode: 'off', stereoIpdMm: 64, vrRenderScale: 0.75, heliScale: 1.35, heliModel: 'pro700',
  lightingMode: 'spotlight', seaboardSnap: 68, audioMode: 'rotor', scaleId: 'g3_11', synthMode: 'fm', scaleKey: 'minorPent',
  colAxis: 1, colInv: false, colMin: -0.58, colMax: 0.58, yawAxis: 0, yawInv: false, yawPeak: 0.55,
  pitchAxis: 3, pitchInv: false, pitchPeak: 0.55, rollAxis: 2, rollInv: false, rollPeak: 0.55,
  holdType: 'button', holdIndex: 4, holdInv: false, bankType: 'none', bankIndex: -1, bankInv: false,
  bankStates: [null, null, null], holdStates: [null, null, null], opt1States: [null, null], opt1State: 'off',
  deadzone: 0.04
};

export function getLaunchPad(cfg) {
  const region = DEFAULT_LAUNCH_PADS[cfg?.region] ? cfg.region : 'gorge';
  const saved = cfg?.launchPads?.[region], fallback = DEFAULT_LAUNCH_PADS[region];
  return {
    x: Number.isFinite(Number(saved?.x)) ? Number(saved.x) : fallback.x,
    z: Number.isFinite(Number(saved?.z)) ? Number(saved.z) : fallback.z,
    heading: Number.isFinite(Number(saved?.heading)) ? Number(saved.heading) : fallback.heading
  };
}

export function loadConfig() {
  const mobileOverrides = getMobileDefaultOverrides();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) { const fresh = { ...DEFAULT_CONFIG, ...mobileOverrides, launchPads: cloneDefaultPads() }; ensureRadioProfiles(fresh); return fresh; }
    const parsed = JSON.parse(raw);
    const legacy = { gorge_sat: 'gorge', sahel_sat: 'sahel', everest_sat: 'everest', santacruz_sat: 'gorge', santacruz: 'gorge' };
    if (parsed.region && legacy[parsed.region]) parsed.region = legacy[parsed.region];
    if (parsed.heliModel === "dragonfly" || parsed.heliModel === "qs1" || parsed.heliModel === "dlg_15m_mri") parsed.heliModel = parsed.heliModel === "dlg_15m_mri" ? "dlg_15m" : "pro700";
    const merged = { ...DEFAULT_CONFIG, ...mobileOverrides, ...parsed, launchPads: cloneDefaultPads(), photoFieldCalibs: { ...DEFAULT_CONFIG.photoFieldCalibs, ...(parsed.photoFieldCalibs || {}) } };
    if (PRESETS[merged.preset]) Object.assign(merged, getPresetValues(merged.preset));
    ensureRadioProfiles(merged);
    applyRadioProfile(merged, merged.activeRadioProfileId);
    return merged;
  } catch (_) {
    const fallback = { ...DEFAULT_CONFIG, ...mobileOverrides, launchPads: cloneDefaultPads() }; ensureRadioProfiles(fallback); return fallback;
  }
}

export function saveConfig(cfg) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg)); } catch (_) {}
}

export function resetConfig(currentCfg = null) {
  const preserved = {};
  if (currentCfg) PRESERVED_KEYS.forEach((k) => { if (currentCfg[k] !== undefined) preserved[k] = currentCfg[k]; });
  const presetValues = getPresetValues('smack');
  const next = { ...DEFAULT_CONFIG, ...getMobileDefaultOverrides(), ...presetValues, launchPads: cloneDefaultPads(), ...preserved };
  ensureRadioProfiles(next);
  applyRadioProfile(next, next.activeRadioProfileId);
  saveConfig(next);
  return next;
}
