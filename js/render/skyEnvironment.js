import * as THREE from 'three';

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

      // Single-pixel screen-space interleaved gradient noise (invisible to eye, prevents 8-bit banding)
      float ign(vec2 p) {
        return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
      }

      void main() {
        float h = normalize(vWorldDir).y;
        vec3 col;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.14, h);
          float t2 = smoothstep(0.10, 0.48, h);
          float t3 = smoothstep(0.42, 1.0, h);
          col = mix(uHorizon, uMid, t1);
          col = mix(col, uUpper, t2);
          col = mix(col, uZenith, t3);
        } else {
          float tg = smoothstep(0.0, -0.22, h);
          col = mix(uHorizon, uGround, tg);
        }

        float dither = (ign(gl_FragCoord.xy) - 0.5) * (0.85 / 255.0);
        gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
      }
    `
  });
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

    this.skyMat = createSkyShaderMaterial();
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(620, 64, 48), this.skyMat);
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

    for (let i = 0; i < 32; i++) {
      const cluster = new THREE.Group();
      const baseX = (Math.random() - 0.5) * 760;
      const baseY = 55 + Math.random() * 60;
      const baseZ = (Math.random() - 0.5) * 760;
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
    const u = this.skyMat.uniforms;

    if (isDay) {
      u.uZenith.value.set('#1e4fa3');
      u.uUpper.value.set('#3b7dd8');
      u.uMid.value.set('#6ba8ec');
      u.uHorizon.value.set('#b9daf8');
      u.uGround.value.set('#64748b');

      this.scene.background = new THREE.Color('#b9daf8');
      this.scene.fog = new THREE.FogExp2('#c7e2fa', 0.0012);
      hemiLight.color.set('#e0f2fe');
      hemiLight.groundColor.set('#6b5b45');
      hemiLight.intensity = 1.48;
      sunLight.color.set('#fffbeb');
      sunLight.intensity = 2.75;
    } else {
      u.uZenith.value.set('#070a10');
      u.uUpper.value.set('#0a0e16');
      u.uMid.value.set('#0e1522');
      u.uHorizon.value.set('#162030');
      u.uGround.value.set('#090c12');

      this.scene.background = new THREE.Color('#0c1017');
      this.scene.fog = new THREE.FogExp2('#0c1017', 0.0040);
      hemiLight.color.set('#8cb4d8');
      hemiLight.groundColor.set('#2c241d');
      hemiLight.intensity = 1.05;
      sunLight.color.set('#fff3e0');
      sunLight.intensity = 2.0;
    }

    this.sunSprite.visible = isDay;
    this.cloudGroup.visible = isDay;
  }

  update(pilotX, pilotZ, windMph, dt) {
    this.skyDome.position.set(pilotX, 0, pilotZ);
    this.sunSprite.position.set(pilotX + 185, 220, pilotZ + 320);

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
