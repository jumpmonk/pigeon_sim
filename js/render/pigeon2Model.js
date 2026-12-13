import * as THREE from 'three';
import { createPigeon2Textures } from './pigeon2Textures.js';
import { buildLoftedWingPanel, buildSlottedFeather } from './ospreyGeometry.js';

export function buildPigeon2Rig() {
  const tex = createPigeon2Textures();
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#7c8796', roughness: 0.76, metalness: 0.04 });
  const neckMat = new THREE.MeshStandardMaterial({ map: tex.neck, roughness: 0.42, metalness: 0.28 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#3b424e', roughness: 0.68 });
  const upperWingMat = new THREE.MeshStandardMaterial({ map: tex.upperWing, roughness: 0.70 });
  const underWingMat = new THREE.MeshStandardMaterial({ map: tex.underWing, roughness: 0.74 });
  const tailMat = new THREE.MeshStandardMaterial({ map: tex.tail, roughness: 0.78, side: THREE.DoubleSide });
  const rumpMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.84 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#1e222a', roughness: 0.42 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#d96b78', roughness: 0.60 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#9a3412', emissiveIntensity: 0.35, roughness: 0.22 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#090b0e' });

  const pts = [
    new THREE.Vector2(0.001, -0.34), new THREE.Vector2(0.042, -0.26),
    new THREE.Vector2(0.088, -0.14), new THREE.Vector2(0.132, 0.01),
    new THREE.Vector2(0.146, 0.14),  new THREE.Vector2(0.128, 0.25),
    new THREE.Vector2(0.086, 0.33),  new THREE.Vector2(0.001, 0.37)
  ];
  const torsoGeo = new THREE.LatheGeometry(pts, 28);
  torsoGeo.rotateZ(-Math.PI / 2);
  torsoGeo.scale(1.0, 0.92, 0.88);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.position.set(0.02, 0.01, 0);
  group.add(torso);

  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), rumpMat);
  rump.scale.set(1.45, 0.48, 0.82);
  rump.position.set(-0.22, 0.068, 0);
  group.add(rump);

  const headGroup = new THREE.Group();
  headGroup.position.set(0.28, 0.065, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.105, 0.17, 20), neckMat);
  neck.position.set(0.04, 0.035, 0);
  neck.rotation.z = -0.92;

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 16), headMat);
  skull.scale.set(1.22, 0.95, 0.90);
  skull.position.set(0.12, 0.082, 0);

  const cere = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), rumpMat);
  cere.scale.set(1.15, 0.82, 1.10);
  cere.position.set(0.198, 0.078, 0);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.072, 10), beakMat);
  beak.rotation.z = -Math.PI * 0.54;
  beak.position.set(0.236, 0.070, 0);

  headGroup.add(neck, skull, cere, beak);
  Array.of(-1, 1).forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), eyeMat);
    eye.position.set(0.142, 0.092, side * 0.056);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), pupilMat);
    pupil.position.set(0.145, 0.092, side * 0.065);
    headGroup.add(eye, pupil);
  });
  group.add(headGroup);

  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.29, 0.024, 0);
  tailGroup.rotation.z = 0.04;
  for (let i = 0; i < 10; i++) {
    const norm = (i / 9) * 2 - 1;
    const fMesh = buildSlottedFeather(0.36 - Math.abs(norm) * 0.03, 0.044, -0.010, tailMat);
    fMesh.rotation.y = Math.PI + norm * 0.24;
    fMesh.position.set(0, (1 - Math.abs(norm)) * 0.008, norm * 0.042);
    tailGroup.add(fMesh);
  }
  group.add(tailGroup);

  const buildWing = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.10, 0.072, side * 0.08);
    pivot.add(buildLoftedWingPanel(
      { span: 0.44, chordRoot: 0.30, chordTip: 0.24, sweepBack: -0.02, leadCurve: 0.022, archY: 0.032, uStart: 0.0, uEnd: 0.54 },
      side, upperWingMat, underWingMat
    ));
    const outerPivot = new THREE.Group();
    outerPivot.position.set(0.018, 0.010, side * 0.43);
    outerPivot.add(buildLoftedWingPanel(
      { span: 0.42, chordRoot: 0.24, chordTip: 0.08, sweepBack: 0.16, leadCurve: 0.016, archY: -0.014, uStart: 0.52, uEnd: 0.98 },
      side, upperWingMat, underWingMat
    ));
    pivot.add(outerPivot);
    group.add(pivot);
    return { pivot, outerPivot, side };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  const legsGroup = new THREE.Group();
  Array.of(-1, 1).forEach((side) => {
    const zPos = side * 0.072;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.21, 8), legMat);
    leg.position.set(-0.02, -0.22, zPos);
    leg.rotation.z = 0.10;
    legsGroup.add(leg);
    Array.of(-0.26, 0, 0.26).forEach((splay) => {
      const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0035, 0.068, 6), legMat);
      toe.rotation.z = Math.PI / 2;
      toe.rotation.y = splay;
      toe.position.set(0.018, -0.335, zPos + Math.sin(splay) * 0.022);
      legsGroup.add(toe);
    });
  });
  group.add(legsGroup);

  return { group, leftWing, rightWing, tailGroup, legsGroup, headGroup };
}
