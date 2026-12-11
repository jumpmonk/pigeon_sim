import * as THREE from 'three';

function createSkyGradientTexture(isDay) {
  const w = 128;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);

  if (isDay) {
    // Crisp, clear daylight sky with balanced brightness & natural blue saturation
    grad.addColorStop(0.00, '#1e4fa3'); // Clear upper sky blue
    grad.addColorStop(0.28, '#3b7dd8'); // Natural mid-upper daylight blue
    grad.addColorStop(0.46, '#6ba8ec'); // Bright lower sky
    grad.addColorStop(0.51, '#b9daf8'); // Clean crisp horizon
    grad.addColorStop(0.57, '#d8ecfc'); // Subtle lower horizon light
    grad.addColorStop(1.00, '#64748b'); // Ground bounce
  } else {
    grad.addColorStop(0.00, '#070a10');
    grad.addColorStop(0.45, '#0c1017');
    grad.addColorStop(0.55, '#162030');
    grad.addColorStop(1.00, '#090c12');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);

  // Triangular dithering (±4.2 RGB) to prevent 8-bit Mach banding
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - Math.random()) * 4.2;
    d[i]     = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  g.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function createSunGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 8, 128, 128, 128);
  grad.addColorStop(0.00, 'rgba(255, 253, 240, 1.0)');
  grad.addColorStop(0.16, 'rgba(254, 243, 199, 0.94)');
  grad.addColorStop(0.42, 'rgba(253, 224, 71, 0.30)');
  grad.addColorStop(1.00, 'rgba(253, 224, 71, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCloudPuffTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 16, 128, 128, 124);
  grad.addColorStop(0.00, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.55, 'rgba(241, 245, 249, 0.58)');
  grad.addColorStop(0.85, 'rgba(226, 232, 240, 0.16)');
  grad.addColorStop(1.00, 'rgba(226, 232, 240, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SkyEnvironment {
  constructor(scene) {
    this.scene = scene;
    this.mode = null;

    this.daySkyTex = createSkyGradientTexture(true);
    this.nightSkyTex = createSkyGradientTexture(false);
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.daySkyTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 64, 48), this.skyMat);
    scene.add(this.skyDome);

    this.sunMat = new THREE.SpriteMaterial({
      map: createSunGlowTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    this.sunSprite = new THREE.Sprite(this.sunMat);
    this.sunSprite.scale.set(95, 95, 1);
    scene.add(this.sunSprite);

    this.cloudGroup = new THREE.Group();
    scene.add(this.cloudGroup);
    this.clouds = [];
    const puffMat = new THREE.SpriteMaterial({
      map: createCloudPuffTexture(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      fog: true
    });

    for (let i = 0; i < 26; i++) {
      const cluster = new THREE.Group();
      const baseX = (Math.random() - 0.5) * 680;
      const baseY = 58 + Math.random() * 55;
      const baseZ = (Math.random() - 0.5) * 620;
      cluster.position.set(baseX, baseY, baseZ);

      const puffs = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p < puffs; p++) {
        const sp = new THREE.Sprite(puffMat);
        const w = 36 + Math.random() * 44;
        const h = w * (0.45 + Math.random() * 0.18);
        sp.scale.set(w, h, 1);
        sp.position.set((p - puffs * 0.5) * 18 + (Math.random() - 0.5) * 10, (Math.random() - 0.3) * 6, (Math.random() - 0.5) * 12);
        cluster.add(sp);
      }
      this.cloudGroup.add(cluster);
      this.clouds.push({ group: cluster, offsetX: baseX, offsetZ: baseZ, speedFactor: 0.7 + Math.random() * 0.6 });
    }
  }

  setMode(mode, hemiLight, sunLight) {
    const next = mode === 'night' ? 'night' : 'day';
    this.mode = next;
    const isDay = next === 'day';

    this.skyMat.map = isDay ? this.daySkyTex : this.nightSkyTex;
    this.skyMat.needsUpdate = true;

    this.scene.background = new THREE.Color(isDay ? '#b9daf8' : '#0c1017');
    this.scene.fog = new THREE.FogExp2(isDay ? '#c7e2fa' : '#0c1017', isDay ? 0.0014 : 0.0042);

    this.sunSprite.visible = isDay;
    this.cloudGroup.visible = isDay;

    if (isDay) {
      hemiLight.color.set('#e0f2fe');
      hemiLight.groundColor.set('#6b5b45');
      hemiLight.intensity = 1.48;
      sunLight.color.set('#fffbeb');
      sunLight.intensity = 2.75;
    } else {
      hemiLight.color.set('#8cb4d8');
      hemiLight.groundColor.set('#2c241d');
      hemiLight.intensity = 1.05;
      sunLight.color.set('#fff3e0');
      sunLight.intensity = 2.0;
    }
  }

  update(heliX, heliZ, windMph, dt) {
    this.skyDome.position.set(heliX, 0, heliZ);
    this.sunSprite.position.set(heliX + 165, 195, heliZ + 290);

    if (!this.cloudGroup.visible) return;
    const windDrift = Math.max(2.5, windMph * 0.45);
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.offsetX -= windDrift * c.speedFactor * dt;
      if (c.offsetX < -340) c.offsetX += 680;
      if (c.offsetX > 340) c.offsetX -= 680;
      c.group.position.x = heliX + c.offsetX;
      c.group.position.z = heliZ + c.offsetZ;
    }
  }
}
