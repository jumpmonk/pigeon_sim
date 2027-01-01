import * as THREE from 'three';

export const STATIC_SPOTTERS = [
  { side: -1, x: -9.15, z: 10.0, velFilterRate: 3.6, predLeadSec: 0.14, trackRate: 5.4, jitterAmp: 0.22, phase: 0.4 },
  { side: 1,  x:  9.15, z: 10.0, velFilterRate: 2.6, predLeadSec: 0.20, trackRate: 4.2, jitterAmp: 0.28, phase: 2.5 }
];

function createFloodGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 252, 240, 0.95)');
  grad.addColorStop(0.35, 'rgba(255, 245, 215, 0.42)');
  grad.addColorStop(1.0, 'rgba(255, 245, 215, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStepLadder(ledRig) {
  // Orange-red fiberglass side rails matching the real CHMC night-fly ladder
  const glassMat = new THREE.MeshStandardMaterial({ color: '#d9481e', roughness: 0.48, metalness: 0.08 });
  const alumMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.82 });
  const capMat = new THREE.MeshStandardMaterial({ color: '#181c22', roughness: 0.55, metalness: 0.2 });

  const ladderH = 2.42;
  const botHalfW = 0.33;
  const topHalfW = 0.21;
  const botHalfD = 0.68;
  const topHalfD = 0.14;

  const railLen = Math.hypot(ladderH, botHalfD - topHalfD);
  const frontRailGeo = new THREE.BoxGeometry(0.032, railLen, 0.072);
  const rearRailGeo = new THREE.BoxGeometry(0.026, railLen, 0.052);

  for (const side of [-1, 1]) {
    const fBot = new THREE.Vector3(side * botHalfW, 0, botHalfD);
    const fTop = new THREE.Vector3(side * topHalfW, ladderH, topHalfD);
    const fRail = new THREE.Mesh(frontRailGeo, glassMat);
    fRail.position.copy(fBot).lerp(fTop, 0.5);
    fRail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(fTop, fBot).normalize());
    ledRig.add(fRail);

    const rBot = new THREE.Vector3(side * botHalfW, 0, -botHalfD);
    const rTop = new THREE.Vector3(side * topHalfW, ladderH, -topHalfD);
    const rRail = new THREE.Mesh(rearRailGeo, glassMat);
    rRail.position.copy(rBot).lerp(rTop, 0.5);
    rRail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(rTop, rBot).normalize());
    ledRig.add(rRail);

    const spreadY = ladderH * 0.48;
    const spreadD = botHalfD + (topHalfD - botHalfD) * 0.48;
    const spreadW = botHalfW + (topHalfW - botHalfW) * 0.48;
    const spreader = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, spreadD * 2), alumMat);
    spreader.position.set(side * (spreadW - 0.015), spreadY, 0);
    ledRig.add(spreader);
  }

  for (let s = 1; s <= 7; s++) {
    const frac = s / 8;
    const y = ladderH * frac;
    const halfW = botHalfW + (topHalfW - botHalfW) * frac;
    const frontZ = botHalfD + (topHalfD - botHalfD) * frac;
    const step = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.94, 0.022, 0.078), alumMat);
    step.position.set(0, y, frontZ);
    ledRig.add(step);

    if (s % 2 === 1) {
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, halfW * 1.92, 8), alumMat);
      brace.rotation.z = Math.PI / 2;
      brace.position.set(0, y, -frontZ);
      ledRig.add(brace);
    }
  }

  const topCap = new THREE.Mesh(new THREE.BoxGeometry(topHalfW * 2.25, 0.042, topHalfD * 2.5), capMat);
  topCap.position.set(0, ladderH + 0.015, 0);
  ledRig.add(topCap);
}

export function buildLedArray(group) {
  const ledRig = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({ color: '#11151a', roughness: 0.45, metalness: 0.8 });
  const lensMat = new THREE.MeshBasicMaterial({ color: '#fffef5' });

  buildStepLadder(ledRig);

  // Vertical pole clamp + twin stacked LED work-light panels on top of the 8-ft step ladder
  const mastExt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.56, 8), housingMat);
  mastExt.position.set(0, 2.66, 0.06);
  ledRig.add(mastExt);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.74, 0.08);
  headGroup.rotation.x = (-10 * Math.PI) / 180;

  for (const podY of [-0.11, 0.11]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), housingMat);
    pod.position.set(0, podY, 0);
    headGroup.add(pod);

    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const diode = new THREE.Mesh(new THREE.CircleGeometry(0.025, 10), lensMat);
        diode.position.set(-0.075 + col * 0.075, podY - 0.035 + row * 0.07, 0.042);
        headGroup.add(diode);
      }
    }
  }

  const glowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createFloodGlowTexture(),
      color: '#fff9e6',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  glowSprite.position.set(0, 0, 0.08);
  glowSprite.scale.set(0.95, 1.35, 1);
  headGroup.add(glowSprite);

  ledRig.add(headGroup);

  const ledTarget = new THREE.Object3D();
  group.add(ledTarget);

  const ledLight = new THREE.SpotLight('#f7eedc', 135, 105, Math.PI * 0.38, 0.96, 1.52);
  ledLight.position.set(0, 2.74, 0.12);
  ledLight.target = ledTarget;
  ledRig.add(ledLight);
  group.add(ledRig);

  return { ledRig, ledTarget };
}

export function buildSpotterRig(group, cfg) {
  const beamGeo = new THREE.ConeGeometry(0.32, 1.0, 24, 1, true);
  beamGeo.translate(0, -0.5, 0);
  beamGeo.rotateX(-Math.PI / 2);

  const target = new THREE.Object3D();
  group.add(target);

  const light = new THREE.SpotLight('#fffcf2', 1450, 280, Math.PI * 0.145, 1.0, 1.65);
  light.target = target;
  group.add(light);

  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uAlphaScale: { value: 1.0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uAlphaScale;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float axialFade = pow(max(0.0, vUv.y), 2.8) * smoothstep(1.0, 0.88, vUv.y);
        float edgeSoft = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.6);
        gl_FragColor = vec4(0.92, 0.95, 1.0, axialFade * edgeSoft * 0.085 * uAlphaScale);
      }
    `
  });

  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  group.add(beamMesh);

  return {
    cfg,
    light,
    target,
    beamMesh,
    aimPos: new THREE.Vector3(0, 14, 0),
    estVel: new THREE.Vector3(),
    seeded: false
  };
}
