import { loadConfig, saveConfig, getLaunchPad } from './core/config.js';
import { setTerrainRegion } from './core/math.js';
import { setLaunchPad } from './core/launchPad.js';
import { HeliPhysics } from './physics/heliPhysics.js';
import { ThreeRenderer } from './render/threeRenderer.js';
import { Mode2Input } from './input/mode2Input.js';
import { AudioEngine } from './audio/audioEngine.js';
import { HudController } from './ui/hud.js';
import { SettingsPanel } from './ui/settingsPanel.js';

const STATIONS = {
  gorge: { label: 'Windy Flats, OR/WA', lat: 45.76, lon: -120.73 },
  sahel: { label: 'Bandiagara, Mali', lat: 14.41, lon: -3.59 }
};

const cfg = loadConfig();
setTerrainRegion(cfg.region);
const initialPad = getLaunchPad(cfg);
setLaunchPad(initialPad.x, initialPad.z, initialPad.heading);

const heli = new HeliPhysics();
heli.applyConfig(cfg);

const renderer = new ThreeRenderer(document.getElementById('glCanvas'));
renderer.setZoom(cfg.cameraZoom);
renderer.setHeliModel(cfg.heliModel);
renderer.setHeliScale(cfg.heliScale);
renderer.setLightingMode(cfg.lightingMode);

const audio = new AudioEngine();
audio.setSeaboardSnap(cfg.seaboardSnap);
audio.setMode(cfg.audioMode);
const savedScale = cfg.scaleId && cfg.scaleId !== 'track_jam' ? cfg.scaleId : 'monk_everything';
cfg.scaleId = savedScale;
audio.setScale(savedScale);

const hud = new HudController();

const holdBtn = document.getElementById('holdBtn');
const audioBtn = document.getElementById('audioBtn');
const wxBadge = document.getElementById('wxBadge');
const txStatus = document.getElementById('txStatus');

let liveWindMph = 12;
let activeRegion = cfg.region;

async function syncWeather(regionId) {
  const st = STATIONS[regionId] || STATIONS.gorge;
  wxBadge.textContent = '80m Wind: Syncing...';
  try {
    const apiHost = ['https:/', 'https://open-meteo.com', 'v1', 'forecast'].join('/');
    const url = `${apiHost}?latitude=${st.lat}&longitude=${st.lon}&hourly=wind_speed_80m,wind_direction_80m&wind_speed_unit=mph&forecast_days=1`;
    const res = await fetch(url);
    const json = await res.json();
    const hr = Math.min(new Date().getUTCHours(), (json.hourly?.wind_speed_80m?.length || 1) - 1);
    liveWindMph = Number((json.hourly?.wind_speed_80m?.[hr] ?? 12).toFixed(1));
    const deg = Math.round(json.hourly?.wind_direction_80m?.[hr] ?? 90);
    wxBadge.textContent = `${st.label} • ${liveWindMph} mph @ ${deg}°`;
  } catch (_) {
    liveWindMph = 12;
    wxBadge.textContent = `${st.label} • 12.0 mph (Offline)`;
  }
}

function updateHoldUi() {
  holdBtn.textContent = heli.hold ? 'Throttle Hold: ON [Space]' : 'Throttle Hold: OFF [Space]';
  holdBtn.classList.toggle('active-warn', heli.hold);
}

function resetFlight() {
  heli.reset();
  renderer.resetCamera(heli);
  updateHoldUi();
}

function setLaunchPointHere() {
  const region = cfg.region === 'sahel' ? 'sahel' : 'gorge';
  const nextX = Number(heli.x.toFixed(2));
  const nextZ = Number(heli.z.toFixed(2));
  const nextHeading = Number(heli.getHorizontalHeading().toFixed(4));
  cfg.launchPads = cfg.launchPads || {};
  cfg.launchPads[region] = { x: nextX, z: nextZ, heading: nextHeading };
  saveConfig(cfg);
  setLaunchPad(nextX, nextZ, nextHeading);
  renderer.terrain.update(heli.x, heli.z);
  renderer.resetCamera(heli);
  const hdgDeg = Math.round(((nextHeading * 180 / Math.PI) % 360 + 360) % 360);
  heli.statusMsg = `LAUNCH PAD SET (${nextX.toFixed(1)}m, ${nextZ.toFixed(1)}m @ ${hdgDeg}°)`;
}

function setHold(next) {
  const val = Boolean(next);
  if (heli.hold !== val) {
    if (heli.hold && !val && heli.crashed) {
      resetFlight();
      return;
    }
    heli.hold = val;
    updateHoldUi();
  }
}

function syncAudioBtn() {
  const labels = {
    off: 'Audio: Off [M]',
    rotor: 'Audio: Rotor Only [M]',
    music: 'Audio: Music Only [M]',
    all: 'Audio: Music + Rotor [M]'
  };
  audioBtn.textContent = labels[audio.mode] || 'Audio: Off [M]';
  audioBtn.classList.toggle('active-ok', audio.mode !== 'off');
}

function toggleAudio() {
  cfg.audioMode = audio.cycleMode();
  saveConfig(cfg);
  syncAudioBtn();
  if (settings?.activePage === 'audio') settings.render();
}

syncAudioBtn();

const settings = new SettingsPanel(
  cfg,
  (updated) => {
    heli.applyConfig(updated);
    renderer.setZoom(updated.cameraZoom);
    renderer.setHeliModel(updated.heliModel);
    renderer.setHeliScale(updated.heliScale);
    renderer.setLightingMode(updated.lightingMode);
    audio.setSeaboardSnap(updated.seaboardSnap);

    if (updated.audioMode && updated.audioMode !== audio.mode) {
      if (updated.audioMode !== 'off') audio.ensureContext();
      audio.setMode(updated.audioMode);
      syncAudioBtn();
    }
    if (updated.scaleId && updated.scaleId !== audio.scaleId) {
      audio.setScale(updated.scaleId);
    }

    if (updated.region !== activeRegion) {
      activeRegion = updated.region;
      setTerrainRegion(activeRegion);
      const pad = getLaunchPad(updated);
      setLaunchPad(pad.x, pad.z, pad.heading);
      syncWeather(activeRegion);
      resetFlight();
    }
  },
  {
    onSetLaunchHere: setLaunchPointHere,
    getTrackName: () => (audio.hasTrack ? audio.trackName.slice(0, 22) : 'None loaded'),
    onLoadTrack: (file) => {
      audio.loadAudioFile(file);
      cfg.scaleId = 'track_jam';
      if (cfg.audioMode === 'off' || cfg.audioMode === 'rotor') {
        cfg.audioMode = 'music';
        audio.setMode('music');
      }
      saveConfig(cfg);
      syncAudioBtn();
    }
  }
);

const input = new Mode2Input(cfg, {
  onTxStatus: (txt) => { txStatus.textContent = txt; },
  onToggleHold: () => setHold(!heli.hold),
  onSetHold: (v) => setHold(v),
  onReset: resetFlight,
  onToggleAudio: toggleAudio,
  onToggleDrawer: () => settings.toggle(),
  onSetBank: (rpm) => heli.setTargetRpm(rpm)
});

holdBtn.addEventListener('click', () => setHold(!heli.hold));
audioBtn.addEventListener('click', toggleAudio);
document.getElementById('resetBtn').addEventListener('click', resetFlight);

window.addEventListener('resize', () => renderer.resize());
resetFlight();
syncWeather(activeRegion);

const FIXED_DT = 1 / 240;
let accumulator = 0;
let lastTime = performance.now();

function frame(now) {
  const frameDt = Math.min(0.05, Math.max(0.0005, (now - lastTime) / 1000));
  lastTime = now;
  accumulator += frameDt;

  const sticks = input.poll(frameDt);
  settings.pollMonitor();
  const windMph = cfg.windMode === 'live' ? liveWindMph : Number(cfg.windMode);

  while (accumulator >= FIXED_DT) {
    heli.step(FIXED_DT, sticks, windMph);
    accumulator -= FIXED_DT;
  }

  audio.sync(heli, sticks);
  renderer.render(heli, windMph, frameDt);
  hud.update(heli);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
