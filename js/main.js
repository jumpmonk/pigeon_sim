import { initModelFlyoutMenu } from './ui/modelFlyoutMenu.js';
import { PiroDemo } from './input/piroDemo.js';
import { FlightRecorder } from './input/flightRecorder.js';
import { FlightStudioUi } from './ui/flightStudioUi.js';
/**
 * PIGEON SIM — An RC Helicopter Aviary and Musical Interface
 * Copyright (c) 2026 Ben Green. All Rights Reserved.
 */
import { loadConfig, saveConfig, getLaunchPad } from './core/config.js';
import { setTerrainRegion, setWindDirectionDeg, Q } from './core/math.js';
import { setLaunchPad } from './core/launchPad.js';
import { resetDlgLaunch, resetDlgReady } from './physics/dlgAero.js';
import { isSatelliteRegion, loadSatelliteSite } from './render/satelliteTerrain.js';
import { HeliPhysics } from './physics/heliPhysics.js';
import { ThreeRenderer } from './render/threeRenderer.js';
import { Mode2Input } from './input/mode2Input.js';
import { TouchSticks } from './input/touchSticks.js';
import { MobileMenu } from './ui/mobileMenu.js';
import { AudioEngine } from './audio/audioEngine.js';
import { HudController } from './ui/hud.js';
import { SettingsPanel } from './ui/settingsPanel.js';
import { initWelcomePigeon } from './ui/welcomePigeon.js';
import { initVrControls } from './ui/vrControls.js';

const STATIONS = {
  gorge: { label: 'Windy Flats, OR/WA', lat: 45.66, lon: -120.95 },
  chmc: { label: 'CHMC, WA', lat: 47.905, lon: -122.1352 },
  photo_360: { label: 'Grasslands Sunset', lat: 47.905, lon: -122.1352 },
  photo_autumn_field: { label: 'Autumn Field', lat: 47.905, lon: -122.1352 },
  photo_ingwe_beach: { yawDeg: 265, horizonPitchDeg: -0.12, horizonRollDeg: 0.09, tripodHeightM: 1.65, fieldRadiusM: 180 },
  photo_alps_field: { label: 'Alps Field', lat: 47.26, lon: 11.39 },
  monument_valley: { label: 'Monument Valley, UT/AZ', lat: 36.99, lon: -110.10 },
  sahel: { label: 'Bandiagara, Mali', lat: 14.41, lon: -3.59 },
  everest: { label: 'Hillary Step, Everest', lat: 27.99, lon: 86.92 },
  mariana_trench: { label: 'Mariana Trench (Challenger Deep)', lat: 11.37, lon: 142.59 }
};

const cfg = loadConfig();
setTerrainRegion(cfg.region);
const initialPad = getLaunchPad(cfg);
setLaunchPad(initialPad.x, initialPad.z, initialPad.heading);

const heli = new HeliPhysics();
const piroDemo = new PiroDemo();
const recorder = new FlightRecorder(180);
const flightStudio = new FlightStudioUi({
  recorder,
  heli,
  cfg,
  onResetFlight: () => resetFlight(),
  onStartReplay: () => audio?.restart(),
  onSelectModel: (m) => { if (modelSel) { modelSel.value = m; modelSel.dispatchEvent(new Event('change')); modelMenuUi?.sync(); } },
  onSelectCanopy: (c) => { cfg.canopyStyle = c; renderer.setCanopyStyle?.(c); modelMenuUi?.sync(); saveConfig(cfg); },
  onSelectSite: (s) => { if (regionSel) { regionSel.value = s; } applyRegionChange(s); saveConfig(cfg); },
  onRestoreEnvState: (meta) => {
    if (!meta) return;
    if (meta.lightingMode && LIGHT_MODES.includes(meta.lightingMode) && meta.lightingMode !== cfg.lightingMode) {
      cfg.lightingMode = meta.lightingMode;
      renderer.setLightingMode(cfg.lightingMode);
      syncLightUi();
    }
    if (meta.cameraMode && (meta.cameraMode === 'pilot' || meta.cameraMode === 'follow') && meta.cameraMode !== cfg.cameraMode) {
      cfg.cameraMode = meta.cameraMode;
      renderer.setCameraMode(cfg.cameraMode);
      syncCamUi();
    }
    if (meta.scaleId && meta.scaleId !== cfg.scaleId) {
      cfg.scaleId = meta.scaleId;
      audio.setScale(cfg.scaleId);
      if (scaleSel) scaleSel.value = cfg.scaleId;
    }
    if (meta.audioMode && meta.audioMode !== cfg.audioMode) {
      if (meta.audioMode !== 'off') audio.ensureContext();
      cfg.audioMode = audio.setMode(meta.audioMode);
      syncAudioUi();
    }
    saveConfig(cfg);
    if (typeof settings !== 'undefined' && settings) settings.render();
  }
});
piroDemo.btn = document.getElementById('piroDemoBtn');
piroDemo.btn?.addEventListener('click', () => { if (heli.grounded) { heli.y += 4.5; heli.grounded = false; } piroDemo.toggle(heli); });
heli.applyConfig(cfg);

const renderer = new ThreeRenderer(document.getElementById('glCanvas'));
renderer.setZoom(cfg.cameraZoom);
renderer.setAutoZoom(cfg.autoZoom);
renderer.setThermalVisibility(cfg.thermalVisibility);
renderer.setPipEnabled(cfg.opt1State === 'on');
const camBtn = document.getElementById("camBtn");
function syncCamUi() {
  if (!camBtn) return;
  const isFollow = cfg.cameraMode === "follow";
  camBtn.textContent = isFollow ? "Cam: Follow [C]" : "Cam: Pilot [C]";
  camBtn.classList.toggle("active-ok", isFollow);
}
function toggleCameraMode() {
  cfg.cameraMode = cfg.cameraMode === "follow" ? "pilot" : "follow";
  saveConfig(cfg);
  renderer.setCameraMode(cfg.cameraMode);
  syncCamUi();
  if (settings?.activePage === "env") settings.render();
}
camBtn?.addEventListener("click", (e) => {
  e.preventDefault();
  toggleCameraMode();
  camBtn.blur();
});
syncCamUi();
renderer.setCameraMode(cfg.cameraMode);
renderer.setHeliModel(cfg.heliModel);
renderer.setHeliScale(cfg.heliScale);
renderer.setTerrainRegion(cfg.region);
renderer.setLightingMode(cfg.lightingMode);
renderer.setVrRenderScale(cfg.vrRenderScale);
const vrCtrl = initVrControls({ cfg, renderer, heli, getSettings: () => settings });

const lightBtn = document.getElementById("lightBtn");
const LIGHT_MODES = ["day", "night", "spotlight"];
const LIGHT_LABELS = { day: "Light: Day [N]", night: "Light: Night [N]", spotlight: "Light: Spot [N]" };
function syncLightUi() {
  if (!lightBtn) return;
  const mode = LIGHT_MODES.includes(cfg.lightingMode) ? cfg.lightingMode : "day";
  lightBtn.textContent = LIGHT_LABELS[mode];
  lightBtn.classList.toggle("active-ok", mode !== "day");
}
function cycleLightingMode() {
  const cur = LIGHT_MODES.includes(cfg.lightingMode) ? cfg.lightingMode : "day";
  const idx = LIGHT_MODES.indexOf(cur);
  cfg.lightingMode = LIGHT_MODES[(idx + 1) % LIGHT_MODES.length];
  saveConfig(cfg);
  renderer.setLightingMode(cfg.lightingMode);
  syncLightUi();
  if (settings?.activePage === "env") settings.render();
}
lightBtn?.addEventListener("click", (e) => {
  e.preventDefault();
  cycleLightingMode();
  lightBtn.blur();
});
syncLightUi();

const audio = new AudioEngine();
audio.setSeaboardSnap(cfg.seaboardSnap);
audio.setMode(cfg.audioMode);
const removedScales = new Set(['track_jam', 'jarabi', 'mingus_soul', 'g2_01']);
const savedScale = cfg.scaleId && !removedScales.has(cfg.scaleId) ? cfg.scaleId : 'monk_everything';
cfg.scaleId = savedScale;
audio.setScale(savedScale);

const hud = new HudController();

const holdBtn = document.getElementById('holdBtn');
const audioSel = document.getElementById('audioSel');
const scaleSel = document.getElementById('scaleSel');
const wxBadge = document.getElementById('wxBadge');
const txStatus = document.getElementById('txStatus');
const regionSel = document.getElementById('regionSel');
const DEFAULT_PANO_PRESETS = {
  photo_360: { yawDeg: 282, horizonPitchDeg: 0.3, horizonRollDeg: -0.12, tripodHeightM: 1.67, fieldRadiusM: 180 },
  photo_autumn_field: { yawDeg: 40, horizonPitchDeg: -0.51, horizonRollDeg: 0.33, tripodHeightM: 0.83, fieldRadiusM: 180 },
  photo_ingwe_beach: { yawDeg: 265, horizonPitchDeg: -0.12, horizonRollDeg: 0.09, tripodHeightM: 1.65, fieldRadiusM: 180 },
  photo_alps_field: { yawDeg: 282, horizonPitchDeg: -0.49, horizonRollDeg: 2.31, tripodHeightM: 1.82, fieldRadiusM: 180 }
};
function getActivePanoCalib() {
  const sceneKey = String(cfg.region || "");
  return (cfg.photoFieldCalibs && cfg.photoFieldCalibs[sceneKey]) || DEFAULT_PANO_PRESETS[sceneKey] || cfg.photoFieldCalib || DEFAULT_PANO_PRESETS.photo_360;
}
function syncPanoUi() {
  renderer.setPhotoFieldCalibration?.(getActivePanoCalib());
}
syncPanoUi();
const panoCal = renderer.sky?.photoField?.calibrator;
if (panoCal) {
  panoCal.onCalibChange = (patch) => { updatePanoCalib(patch); if (settings?.activePage === "env") settings.render(); };
  panoCal.onStateChange = () => {
    const active = panoCal.mode !== "idle";
    if (active && !renderer.pilotCam.freeLookActive) {
      const eul = renderer.camera.rotation.clone().reorder("YXZ");
      renderer.pilotCam.freeYaw = eul.y; renderer.pilotCam.freePitch = eul.x;
    }
    renderer.pilotCam.freeLookActive = active;
    if (!active) renderer.pilotCam.seeded = false;
    if (panoCal.mode === "horizon4") heli.statusMsg = `Click Horizon Point ${panoCal.localRays.length + 1} of 4 (Drag to pan 360°)`;
    else if (panoCal.mode === "ground20") heli.statusMsg = "Click a ground spot ~20 ft (6m) ahead to set eye height";
    else if (panoCal.lastFitErrorDeg !== null) heli.statusMsg = `Horizon Leveled ✓ (Fit error: ${panoCal.lastFitErrorDeg}°)`;
    if (settings?.activePage === "env") settings.render();
  };
}
function updatePanoCalib(patch) {
  const sceneKey = String(cfg.region || "photo_360");
  cfg.photoFieldCalibs = cfg.photoFieldCalibs || {};
  const next = { ...getActivePanoCalib(), ...patch };
  cfg.photoFieldCalibs[sceneKey] = next;
  cfg.photoFieldCalib = next;
  syncPanoUi();
  saveConfig(cfg);
}
const modelSel = document.getElementById('modelSel');
const modelMenuUi = initModelFlyoutMenu(modelSel, () => cfg.canopyStyle, (nextCanopy) => {
  cfg.canopyStyle = nextCanopy;
  renderer.setCanopyStyle?.(cfg.canopyStyle);
  saveConfig(cfg);
});
renderer.setCanopyStyle?.(cfg.canopyStyle);

let liveWindMph = 12;
window.__liveWindStatus = 'Syncing...';
let activeRegion = cfg.region;

function applyRegionChange(nextRegion) {
  if (!nextRegion || nextRegion === activeRegion) return;
  activeRegion = nextRegion;
  cfg.region = activeRegion;
  heli.region = activeRegion;
  if (regionSel) regionSel.value = activeRegion;
  setTerrainRegion(activeRegion);
  renderer.setTerrainRegion(activeRegion);
  syncPanoUi();
  const pad = getLaunchPad(cfg);
  setLaunchPad(pad.x, pad.z, pad.heading);
  syncWeather(activeRegion);
resetFlight();
  syncRegionAssets(activeRegion);
  if (settings?.activePage === 'env') settings.render();
}

async function syncRegionAssets(regionId) {
  if (!isSatelliteRegion(regionId)) return;
  try {
    await loadSatelliteSite(regionId);
    if (activeRegion === regionId) {
      renderer.terrain.forceRefresh(heli.x, heli.z); renderer.sky?.refreshTerrainFeatures?.();
      if (heli.grounded && !flightStudio.replay.active) resetFlight();
      heli.statusMsg = '';
    }
  } catch (_) {
    if (activeRegion === regionId) {
    }
  }
}

async function syncWeather(regionId) {
  if (regionId === 'mars_jezero') {
    liveWindMph = 11.5;
    setWindDirectionDeg(90);
    window.__liveWindStatus = 'Jezero Crater, Mars • 11.5 mph @ 90°';
    if (wxBadge) wxBadge.textContent = window.__liveWindStatus;
    return;
  }
  const st = STATIONS[regionId] || STATIONS.gorge;
  window.__liveWindStatus = `${st.label} • Syncing...`;
  if (wxBadge) wxBadge.textContent = '80m Wind: Syncing...';
  try {
    const apiHost = 'https://open-meteo.com';
    const url = `${apiHost}?latitude=${st.lat}&longitude=${st.lon}&current=wind_speed_80m,wind_direction_80m&hourly=wind_speed_80m,wind_direction_80m&wind_speed_unit=mph&forecast_days=1`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    const hr = Math.min(new Date().getUTCHours(), (json.hourly?.wind_speed_80m?.length || 1) - 1);
    const spd = json.current?.wind_speed_80m ?? json.hourly?.wind_speed_80m?.[hr] ?? 12;
    const dir = json.current?.wind_direction_80m ?? json.hourly?.wind_direction_80m?.[hr] ?? 90;
    liveWindMph = Number(Number(spd).toFixed(1));
    const deg = Math.round(Number(dir));
    setWindDirectionDeg(deg);
    window.__liveWindStatus = `${st.label} • ${liveWindMph} mph @ ${deg}°`;
    if (wxBadge) wxBadge.textContent = window.__liveWindStatus;
    if (settings?.activePage === 'env') settings.render();
  } catch (_) {
    liveWindMph = 12;
    setWindDirectionDeg(90);
    window.__liveWindStatus = `${st.label} • 12.0 mph (Offline)`;
    if (wxBadge) wxBadge.textContent = window.__liveWindStatus;
  }
}

function updateHoldUi() {
  const isDlg = String(heli.heliModel || "").startsWith("dlg_");
  if (isDlg) {
    const needsThReset = !heli.hold && (heli.grounded || heli.crashed);
    holdBtn.textContent = heli.hold
      ? "Launch: Ready [Space]"
      : needsThReset
        ? "Reset: Flip TH [Space]"
        : "Crow Brake [Space]";
    holdBtn.classList.toggle("active-warn", heli.hold || needsThReset);
    const mobileLabel = heli.hold ? "Launch" : needsThReset ? "Reset TH" : "Crow";
    touchSticks?.setHoldActive(heli.hold, mobileLabel);
    return;
  }
  holdBtn.textContent = heli.hold ? (heli.bailout ? "Hold: Auto [Space]" : "Hold: Off [Space]") : "Hold [Space]";
  holdBtn.classList.toggle("active-warn", heli.hold);
  touchSticks?.setHoldActive(heli.hold, "Hold");
}

let crashResetAt = 0;

let prevState = null;
function resetFlight(exactAlign = false) {
  crashResetAt = 0;
  flightStudio.onReset();
  audio?.restart();
  heli.reset();
  prevState = null;
  const isDlg = String(heli.heliModel || "").startsWith("dlg_");
  if (isDlg) {
    resetDlgReady(heli);
  } else {
    heli.hold = false;
  }
  heli.bailout = false;
  heli.spoolRate = 28.0;
  heli.targetRpm = cfg.rpm;
  heli.rpm = heli.targetRpm;
  if (typeof input !== "undefined") {
    if (isDlg) {
      input.syncHoldBaselineOnly?.();
      input.syncBankSwitchNow?.();
    } else {
      input.syncSwitchesNow?.();
    } if (heli.grounded && heli.hold) { heli.rpm = 0; heli.spoolRate = 0.58; }
    if (input.syncBankSwitchNow?.()) {
      heli.targetRpm = cfg.rpm;
      heli.rpm = heli.targetRpm;
    }
  }
  renderer.resetCamera(heli);
  updateHoldUi();
}

function setLaunchPointHere() {
  const region = cfg.region || 'gorge';
  const nextX = Number(heli.x.toFixed(2));
  const nextZ = Number(heli.z.toFixed(2));
  const nextHeading = Number(heli.getHorizontalHeading().toFixed(4));
  cfg.launchPads = cfg.launchPads || {};
  cfg.launchPads[region] = { x: nextX, z: nextZ, heading: nextHeading };
  saveConfig(cfg);
  setLaunchPad(nextX, nextZ, nextHeading);
  renderer.terrain.forceRefresh(heli.x, heli.z); renderer.sky?.refreshTerrainFeatures?.();
  renderer.resetCamera(heli);
}

function setHold(next, bailout = true) {
  const val = Boolean(next);
  const isDlg = String(heli.heliModel || "").startsWith("dlg_");
  if (isDlg) {
    if (heli.hold === val) return;
    heli.hold = val;
    heli.bailout = false;
    if (val) {
      if (heli.grounded || heli.crashed) {
        resetDlgReady(heli);
        renderer.resetCamera?.(heli);
      } else {
        heli.statusMsg = "Crow / Flaperon Airbrake Deployed";
      }
    } else if (heli.grounded && !heli.crashed) {
      resetDlgLaunch(heli);
      renderer.resetCamera?.(heli);
    }
    updateHoldUi();
    return;
  }
  if (heli.hold !== val) {
    if (heli.hold && !val && heli.crashed) {
      resetFlight();
      return;
    }
    heli.hold = val;
    if (val) {
      heli.bailout = Boolean(bailout);
    } else {
      heli.spoolRate = heli.bailout ? 2.75 : 0.58;
      heli.bailout = false;
    }
    updateHoldUi();
  }
}

function syncAudioUi() {
  if (scaleSel) {
  scaleSel.value = cfg.scaleId;
  scaleSel.addEventListener('change', (e) => {
    const next = e.target.value;
    cfg.scaleId = next;
    saveConfig(cfg);
    audio.setScale(next);
    e.target.blur();
  });
}

if (audioSel) {
    audioSel.value = audio.mode;
    audioSel.classList.toggle('active-ok', audio.mode !== 'off');
  }
}

function toggleAudio() {
  cfg.audioMode = audio.cycleMode();
  saveConfig(cfg);
  syncAudioUi();
  if (settings?.activePage === 'audio') settings.render();
}

syncAudioUi();

const settings = new SettingsPanel(
  cfg,
  (updated) => {
    heli.applyConfig(updated);
    renderer.setZoom(updated.cameraZoom);
    renderer.setAutoZoom(updated.autoZoom);
    renderer.setThermalVisibility(updated.thermalVisibility);
    renderer.setPipEnabled(updated.opt1State === 'on');
    renderer.setCameraMode(updated.cameraMode);
    syncCamUi();
    renderer.setHeliScale(updated.heliScale);
    renderer.setLightingMode(updated.lightingMode);
    syncLightUi();
    renderer.setStereoMode(updated.stereoMode);
    renderer.setStereoIpd(updated.stereoIpdMm);
    renderer.setVrRenderScale(updated.vrRenderScale);
    vrCtrl.syncVrUi(renderer.vrRig?.isPresenting());
    audio.setSeaboardSnap(updated.seaboardSnap);

    if (updated.audioMode && updated.audioMode !== audio.mode) {
      if (updated.audioMode !== 'off') audio.ensureContext();
      audio.setMode(updated.audioMode);
      syncAudioUi();
    }
    if (updated.scaleId && updated.scaleId !== audio.scaleId) {
      audio.setScale(updated.scaleId);
      if (scaleSel) scaleSel.value = updated.scaleId;
    }

    if (updated.region !== activeRegion) {
      applyRegionChange(updated.region);
    }
  },
  {
    onSetLaunchHere: setLaunchPointHere,
    getPanoCalib: getActivePanoCalib,
    getPanoCalibrator: () => renderer.sky?.photoField?.calibrator,
    onUpdatePanoCalib: updatePanoCalib,
    onLoadPanorama: (f) => renderer.sky?.photoField?.loadUrl(URL.createObjectURL(f)),
    getPanoMarkersVisible: () => Boolean(renderer.sky?.photoField?.showMarkers),
    onTogglePanoMarkers: () => {
      const pf = renderer.sky?.photoField;
      if (pf) pf.setMarkersVisible(!pf.showMarkers);
    },
    onResetPanoCalib: () => {
      const sceneKey = String(cfg.region || "photo_360");
      if (cfg.photoFieldCalibs) delete cfg.photoFieldCalibs[sceneKey];
      delete cfg.photoFieldCalib;
      syncPanoUi();
      saveConfig(cfg);
    },
    onResetFlight: resetFlight,
    getTrackName: () => (audio.hasTrack ? audio.trackName.slice(0, 22) : 'None loaded'),
    onLoadTrack: (file) => {
      audio.loadAudioFile(file);
      cfg.scaleId = 'track_jam';
      if (scaleSel) scaleSel.value = 'track_jam';
      if (cfg.audioMode === 'off' || cfg.audioMode === 'rotor') {
        cfg.audioMode = 'music';
        audio.setMode('music');
      }
      saveConfig(cfg);
      syncAudioUi();
    }
  }
);

let mobileMenu = null;
const touchSticks = new TouchSticks({ onToggleHold: () => setHold(!heli.hold), onReset: resetFlight,
  onToggleCamera: toggleCameraMode,
  onToggleVr: () => vrCtrl.toggleVrOrStereo(),
  onOpenMenu: () => mobileMenu?.open() });
touchSticks.setSensitivity(cfg.touchSensitivity || 1.0);
touchSticks.setExpo((cfg.touchExpo ?? 78) / 100);
touchSticks.setTiltMaxDeg(cfg.touchTiltDeg ?? 28);
mobileMenu = new MobileMenu(cfg, { onSensitivityChange: (v) => touchSticks.setSensitivity(v), onExpoChange: (v) => touchSticks.setExpo(v), onTiltModeChange: (en) => touchSticks.setTiltMode(en), onTiltDegChange: (deg) => touchSticks.setTiltMaxDeg(deg), onOpenAdvanced: () => settings.toggle(), onOpenHelp: () => toggleHelp(true) });
const input = new Mode2Input(cfg, {
  onTxStatus: (txt) => { txStatus.textContent = txt; },
  onToggleHold: () => setHold(!heli.hold),
  onSetHold: (v, b) => setHold(v, b),
  onReset: (exactAlign = false) => resetFlight(exactAlign),
  onToggleAudio: toggleAudio,
  onToggleDrawer: () => settings.toggle(),
  onToggleCamera: toggleCameraMode,
  onCycleLighting: cycleLightingMode,
  onToggleHelp: () => toggleHelp(),
  onToggleRecord: () => recorder.toggle(heli, cfg),
  onSetOpt1: (isOn) => {
    cfg.opt1State = isOn ? 'on' : 'off';
    saveConfig(cfg);
    renderer.setPipEnabled(isOn);
    if (settings?.activePage === 'heli' || settings?.activePage === 'radio') settings.render();
  },
  onToggleOpt1: () => {
    const nextOn = cfg.opt1State !== 'on';
    cfg.opt1State = nextOn ? 'on' : 'off';
    saveConfig(cfg);
    renderer.setPipEnabled(nextOn);
    if (settings?.activePage === 'heli' || settings?.activePage === 'radio') settings.render();
  },
  onSetBank: (rpm, slotIndex = 1) => {
    if (String(cfg.heliModel || "").startsWith("dlg_")) {
      const DLG_CAMBERS = [
        { deg: -2.0, label: "Speed / Reflex (-2.0°)" },
        { deg: 0.0, label: "Cruise (0.0°)" },
        { deg: 2.8, label: "Thermal (+2.8°)" }
      ];
      const pick = DLG_CAMBERS[slotIndex] || DLG_CAMBERS[1];
      heli.dlgCamberPresetDeg = pick.deg;
      heli.statusMsg = "DLG Camber: " + pick.label;
      return;
    }
    cfg.rpm = rpm;
    saveConfig(cfg);
    heli.setTargetRpm(rpm);
    if (settings?.activePage === 'heli') settings.render();
  }
});

holdBtn.addEventListener('click', () => setHold(!heli.hold));
if (audioSel) {
  audioSel.value = audio.mode;
  audioSel.addEventListener('change', (e) => {
    const next = e.target.value;
    if (next !== 'off') audio.ensureContext();
    cfg.audioMode = audio.setMode(next);
    saveConfig(cfg);
    syncAudioUi();
    if (settings?.activePage === 'audio') settings.render();
    e.target.blur();
  });
}
document.getElementById('resetBtn').addEventListener('click', resetFlight);
if (modelSel) {
  modelSel.value = cfg.heliModel || 'pro700';
  modelMenuUi.sync();
  modelSel.addEventListener('change', (e) => {
    const next = e.target.value;
    const prev = cfg.heliModel; cfg.heliModel = next; heli.applyConfig(cfg); heli.tailStrike = false; heli.tailStrikeGrace = 0;
    if (!input.syncBankSwitchNow()) {
      const is580N = next === "pro580" || next === "pro580_nitro";
      const was580 = prev === "pro580" || prev === "pro580_nitro";
      if (next === "qs1") { cfg.rpm = 5100; heli.setTargetRpm(cfg.rpm); }
      else if (is580N && !was580) { cfg.rpm = 2550; heli.setTargetRpm(cfg.rpm); }
      else if (!is580N && (was580 || prev === "qs1")) { cfg.rpm = 2150; heli.setTargetRpm(cfg.rpm); }
    }
    saveConfig(cfg);
    renderer.setHeliModel(next);
    if (String(next).startsWith("dlg_")) { resetDlgReady(heli); updateHoldUi(); renderer.resetCamera(heli); }
    modelMenuUi?.sync();
    e.target.blur();
  });
}

if (regionSel) {
  regionSel.value = cfg.region;
  regionSel.addEventListener('change', (e) => {
    const next = e.target.value;
    cfg.region = next;
    saveConfig(cfg);
    applyRegionChange(next);
    e.target.blur();
  });
}

const onViewportChange = () => { renderer.resize(); setTimeout(() => renderer.resize(), 180); };
window.addEventListener('resize', onViewportChange);
window.addEventListener('orientationchange', onViewportChange);
window.visualViewport?.addEventListener('resize', onViewportChange);
resetFlight();
syncWeather(activeRegion);
syncRegionAssets(activeRegion);

const FIXED_DT = 1 / 240;
let accumulator = 0;
let lastTime = performance.now();

function frame(now) {
  const frameDt = Math.min(0.05, Math.max(0.0005, (now - lastTime) / 1000));
  lastTime = now;
  accumulator = Math.min(FIXED_DT * 12, accumulator + frameDt);

  const hasPad = Boolean(input.getActiveGamepad());
  if (hasPad && !input._initialPadSynced) { input._initialPadSynced = true; input.syncSwitchesNow(); if (heli.grounded && heli.hold) { heli.rpm = 0; heli.spoolRate = 0.58; } }
  const useTouch = !hasPad && touchSticks.isActive();
  const rawSticks = useTouch ? touchSticks.getSticks() : input.poll(frameDt);
  const sticks = piroDemo.step(frameDt, heli, cfg, rawSticks);
  touchSticks.setHidden(hasPad);
  settings.pollMonitor();
  const windMph = cfg.windMode === 'live' ? liveWindMph : Number(cfg.windMode);

  let activeSticks = sticks;
  if (!prevState) {
    prevState = { x: heli.x, y: heli.y, z: heli.z, q: Array.of(heli.q[0], heli.q[1], heli.q[2], heli.q[3]) };
  }
  while (accumulator >= FIXED_DT) {
    prevState.x = heli.x;
    prevState.y = heli.y;
    prevState.z = heli.z;
    prevState.q = Array.of(heli.q[0], heli.q[1], heli.q[2], heli.q[3]);
    if (flightStudio.replay.active) {
      const repSticks = flightStudio.replay.step(heli);
      if (repSticks) activeSticks = repSticks;
    } else {
      heli.step(FIXED_DT, sticks, windMph);
    }
    recorder.recordStep(FIXED_DT, sticks, heli, windMph);
    if ((cfg.heliModel === "osprey" || cfg.heliModel === "osprey_swifts") && !heli.grounded && !heli.crashed && heli.upright && heli.hold) {
      const nose = Q.rotateVec(heli.q, Array.of(1, 0, 0));
      const diveFactor = Math.max(0, Math.min(1, (-nose[1] - 0.70) / 0.28));
      if (diveFactor > 0 && heli.airspeed < 44.7) {
        const headroom = Math.max(0, 1 - heli.airspeed / 44.7);
        const boost = diveFactor * headroom * 26.0 * FIXED_DT;
        heli.vx += nose[0] * boost;
        heli.vy += nose[1] * boost;
        heli.vz += nose[2] * boost;
      }
    }
    accumulator -= FIXED_DT;
  }

  if (heli.crashed) {
    if (!crashResetAt) {
      crashResetAt = now + 2000;
      audio?.restart();
    }
    else if (now >= crashResetAt) resetFlight();
  } else {
    crashResetAt = 0;
  }

  const interpAlpha = Math.max(0, Math.min(1, accumulator / FIXED_DT));
  const pQ = prevState?.q || heli.q;
  const dotQ = pQ[0] * heli.q[0] + pQ[1] * heli.q[1] + pQ[2] * heli.q[2] + pQ[3] * heli.q[3];
  const sSign = dotQ < 0 ? -1 : 1;
  const renderQ = Q.norm(Array.of(
    pQ[0] + (heli.q[0] * sSign - pQ[0]) * interpAlpha,
    pQ[1] + (heli.q[1] * sSign - pQ[1]) * interpAlpha,
    pQ[2] + (heli.q[2] * sSign - pQ[2]) * interpAlpha,
    pQ[3] + (heli.q[3] * sSign - pQ[3]) * interpAlpha
  ));
  const renderHeli = Object.create(heli);
  renderHeli.x = (prevState?.x ?? heli.x) + (heli.x - (prevState?.x ?? heli.x)) * interpAlpha;
  renderHeli.y = (prevState?.y ?? heli.y) + (heli.y - (prevState?.y ?? heli.y)) * interpAlpha;
  renderHeli.z = (prevState?.z ?? heli.z) + (heli.z - (prevState?.z ?? heli.z)) * interpAlpha;
  renderHeli.q = renderQ;
  renderer.render(renderHeli, windMph, frameDt, activeSticks);
  audio.sync(renderHeli, activeSticks, flightStudio.replay.active && flightStudio.replay.paused);
  if (recorder.active || flightStudio.replay.active) flightStudio.syncUi();
  hud.update(heli);
  
}

initWelcomePigeon();
const welcomeOverlay = document.getElementById('welcomeOverlay');
if (welcomeOverlay) {
  const dismissWelcome = () => {
    welcomeOverlay.classList.add('hidden');
    if (touchSticks.isActive()) {
      window.scrollTo(0, 60);
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    if (cfg.audioMode !== 'off') audio.ensureContext();
  };
  welcomeOverlay.addEventListener('click', dismissWelcome);
  document.getElementById('welcomeEnterBtn')?.addEventListener('click', dismissWelcome);
  window.addEventListener('keydown', dismissWelcome, { once: true });
}

const helpModal = document.getElementById('helpModal');
const helpBtn = document.getElementById('helpBtn');
const closeHelpBtn = document.getElementById('closeHelpBtn');
function toggleHelp(force) {
  if (!helpModal) return;
  const show = typeof force === 'boolean' ? force : helpModal.classList.contains('hidden');
  helpModal.classList.toggle('hidden', !show);
}
helpBtn?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  toggleHelp();
  helpBtn.blur();
});
closeHelpBtn?.addEventListener('click', () => toggleHelp(false));
helpModal?.addEventListener('click', (e) => { if (e.target === helpModal) toggleHelp(false); });
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && helpModal && !helpModal.classList.contains('hidden')) toggleHelp(false);
});

renderer.setAnimationLoop(frame);
