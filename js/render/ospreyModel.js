import { updateOspreyRig } from './ospreyUpdate.js';
import * as THREE from 'three';
import { createOspreyTextures } from './ospreyTextures.js';
import { buildContinuousSkinnedWing, buildSlottedFeather, buildFuselage, buildOspreyLegs } from './ospreyGeometry.js';

export function buildOspreyRig() {
  const tex = createOspreyTextures();
  const group = new THREE.Group();
  const isMobile = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
  const makePlumageMat = (opts) => {
    if (isMobile) {
      const { sheen, sheenRoughness, sheenColor, clearcoat, ...stdOpts } = opts;
      return new THREE.MeshStandardMaterial(stdOpts);
    }
    return new THREE.MeshPhysicalMaterial(opts);
  };

  const bodyMat = makePlumageMat({
    map: tex.body, bumpMap: tex.featherBump, bumpScale: 0.004,
    roughness: 0.76, metalness: 0.03, sheen: 0.35, sheenRoughness: 0.75, sheenColor: new THREE.Color('#e8dfd1')
  });
  const headMat = makePlumageMat({
    map: tex.head, roughness: 0.70, sheen: 0.30, sheenRoughness: 0.7, sheenColor: new THREE.Color('#f4f0e7')
  });
  const upperWingMat = makePlumageMat({
    map: tex.upperWing, bumpMap: tex.featherBump, bumpScale: 0.007,
    roughness: 0.64, metalness: 0.06, sheen: 0.45, sheenRoughness: 0.65, sheenColor: new THREE.Color('#8c7662')
  });
  const underWingMat = makePlumageMat({
    map: tex.underWing, bumpMap: tex.featherBump, bumpScale: 0.005,
    roughness: 0.70, metalness: 0.02, sheen: 0.35, sheenRoughness: 0.7, sheenColor: new THREE.Color('#fffbeb')
  });
  const primaryMat = makePlumageMat({
    map: tex.primary, bumpMap: tex.featherBump, bumpScale: 0.006,
    roughness: 0.62, side: THREE.DoubleSide, sheen: 0.40, sheenRoughness: 0.6
  });
  const tailMat = makePlumageMat({
    map: tex.tail, bumpMap: tex.featherBump, bumpScale: 0.005,
    roughness: 0.72, side: THREE.DoubleSide, sheen: 0.30, sheenRoughness: 0.7
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#dfd6c7', roughness: 0.82 });
  const beakMat = makePlumageMat({ color: '#14161b', roughness: 0.24, metalness: 0.22, clearcoat: 0.45 });
  const cereMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.48 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.56 });
  const talonMat = makePlumageMat({ color: '#0f1115', roughness: 0.22, clearcoat: 0.5 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.42, roughness: 0.14 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#090b0e' });

  group.add(buildFuselage(bodyMat));

  // Head & Neck with independent world-space gaze stabilization group
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0.225, 0.058, 0);

  const neckPts = [
    new THREE.Vector2(0.001, -0.20), new THREE.Vector2(0.052, -0.15),
    new THREE.Vector2(0.082, -0.07), new THREE.Vector2(0.084, 0.02),
    new THREE.Vector2(0.068, 0.10),  new THREE.Vector2(0.054, 0.16),
    new THREE.Vector2(0.001, 0.18)
  ];
  const neckGeo = new THREE.LatheGeometry(neckPts, 28);
  neckGeo.scale(0.95, 1.0, 0.88);
  neckGeo.computeVertexNormals();
  const neck = new THREE.Mesh(neckGeo, whiteMat);
  neck.position.set(0.015, 0.002, 0);
  neck.rotation.z = -1.32;
  neckPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0.128, 0.036, 0);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.082, 24, 18), headMat);
  skull.scale.set(1.48, 0.84, 0.82);

  for (let c = 0; c < 3; c++) {
    const crest = buildSlottedFeather(0.095 - c * 0.012, 0.034, -0.012, whiteMat);
    crest.rotation.y = Math.PI + (c - 1) * 0.14;
    crest.rotation.z = 0.16;
    crest.position.set(-0.055 - c * 0.014, 0.038 - c * 0.007, (c - 1) * 0.013);
    headGroup.add(crest);
  }

  const cere = new THREE.Mesh(new THREE.SphereGeometry(0.023, 14, 12), cereMat);
  cere.scale.set(1.28, 0.84, 1.0);
  cere.position.set(0.100, -0.005, 0);

  const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.105, 14), beakMat);
  upperBeak.rotation.z = -Math.PI * 0.56;
  upperBeak.position.set(0.153, -0.016, 0);

  const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.076, 12), beakMat);
  lowerBeak.rotation.z = -Math.PI * 0.50;
  lowerBeak.position.set(0.133, -0.030, 0);

  const hookTip = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.046, 12), beakMat);
  hookTip.rotation.z = -Math.PI * 0.90;
  hookTip.position.set(0.197, -0.038, 0);

  headGroup.add(skull, cere, upperBeak, lowerBeak, hookTip);

  Array.of(-1, 1).forEach((side) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.011, 0.022), whiteMat);
    brow.position.set(0.037, 0.028, side * 0.064);
    brow.rotation.z = -0.14;
    brow.rotation.x = side * 0.18;

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 12), eyeMat);
    eye.position.set(0.037, 0.012, side * 0.062);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 10), pupilMat);
    pupil.position.set(0.041, 0.012, side * 0.072);
    headGroup.add(brow, eye, pupil);
  });

  neckPivot.add(headGroup);
  group.add(neckPivot);

  // Broad 12-feather barred tail fan with individual feather spread
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.25, 0.024, 0);
  tailGroup.rotation.z = 0.04;
  const tailFeathers = [];
  for (let i = 0; i < 12; i++) {
    const norm = (i / 11) * 2 - 1;
    const fMesh = buildSlottedFeather(0.52 - Math.abs(norm) * 0.045, 0.062, -0.014, tailMat);
    fMesh.rotation.y = Math.PI + norm * 0.17;
    fMesh.position.set(0.02, (1 - Math.abs(norm)) * 0.008, norm * 0.022);
    tailGroup.add(fMesh);
    tailFeathers.push({ mesh: fMesh, norm });
  }
  group.add(tailGroup);

  // Continuous 3-bone skinned wings + wrist-attached slotted primary tips
  const buildWing = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.14, 0.095, side * 0.105);

    const skinned = buildContinuousSkinnedWing(side, upperWingMat, underWingMat);
    pivot.add(skinned.mesh);

    const primaryTips = [];
    for (let f = 0; f < 6; f++) {
      const pBlade = buildSlottedFeather(0.19 - f * 0.015, 0.024 - f * 0.0014, 0.018 - f * 0.002, primaryMat);
      pBlade.position.set(-0.006 - f * 0.010, 0.001, -side * (0.018 + f * 0.0045));
      const baseYaw = -side * (Math.PI * 0.5 - 0.04 + f * 0.036);
      pBlade.rotation.y = baseYaw;
      skinned.tipBone.add(pBlade);
      primaryTips.push({ mesh: pBlade, baseYaw, idx: f });
    }

    // Overlapping scapular feathers bridging the dorsal mantle over the shoulder joint
    for (let sc = 0; sc < 4; sc++) {
      const scap = buildSlottedFeather(0.24 - sc * 0.018, 0.078 - sc * 0.005, -0.016, upperWingMat);
      scap.position.set(0.11 - sc * 0.042, 0.118 - sc * 0.008, side * (0.062 + sc * 0.014));
      scap.rotation.y = Math.PI - side * (0.22 + sc * 0.06);
      scap.rotation.z = -0.10 - sc * 0.02;
      scap.rotation.x = side * (0.18 + sc * 0.04);
      group.add(scap);
    }

    group.add(pivot);
    return {
      mesh: skinned.mesh,
      camberScale: 0.024,
      pivot,
      outerPivot: skinned.wristBone,
      tipBone: skinned.tipBone,
      primaryTips,
      side
    };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  const legsGroup = buildOspreyLegs(whiteMat, legMat, talonMat);
  group.add(legsGroup);

  return { group, leftWing, rightWing, tailGroup, tailFeathers, legsGroup, neckPivot, headGroup };
}

export { updateOspreyRig };
