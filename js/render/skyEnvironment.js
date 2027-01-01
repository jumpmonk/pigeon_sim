import * as THREE from 'three';
import { JellyfishField } from './jellyfishField.js';
import { MarsVolcanism } from './marsVolcanism.js';
import { MarsPlanets } from './marsPlanets.js';
import { MarsExplorers } from './marsExplorers.js';
import { MarsFeatures } from './marsFeatures.js';
import { EverestSnow } from './everestSnow.js';
import { EverestGoats } from './everestGoats.js';
import { CloudLayer } from './cloudLayer.js';
import { DesertThermals } from './desertThermals.js';
import { ChmcTallGrass } from './chmcTallGrass.js';
import { PhotoField360, PANORAMA_URLS } from './photoField360.js';
import { SpotlightNightRig } from './spotlightNight.js';
import { setThermalLighting } from '../physics/thermals.js';

function createSkyShaderMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#1e4fa3') }, uUpper: { value: new THREE.Color('#3b7dd8') },
      uMid: { value: new THREE.Color('#6ba8ec') }, uHorizon: { value: new THREE.Color('#b9daf8') },
      uGround: { value: new THREE.Color('#64748b') }
    },
    vertexShader: `varying vec3 vWorldDir; void main() { vWorldDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uZenith; uniform vec3 uUpper; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uGround;
      varying vec3 vWorldDir;
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() {
        float h = normalize(vWorldDir).y;
        vec3 col = h >= 0.0
          ? mix(mix(mix(uHorizon, uMid, smoothstep(0.0, 0.14, h)), uUpper, smoothstep(0.10, 0.48, h)), uZenith, smoothstep(0.42, 1.0, h))
          : mix(uHorizon, uGround, smoothstep(0.0, -0.22, h));
        gl_FragColor = vec4(clamp(col + (ign(gl_FragCoord.xy) - 0.5) * (0.85 / 255.0), 0.0, 1.0), 1.0);
      }`
  });
}

function createSunTexture(isMars = false) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 10, 128, 128, 126);
  if (isMars) {
    grad.addColorStop(0.0, 'rgba(240,248,255,1)');
    grad.addColorStop(0.18, 'rgba(186,218,245,0.85)');
    grad.addColorStop(0.48, 'rgba(148,184,218,0.28)');
    grad.addColorStop(1.0, 'rgba(148,184,218,0)');
  } else {
    grad.addColorStop(0.0, 'rgba(255,253,240,1)');
    grad.addColorStop(0.16, 'rgba(254,243,199,0.94)');
    grad.addColorStop(0.42, 'rgba(253,224,71,0.3)');
    grad.addColorStop(1.0, 'rgba(253,224,71,0)');
  }
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SkyEnvironment {
  constructor(scene) {
    this.scene = scene;
    this.mode = 'day';
    this.region = 'gorge';
    this.elapsed = 0;

    this.skyMat = createSkyShaderMaterial();
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(9000, 64, 48), this.skyMat);
    scene.add(this.skyDome);

    this.earthSunTex = createSunTexture(false);
    this.marsSunTex = createSunTexture(true);
    this.sunMat = new THREE.SpriteMaterial({
      map: this.earthSunTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false
    });
    this.sunSprite = new THREE.Sprite(this.sunMat);
    this.sunSprite.scale.set(1450, 1450, 1);
    this.sunSprite.renderOrder = -1;
    scene.add(this.sunSprite);

    this.cloudLayer = new CloudLayer(scene);
    this.jellyField = new JellyfishField(scene);
    this.marsVolcano = new MarsVolcanism(scene);
    this.marsPlanets = new MarsPlanets(scene);
    this.marsExplorers = new MarsExplorers(scene);
    this.marsFeatures = new MarsFeatures(scene);
    this.everestSnow = new EverestSnow(scene);
    this.everestGoats = new EverestGoats(scene);
    this.desertThermals = new DesertThermals(scene);
    this.chmcGrass = new ChmcTallGrass(scene);
    this.photoField = new PhotoField360(scene);
    this.spotlightRig = new SpotlightNightRig(scene);
  }

  refreshTerrainFeatures() {
    if (this.region === 'chmc') this.chmcGrass?.reseedHeights();
    this.spotlightRig?.repositionFromPad();
    if (this.region === 'mars_jezero') {
      this.marsVolcano.repositionTerrain();
      this.marsFeatures.repositionTerrain();
    }
  }

  setRegion(region, hemiLight, sunLight) {
    this.region = region || 'gorge';
    this.cloudLayer.setRegion(this.region);
    this.setMode(this.mode, hemiLight, sunLight);
  }

  setMode(mode, hemiLight, sunLight) {
    if (sunLight) this.lastSunLight = sunLight;
    const cleanMode = mode === 'spotlight' ? 'spotlight' : mode === 'night' ? 'night' : 'day';
    const isDay = cleanMode === 'day';
    const isSpotlight = cleanMode === 'spotlight';
    this.mode = cleanMode;
    if (this.spotlightRig) this.spotlightRig.isPanoScene = (this.region === 'photo_360' || this.region === 'photo_autumn_field' || this.region === 'photo_ingwe_beach' || this.region === 'photo_alps_field');
    this.spotlightRig?.setVisible(isSpotlight);

    const isTrench = this.region === 'mariana_trench';
    const isMars = this.region === 'mars_jezero';
    this.marsVolcano.setVisible(isMars);
    this.marsPlanets.setVisible(isMars);
    this.marsFeatures.setVisible(isMars);
    this.marsExplorers.setVisible(false);
    this.everestSnow.setVisible(this.region === 'everest');
    this.everestGoats.setVisible(this.region === 'everest');
    setThermalLighting(this.mode);
    this.desertThermals.setVisible(this.region === 'gorge' || this.region === 'monument_valley' || this.isDlgActive);
    const isP360 = (this.region === 'photo_360' || this.region === 'photo_autumn_field' || this.region === 'photo_ingwe_beach' || this.region === 'photo_alps_field');
    this.chmcGrass.setVisible(this.region === 'chmc');
    if (isP360 && PANORAMA_URLS[this.region]) this.photoField.loadUrl(PANORAMA_URLS[this.region]);
    this.photoField.setVisible(isP360);
    this.photoField.setLightingMode?.(cleanMode);
    this.skyDome.visible = !isP360;
    this.sunMat.map = isMars ? this.marsSunTex : this.earthSunTex;
    this.sunMat.needsUpdate = true;
    const u = this.skyMat.uniforms;

    if (isTrench && !isSpotlight) {
      u.uZenith.value.set(isDay ? '#0a3a5c' : '#041829'); u.uUpper.value.set(isDay ? '#062640' : '#03111f');
      u.uMid.value.set(isDay ? '#04182b' : '#020b14'); u.uHorizon.value.set(isDay ? '#03111f' : '#01070d');
      u.uGround.value.set('#010408');
      this.scene.background = new THREE.Color(isDay ? '#03111f' : '#01070d');
      this.scene.fog = new THREE.FogExp2(isDay ? '#031324' : '#010811', 0.0022);
      hemiLight.color.set(isDay ? '#38bdf8' : '#1d4ed8'); hemiLight.groundColor.set('#09131f'); hemiLight.intensity = isDay ? 1.25 : 0.85;
      sunLight.color.set(isDay ? '#7dd3fc' : '#3b82f6'); sunLight.intensity = isDay ? 1.65 : 0.95;
      this.sunSprite.visible = false; this.cloudLayer.setVisible(false); this.jellyField.setVisible(true);
      return;
    }

    this.jellyField.setVisible(isTrench);
    if (isMars && !isSpotlight) {
      u.uZenith.value.set(isDay ? '#78472e' : '#1a0e09'); u.uUpper.value.set(isDay ? '#9a5e3c' : '#26150e');
      u.uMid.value.set(isDay ? '#b87a52' : '#331d13'); u.uHorizon.value.set(isDay ? '#d49a70' : '#422518');
      u.uGround.value.set('#5c341e');
      this.scene.background = new THREE.Color(isDay ? '#c6885c' : '#24140d');
      this.scene.fog = new THREE.FogExp2(isDay ? '#c6885c' : '#24140d', isDay ? 0.00052 : 0.0022);
      hemiLight.color.set(isDay ? '#f3c198' : '#7c4d34'); hemiLight.groundColor.set('#59321d'); hemiLight.intensity = isDay ? 1.45 : 0.88;
      sunLight.color.set(isDay ? '#ffe8d8' : '#9a6b52'); sunLight.intensity = isDay ? 2.55 : 1.1;
      this.sunSprite.visible = isDay; this.cloudLayer.setVisible(false);
      return;
    }

    const isChmcDay = isDay && this.region === 'chmc';
    u.uZenith.value.set(isChmcDay ? '#5ea8f5' : isDay ? '#1e4fa3' : '#070a10');
    u.uUpper.value.set(isChmcDay ? '#74b8fa' : isDay ? '#3b7dd8' : '#0a0e16');
    u.uMid.value.set(isChmcDay ? '#94cbff' : isDay ? '#6ba8ec' : '#0e1522');
    u.uHorizon.value.set(isChmcDay ? '#bce0ff' : isDay ? '#b9daf8' : '#162030');
    u.uGround.value.set(isDay ? '#64748b' : '#090c12');
    this.scene.background = new THREE.Color(isChmcDay ? '#bce0ff' : isDay ? '#b9daf8' : '#0c1017');
    const dayFog = (this.region === 'everest' || this.region === 'chmc') ? 0.00009 : this.region === 'gorge' ? 0.00014 : 0.00035;
    this.scene.fog = new THREE.FogExp2(isDay ? '#c7e2fa' : '#0c1017', isDay ? dayFog : 0.0020);

    if (isSpotlight) {
      u.uZenith.value.set('#020408'); u.uUpper.value.set('#03060c');
      u.uMid.value.set('#050a14'); u.uHorizon.value.set('#08101e');
      u.uGround.value.set('#020306');
      this.scene.background = new THREE.Color('#03060c');
      this.scene.fog = new THREE.FogExp2('#040811', 0.0026);
      hemiLight.color.set('#0f172a'); hemiLight.groundColor.set('#020408'); hemiLight.intensity = 0.045;
      sunLight.intensity = 0.0;
    } else {
      hemiLight.color.set(isDay ? '#e0f2fe' : '#8cb4d8'); hemiLight.groundColor.set(isDay ? '#6b5b45' : '#2c241d'); hemiLight.intensity = isDay ? 1.48 : 1.05;
      sunLight.color.set(isDay ? '#fffbeb' : '#fff3e0'); sunLight.intensity = isDay ? 2.75 : 2.0;
    }
    this.sunSprite.visible = isDay;
    this.cloudLayer.setVisible(isDay && !isP360, this.region === 'chmc' ? 0.50 : this.region === 'sahel' ? 0.70 : 1.0);
    if (isP360) { this.scene.fog = null; this.sunSprite.visible = false; }
  }

  updateCameraFade(camPos, heliY = null) {
    this.cloudLayer.updateCameraFade(camPos, heliY);
    if (camPos) {
      this.skyDome.position.copy(camPos);
      if (this.sunSprite.visible) this.sunSprite.position.set(camPos.x + 2800, camPos.y + 3400, camPos.z + 4800);
    }
  }

  update(pilotX, pilotZ, windMph, dt, heli = null) {
    const heliX = heli?.x ?? pilotX, heliZ = heli?.z ?? pilotZ;
    this.elapsed += dt;
    this.skyDome.position.set(pilotX, 0, pilotZ);
    this.sunSprite.position.set(pilotX + 2800, 3400, pilotZ + 4800);
    this.jellyField.update(heliX, heliZ, windMph, this.elapsed, dt, heli);
    this.marsVolcano.update(windMph, dt);
    this.marsPlanets.update(pilotX, pilotZ, dt);
    this.marsFeatures.update(pilotX, pilotZ, windMph, dt);
    this.everestSnow.update(pilotX, pilotZ, windMph, dt);
    this.everestGoats.update(heliX, heliZ, dt);
    const nextDlg = String(heli?.heliModel || '').startsWith('dlg_15m');
    if (nextDlg !== this.isDlgActive) { this.isDlgActive = nextDlg; this.desertThermals.setVisible(this.region === 'gorge' || this.region === 'monument_valley' || this.isDlgActive); }
    this.desertThermals.update(heliX, heliZ, dt);
    this.chmcGrass.update(windMph, dt, heli);
    this.photoField.update({ x: pilotX, y: this.pilotY || 1.45, z: pilotZ }, this.padState, dt);
    if ((this.region === 'photo_360' || this.region === 'photo_autumn_field' || this.region === 'photo_ingwe_beach' || this.region === 'photo_alps_field') && this.lastSunLight) {
      this.lastSunLight.position.copy(this.photoField.sunVector);
      if (this.mode === 'spotlight') {
        this.lastSunLight.intensity = 0.0;
      } else if (this.mode === 'night') {
        this.lastSunLight.color.set('#93c5fd');
        this.lastSunLight.intensity = 0.85;
      } else {
        const isLow = window.__pigeonPanoSun?.isLowSun;
        this.lastSunLight.color.set(isLow ? '#ffcf87' : '#fffbeb');
        this.lastSunLight.intensity = isLow ? 2.45 : 2.85;
      }
    }
    this.spotlightRig.update(heli, dt);
    this.cloudLayer.update(pilotX, pilotZ, windMph, dt);
  }
}
