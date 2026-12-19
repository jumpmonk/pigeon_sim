import * as THREE from 'three';
import { createHarpyTextures } from './harpyTextures.js';
import { buildHarpyWing, buildHarpyTorso, buildHarpyLegs, buildSlottedFeather } from './harpyGeometry.js';

export function buildHarpyRig() {
  const tex = createHarpyTextures();
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ map: tex.body, roughness: 0.74 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.68 });
  const faceMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.65 });
  const crestMat = new THREE.MeshStandardMaterial({ map: tex.crest, roughness: 0.66, side: THREE.DoubleSide });
  const upperWingMat = new THREE.MeshStandardMaterial({ map: tex.upperWing, roughness: 0.68 });
  const underWingMat = new THREE.MeshStandardMaterial({ map: tex.underWing, roughness: 0.72 });
  const primaryMat = new THREE.MeshStandardMaterial({ map: tex.primary, roughness: 0.64, side: THREE.DoubleSide });
  const tailMat = new THREE.MeshStandardMaterial({ map: tex.tail, roughness: 0.74, side: THREE.DoubleSide });
  const legMat = new THREE.MeshStandardMaterial({ map: tex.leg, roughness: 0.76 });
  const footMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.58 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#111318', roughness: 0.25, metalness: 0.2 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.16 });

  group.add(buildHarpyTorso(bodyMat));

  // Ash-gray head, facial ruff & double-fanned occipital crest
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0.25, 0.06, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.115, 0.18, 20), headMat);
  neck.position.set(0.04, 0.02, 0);
  neck.rotation.z = -1.18;
  neckPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0.135, 0.045, 0);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.088, 22, 18), headMat);
  skull.scale.set(1.36, 0.92, 0.90);

  const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.092, 18, 14), faceMat);
  ruff.scale.set(0.85, 1.05, 1.06);
  ruff.position.set(-0.01, -0.005, 0);

  // Double-fanned occipital crest feathers
  const crestGroup = new THREE.Group();
  crestGroup.position.set(-0.045, 0.055, 0);
  const crestFeathers = [];
  Array.of(-1, 1).forEach((side) => {
    for (let c = 0; c < 4; c++) {
      const cBlade = buildSlottedFeather(0.145 - c * 0.014, 0.036 - c * 0.002, 0.012, crestMat);
      cBlade.rotation.y = Math.PI + side * (0.22 + c * 0.12);
      cBlade.rotation.z = 0.42 - c * 0.06;
      cBlade.position.set(-c * 0.008, c * 0.004, side * (0.018 + c * 0.006));
      crestGroup.add(cBlade);
      crestFeathers.push({ mesh: cBlade, side, idx: c });
    }
  });
  headGroup.add(crestGroup);

  // Heavy hooked eagle bill
  const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.115, 14), beakMat);
  upperBeak.rotation.z = -Math.PI * 0.55;
  upperBeak.position.set(0.155, -0.012, 0);

  const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.082, 12), beakMat);
  lowerBeak.rotation.z = -Math.PI * 0.49;
  lowerBeak.position.set(0.135, -0.028, 0);

  const hookTip = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.052, 12), beakMat);
  hookTip.rotation.z = -Math.PI * 0.90;
  hookTip.position.set(0.205, -0.036, 0);

  headGroup.add(skull, ruff, upperBeak, lowerBeak, hookTip);

  Array.of(-1, 1).forEach((side) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.014, 0.024), headMat);
    brow.position.set(0.042, 0.034, side * 0.068);
    brow.rotation.z = -0.16;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 12), eyeMat);
    eye.position.set(0.044, 0.016, side * 0.068);
    headGroup.add(brow, eye);
  });

  neckPivot.add(headGroup);
  group.add(neckPivot);

  // Long, broad forest-rudder tail (0.64m)
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.28, 0.024, 0);
  tailGroup.rotation.z = 0.03;
  const tailFeathers = [];
  for (let i = 0; i < 14; i++) {
    const norm = (i / 13) * 2 - 1;
    const fMesh = buildSlottedFeather(0.66 - Math.abs(norm) * 0.055, 0.078, -0.010, tailMat);
    fMesh.rotation.y = Math.PI + norm * 0.28;
    fMesh.position.set(0.02, (1 - Math.abs(norm)) * 0.010, norm * 0.032);
    tailGroup.add(fMesh);
    tailFeathers.push({ mesh: fMesh, norm });
  }
  group.add(tailGroup);

  // Broad forest wings + 6 splayed slotted primary fingers
  const buildWing = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.14, 0.092, side * 0.088);

    const skinned = buildHarpyWing(side, upperWingMat, underWingMat);
    pivot.add(skinned.mesh);

    const primaryTips = [];
    for (let f = 0; f < 6; f++) {
      const pBlade = buildSlottedFeather(0.56 - f * 0.036, 0.074 - f * 0.003, 0.048 - f * 0.004, primaryMat);
      pBlade.position.set(0.035 - f * 0.034, 0.002, -side * (0.055 + f * 0.012));
      const baseYaw = -side * (Math.PI * 0.5 - 0.22 + f * 0.095);
      pBlade.rotation.y = baseYaw;
      skinned.tipBone.add(pBlade);
      primaryTips.push({ mesh: pBlade, baseYaw, idx: f });
    }

    group.add(pivot);
    return { mesh: skinned.mesh, camberScale: 0.032, pivot, outerPivot: skinned.wristBone, tipBone: skinned.tipBone, primaryTips, side };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  const legsGroup = buildHarpyLegs(legMat, footMat, beakMat);
  group.add(legsGroup);

  return { group, leftWing, rightWing, tailGroup, tailFeathers, legsGroup, neckPivot, headGroup, crestGroup };
}
