import * as THREE from 'three';

export const STATIC_SPOTTERS = [
  { side: -1, x: -9.15, z: 10.0, velFilterRate: 3.6, predLeadSec: 0.14, trackRate: 5.4, jitterAmp: 0.22, phase: 0.4 },
  { side: 1,  x:  9.15, z: 10.0, velFilterRate: 2.6, predLeadSec: 0.20, trackRate: 4.2, jitterAmp: 0.28, phase: 2.5 }
];

export function buildLedArray(group) {
  const ledRig = new THREE.Group();
  const standMat = new THREE.MeshStandardMaterial({ color: '#1e242b', roughness: 0.6, metalness: 0.7 });
  const housingMat = new THREE.MeshStandardMaterial({ color: '#11151a', roughness: 0.45, metalness: 0.8 });
  const lensMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 2.45, 10), standMat);
  mast.position.y = 1.225;
  ledRig.add(mast);

  const headGroup = new THREE.Group();
  headGroup.position.y = 2.45;
  headGroup.rotation.x = (-10 * Math.PI) / 180;

  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.09), housingMat);
  headGroup.add(bar);

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 5; col++) {
      const diode = new THREE.Mesh(new THREE.CircleGeometry(0.026, 10), lensMat);
      diode.position.set(-0.21 + col * 0.105, -0.035 + row * 0.07, 0.047);
      headGroup.add(diode);
    }
  }
  ledRig.add(headGroup);

  const ledTarget = new THREE.Object3D();
  group.add(ledTarget);

  // Broad warm-neutral LED flood illuminating foreground turf & tall grass bank (matching Snohomish night field photo)
  const ledLight = new THREE.SpotLight('#f7eedc', 135, 105, Math.PI * 0.38, 0.96, 1.52);
  ledLight.position.set(0, 2.45, 0.08);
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

  // Wider spreading spotter beam with full edge feathering so it expands naturally with distance
  const light = new THREE.SpotLight('#fffcf2', 1450, 280, Math.PI * 0.145, 1.0, 1.65);
  light.target = target;
  group.add(light);

  // Soft near-lens atmospheric mist glow that fades smoothly to zero (no hard line across the sky)
  const beamMat = new THREE.ShaderMaterial({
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
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float axialFade = pow(max(0.0, vUv.y), 2.8) * smoothstep(1.0, 0.88, vUv.y);
        float edgeSoft = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.6);
        float alpha = axialFade * edgeSoft * 0.085;
        gl_FragColor = vec4(0.92, 0.95, 1.0, alpha);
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
