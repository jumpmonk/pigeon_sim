export const RADIO_KEYS = [
  'colAxis', 'colInv', 'colMin', 'colMax',
  'yawAxis', 'yawInv', 'yawPeak',
  'pitchAxis', 'pitchInv', 'pitchPeak',
  'rollAxis', 'rollInv', 'rollPeak',
  'holdType', 'holdIndex', 'holdInv',
  'bankType', 'bankIndex', 'bankInv',
  'bankStates', 'holdStates', 'opt1States', 'deadzone',
  'collectiveExpo', 'cyclicExpo', 'yawExpo',
  'radioConfigured'
];

export function cloneRadioValues(src) {
  const out = {};
  for (const k of RADIO_KEYS) {
    if (src[k] !== undefined) {
      out[k] = Array.isArray(src[k]) ? JSON.parse(JSON.stringify(src[k])) : src[k];
    }
  }
  return out;
}

export function ensureRadioProfiles(cfg) {
  if (!Array.isArray(cfg.radioProfiles)) cfg.radioProfiles = [];
  if (cfg.radioProfiles.length === 0) {
    cfg.radioProfiles = [
      {
        id: 'radio_default',
        name: 'Default Radio',
        values: cloneRadioValues(cfg)
      }
    ];
  }
  if (!cfg.activeRadioProfileId || !cfg.radioProfiles.some((p) => p.id === cfg.activeRadioProfileId)) {
    cfg.activeRadioProfileId = cfg.radioProfiles[0].id;
  }
  return cfg.radioProfiles;
}

export function getActiveRadioProfile(cfg) {
  const list = ensureRadioProfiles(cfg);
  return list.find((p) => p.id === cfg.activeRadioProfileId) || list[0];
}

export function hasUnsavedRadioChanges(cfg) {
  const active = getActiveRadioProfile(cfg);
  if (!active || !active.values) return false;
  for (const k of RADIO_KEYS) {
    if (k === 'radioConfigured') continue;
    const cur = cfg[k];
    const saved = active.values[k];
    if (Array.isArray(cur) || Array.isArray(saved)) {
      if (JSON.stringify(cur ?? null) !== JSON.stringify(saved ?? null)) return true;
    } else if (cur !== saved) {
      return true;
    }
  }
  return false;
}

export function updateActiveRadioProfile(cfg) {
  const active = getActiveRadioProfile(cfg);
  if (!active) return null;
  active.values = cloneRadioValues(cfg);
  return active;
}

export function applyRadioProfile(cfg, profileId) {
  const list = ensureRadioProfiles(cfg);
  const found = list.find((p) => p.id === profileId);
  if (!found) return null;
  cfg.activeRadioProfileId = found.id;
  Object.assign(cfg, cloneRadioValues(found.values));
  return found;
}

export function saveNewRadioProfile(cfg, name) {
  const list = ensureRadioProfiles(cfg);
  const cleanName = String(name || '').trim() || `Radio ${list.length + 1}`;
  const created = {
    id: `radio_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    values: cloneRadioValues(cfg)
  };
  list.push(created);
  cfg.activeRadioProfileId = created.id;
  return created;
}

export function renameRadioProfile(cfg, profileId, nextName) {
  const list = ensureRadioProfiles(cfg);
  const found = list.find((p) => p.id === profileId);
  const cleanName = String(nextName || '').trim();
  if (!found || !cleanName) return false;
  found.name = cleanName;
  return true;
}

export function deleteRadioProfile(cfg, profileId) {
  const list = ensureRadioProfiles(cfg);
  if (list.length <= 1) return false;
  const idx = list.findIndex((p) => p.id === profileId);
  if (idx === -1) return false;
  list.splice(idx, 1);
  if (cfg.activeRadioProfileId === profileId) {
    applyRadioProfile(cfg, list[0].id);
  }
  return true;
}
