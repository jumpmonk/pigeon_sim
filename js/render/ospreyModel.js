import { updateOspreyRig } from './ospreyUpdate.js';
import * as THREE from 'three';
import { createOspreyTextures } from './ospreyTextures.js';
import { buildLoftedWingPanel, buildSlottedFeather, buildFuselage, buildOspreyLegs } from './ospreyGeometry.js';

export function buildOspreyRig() {
  const tex = createOspreyTextures();
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ map: tex.body, roughness: 0.78, metalness: 0.03 });
  const headMat = new THREE.MeshStandardMaterial({ map: tex.head, roughness: 0.72 });
  const upperWingMat = new THREE.MeshStandardMaterial({ map: tex.upperWing, roughness: 0.68, metalness: 0.06 });
  const underWingMat = new THREE.MeshStandardMaterial({ map: tex.underWing, roughness: 0.72, metalness: 0.02 });
  const primaryMat = new THREE.MeshStandardMaterial({ map: tex.primary, roughness: 0.66, side: THREE.DoubleSide });
  const tailMat = new THREE.MeshStandardMaterial({ map: tex.tail, roughness: 0.74, side: THREE.DoubleSide });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f4f0e7', roughness: 0.82 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#14161b', roughness: 0.28, metalness: 0.24 });
  const cereMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.48 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.56 });
  const talonMat = new THREE.MeshStandardMaterial({ color: '#0f1115', roughness: 0.26 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.42, roughness: 0.16 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#090b0e' });

  group.add(buildFuselage(bodyMat));

  // Streamlined head & neck aligned straight along the spinal axis
  const headGroup = new THREE.Group();
  headGroup.position.set(0.35, 0.048, 0);

  const neckPts = [
    new THREE.Vector2(0.001, -0.22), new THREE.Vector2(0.096, -0.17),
    new THREE.Vector2(0.114, -0.07), new THREE.Vector2(0.095, 0.03),
    new THREE.Vector2(0.074, 0.11),  new THREE.Vector2(0.058, 0.16),
    new THREE.Vector2(0.001, 0.18)
  ];
  const neckGeo = new THREE.LatheGeometry(neckPts, 28);
  neckGeo.scale(0.92, 1.0, 0.84);
  neckGeo.computeVertexNormals();
  const neck = new THREE.Mesh(neckGeo, whiteMat);
  neck.position.set(0.03, 0.005, 0);
  neck.rotation.z = -1.18;

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.082, 24, 18), headMat);
  skull.scale.set(1.48, 0.84, 0.82);
  skull.position.set(0.175, 0.042, 0);

  for (let c = 0; c < 3; c++) {
    const crest = buildSlottedFeather(0.095 - c * 0.012, 0.034, -0.012, whiteMat);
    crest.rotation.y = Math.PI + (c - 1) * 0.14;
    crest.rotation.z = 0.16;
    crest.position.set(0.12 - c * 0.014, 0.080 - c * 0.007, (c - 1) * 0.013);
    headGroup.add(crest);
  }

  const cere = new THREE.Mesh(new THREE.SphereGeometry(0.023, 14, 12), cereMat);
  cere.scale.set(1.28, 0.84, 1.0);
  cere.position.set(0.275, 0.037, 0);

  const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.105, 14), beakMat);
  upperBeak.rotation.z = -Math.PI * 0.56;
  upperBeak.position.set(0.328, 0.026, 0);

  const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.076, 12), beakMat);
  lowerBeak.rotation.z = -Math.PI * 0.50;
  lowerBeak.position.set(0.308, 0.012, 0);

  const hookTip = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.046, 12), beakMat);
  hookTip.rotation.z = -Math.PI * 0.90;
  hookTip.position.set(0.372, 0.004, 0);

  headGroup.add(neck, skull, cere, upperBeak, lowerBeak, hookTip);

  Array.of(-1, 1).forEach((side) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.011, 0.022), whiteMat);
    brow.position.set(0.212, 0.070, side * 0.064);
    brow.rotation.z = -0.14;
    brow.rotation.x = side * 0.18;

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 12), eyeMat);
    eye.position.set(0.212, 0.054, side * 0.062);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 10), pupilMat);
    pupil.position.set(0.216, 0.054, side * 0.072);
    headGroup.add(brow, eye, pupil);
  });
  group.add(headGroup);

  // Broad, dramatic 12-feather barred tail fan
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.41, 0.024, 0);
  tailGroup.rotation.z = 0.04;
  for (let i = 0; i < 12; i++) {
    const norm = (i / 11) * 2 - 1;
    const fMesh = buildSlottedFeather(0.50 - Math.abs(norm) * 0.045, 0.058, -0.014, tailMat);
    fMesh.rotation.y = Math.PI + norm * 0.28;
    fMesh.position.set(0, (1 - Math.abs(norm)) * 0.012, norm * 0.058);
    tailGroup.add(fMesh);
  }
  group.add(tailGroup);

  // Longer, higher-aspect gull wings with sweeping primary fingers
  const buildWing = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.14, 0.076, side * 0.048);
    pivot.add(buildLoftedWingPanel(
      { span: 0.68, chordRoot: 0.44, chordTip: 0.35, sweepBack: -0.06, leadCurve: 0.032, archY: 0.052, uStart: 0.0, uEnd: 0.52 },
      side, upperWingMat, underWingMat
    ));

    const outerPivot = new THREE.Group();
    outerPivot.position.set(0.042, 0.016, side * 0.665);
    outerPivot.add(buildLoftedWingPanel(
      { span: 0.62, chordRoot: 0.35, chordTip: 0.16, sweepBack: 0.25, leadCurve: 0.022, archY: -0.022, uStart: 0.50, uEnd: 0.96 },
      side, upperWingMat, underWingMat
    ));

    const primaryTips = [];
    for (let f = 0; f < 6; f++) {
      const pBlade = buildSlottedFeather(0.40 - f * 0.025, 0.028 - f * 0.0015, 0.038 - f * 0.004, primaryMat);
      pBlade.position.set(-0.18 - f * 0.024, 0.002, side * (0.565 + f * 0.011));
      pBlade.rotation.y = -side * (Math.PI * 0.5 - 0.12 + f * 0.095);
      outerPivot.add(pBlade);
      primaryTips.push(pBlade);
    }

    pivot.add(outerPivot);
    group.add(pivot);
    return { pivot, outerPivot, primaryTips, side };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  const legsGroup = buildOspreyLegs(whiteMat, legMat, talonMat);
  group.add(legsGroup);

  return { group, leftWing, rightWing, tailGroup, legsGroup, headGroup };
}

export { updateOspreyRig };
