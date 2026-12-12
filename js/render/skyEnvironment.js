import * as THREE from 'three';
import { JellyfishField } from './jellyfishField.js';
import { MarsVolcanism } from './marsVolcanism.js';
import { MarsPlanets } from './marsPlanets.js';
import { MarsExplorers } from './marsExplorers.js';
import { EverestSnow } from './everestSnow.js';

function createSkyShaderMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#1e4fa3') },
      uUpper: { value: new THREE.Color('#3b7dd8') },
      uMid: { value: new THREE.Color('#6ba8ec') },
      uHorizon: { value: new THREE.Color('#b9daf8') },
      uGround: { value: new THREE.Color('#64748b') }
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uUpper;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vWorldDir;
      float ign(vec2 p) {
        return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
      }
      void main() {
        float h = normalize(vWorldDir).y;
        vec3 col = h >= 0.0
          ? mix(mix(mix(uHorizon, uMid, smoothstep(0.0, 0.14, h)), uUpper, smoothstep(0.10, 0.48, h)), uZenith, smoothstep(0.42, 1.0, h))
          : mix(uHorizon, uGround, smoothstep(0.0, -0.22, h));
        float dither = (ign(gl_FragCoord.xy) - 0.5) * (0.85 / 255.0);
        gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
      }
    `
  });
}

function createRadialTexture(stops) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 12, 128, 128, 126);
  stops.forEach(([offset, color]) => grad.addColorStop(offset, color));
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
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
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(13000, 64, 48), this.skyMat);
    scene.add(this.skyDome);

    const sunTex = createRadialTexture([
      [0.0, 'rgba(255,253,240,1)'], [0.16, 'rgba(254,243,199,0.94)'],
      [0.42, 'rgba(253,224,71,0.3)'], [1.0, 'rgba(253,224,71,0)']
    ]);
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sunTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    }));
    this.sunSprite.scale.set(95, 95, 1);
    scene.add(this.sunSprite);

    this.cloudGroup = new THREE.Group();
    scene.add(this.cloudGroup);
    this.clouds = [];
    const puffTex = createRadialTexture([
      [0.0, 'rgba(255,255,255,0.92)'], [0.55, 'rgba(241,245,249,0.58)'],
      [0.85, 'rgba(226,232,240,0.16)'], [1.0, 'rgba(226,232,240,0)']
    ]);
    const puffMat = new THREE.SpriteMaterial({ map: puffTex, transparent: true, opacity: 0.85, depthWrite: false, fog: true });

    for (let i = 0; i < 32; i++) {
      const cluster = new THREE.Group();
      const baseX = (Math.random() - 0.5) * 760;
      const baseZ = (Math.random() - 0.5) * 760;
      cluster.position.set(baseX, 55 + Math.random() * 60, baseZ);
      const puffs = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p < puffs; p++) {
        const sp = new THREE.Sprite(puffMat);
        const w = 36 + Math.random() * 44;
        sp.scale.set(w, w * (0.45 + Math.random() * 0.18), 1);
        sp.position.set((p - puffs * 0.5) * 18 + (Math.random() - 0.5) * 10, (Math.random() - 0.3) * 6, (Math.random() - 0.5) * 12);
        cluster.add(sp);
      }
      this.cloudGroup.add(cluster);
      this.clouds.push({ group: cluster, offsetX: baseX, offsetZ: baseZ, speedFactor: 0.7 + Math.random() * 0.6 });
    }

    this.jellyField = new JellyfishField(scene);
    this.marsVolcano = new MarsVolcanism(scene);
    this.marsPlanets = new MarsPlanets(scene);
    this.marsExplorers = new MarsExplorers(scene);
    this.everestSnow = new EverestSnow(scene);
  }

  setRegion(region, hemiLight, sunLight) {
    this.region = region || 'gorge';
    this.setMode(this.mode, hemiLight, sunLight);
  }

  setMode(mode, hemiLight, sunLight) {
    const isDay = (mode === 'night' ? 'night' : 'day') === 'day';
    this.mode = isDay ? 'day' : 'night';
    const isTrench = this.region === 'mariana_trench';
    const isMars = this.region === 'mars_jezero';
    this.marsVolcano.setVisible(isMars);
    this.marsPlanets.setVisible(isMars);
    this.marsExplorers.setVisible(isMars);
    this.everestSnow.setVisible(this.region === 'everest');
    const u = this.skyMat.uniforms;

    if (isTrench) {
      u.uZenith.value.set(isDay ? '#0a3a5c' : '#041829');
      u.uUpper.value.set(isDay ? '#062640' : '#03111f');
      u.uMid.value.set(isDay ? '#04182b' : '#020b14');
      u.uHorizon.value.set(isDay ? '#03111f' : '#01070d');
      u.uGround.value.set('#010408');
      this.scene.background = new THREE.Color(isDay ? '#03111f' : '#01070d');
      this.scene.fog = new THREE.FogExp2(isDay ? '#031324' : '#010811', 0.0022);
      hemiLight.color.set(isDay ? '#38bdf8' : '#1d4ed8');
      hemiLight.groundColor.set('#09131f');
      hemiLight.intensity = isDay ? 1.25 : 0.85;
      sunLight.color.set(isDay ? '#7dd3fc' : '#3b82f6');
      sunLight.intensity = isDay ? 1.65 : 0.95;
      this.sunSprite.visible = false;
      this.cloudGroup.visible = false;
      this.jellyField.setVisible(true);
      return;
    }

    this.jellyField.setVisible(false);
    this.marsVolcano.setVisible(this.region === 'mars_jezero');
    this.marsPlanets.setVisible(this.region === 'mars_jezero');
    if (this.region === 'mars_jezero') {
      u.uZenith.value.set(isDay ? '#7c472b' : '#1a0e09');
      u.uUpper.value.set(isDay ? '#9e5d38' : '#26150e');
      u.uMid.value.set(isDay ? '#be7a4e' : '#331d13');
      u.uHorizon.value.set(isDay ? '#d99b6c' : '#422518');
      u.uGround.value.set('#5c341e');
      this.scene.background = new THREE.Color(isDay ? '#c8885a' : '#24140d');
      this.scene.fog = new THREE.FogExp2(isDay ? '#c8885a' : '#24140d', isDay ? 0.00055 : 0.0022);
      hemiLight.color.set(isDay ? '#f3c198' : '#7c4d34');
      hemiLight.groundColor.set('#59321d');
      hemiLight.intensity = isDay ? 1.42 : 0.88;
      sunLight.color.set(isDay ? '#ffe6d5' : '#9a6b52');
      sunLight.intensity = isDay ? 2.45 : 1.1;
      this.sunSprite.visible = isDay;
      this.cloudGroup.visible = false;
      return;
    }
    u.uZenith.value.set(isDay ? '#1e4fa3' : '#070a10');
    u.uUpper.value.set(isDay ? '#3b7dd8' : '#0a0e16');
    u.uMid.value.set(isDay ? '#6ba8ec' : '#0e1522');
    u.uHorizon.value.set(isDay ? '#b9daf8' : '#162030');
    u.uGround.value.set(isDay ? '#64748b' : '#090c12');
    this.scene.background = new THREE.Color(isDay ? '#b9daf8' : '#0c1017');
    const dayFog = this.region === 'everest' ? 0.00009 : this.region === 'gorge' ? 0.00014 : 0.00035;
    this.scene.fog = new THREE.FogExp2(isDay ? '#c7e2fa' : '#0c1017', isDay ? dayFog : 0.0020);
    hemiLight.color.set(isDay ? '#e0f2fe' : '#8cb4d8');
    hemiLight.groundColor.set(isDay ? '#6b5b45' : '#2c241d');
    hemiLight.intensity = isDay ? 1.48 : 1.05;
    sunLight.color.set(isDay ? '#fffbeb' : '#fff3e0');
    sunLight.intensity = isDay ? 2.75 : 2.0;
    this.sunSprite.visible = isDay;
    this.cloudGroup.visible = isDay;
  }

  update(pilotX, pilotZ, windMph, dt, heli = null) {
    const heliX = heli?.x ?? pilotX;
    const heliZ = heli?.z ?? pilotZ;
    this.elapsed += dt;
    this.skyDome.position.set(pilotX, 0, pilotZ);
    this.sunSprite.position.set(pilotX + 185, 220, pilotZ + 320);
    this.jellyField.update(pilotX, pilotZ, windMph, this.elapsed, dt, heli);
    this.marsVolcano.update(windMph, dt);
    this.marsPlanets.update(pilotX, pilotZ, dt);
    this.marsExplorers.update(heliX, heliZ, dt);
    this.everestSnow.update(pilotX, pilotZ, windMph, dt);

    if (!this.cloudGroup.visible) return;
    const windDrift = Math.max(2.5, windMph * 0.45);
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.offsetX -= windDrift * c.speedFactor * dt;
      if (c.offsetX < -380) c.offsetX += 760;
      if (c.offsetX > 380) c.offsetX -= 760;
      c.group.position.x = pilotX + c.offsetX;
      c.group.position.z = pilotZ + c.offsetZ;
    }
  }
}
