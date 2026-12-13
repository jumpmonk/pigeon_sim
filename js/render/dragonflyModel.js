import * as THREE from 'three';
import { createDragonflyTextures } from './dragonflyTextures.js';

function buildWingPanel(span, chordMax, isHindwing, side, mat) {
  const segU = 28, segV = 12;
  const positions = [], uvs = [], indices = [];
  for (let iu = 0; iu <= segU; iu++) {
    const t = iu / segU;
    const z = side * t * span;
    const rootTaper = 0.28 + 0.72 * Math.pow(Math.min(1, t / 0.35), 0.75);
    const tipRound = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.74) / 0.26), 2.1)), 0.48);
    const hindBelly = isHindwing ? (1.0 + Math.sin(Math.pow(t, 0.65) * Math.PI) * 0.24) : 1.0;
    const chord = Math.max(0.014, chordMax * rootTaper * tipRound * hindBelly);
    const sweep = isHindwing ? -0.05 * t + 0.04 * t * t : 0.02 * Math.sin(t * Math.PI) - 0.03 * t * t;
    const xLead = 0.018 + sweep;
    const camberArch = Math.sin(t * Math.PI) * 0.012;
    for (let iv = 0; iv <= segV; iv++) {
      const cFrac = iv / segV;
      const x = xLead - cFrac * chord;
      const pleat = Math.sin(cFrac * Math.PI * 4) * 0.002 * (1 - t * 0.4);
      const y = camberArch + Math.sin(cFrac * Math.PI) * 0.007 + pleat;
      positions.push(x, y, z);
      uvs.push(t, cFrac);
    }
  }
  const row = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * row + iv, b = a + 1, c = (iu + 1) * row + iv, d = c + 1;
      if (side > 0) indices.push(a, b, c, b, d, c);
      else indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function buildSegTube(p0, p1, r0, r1, mat) {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r1, r0, len, 7);
  geo.translate(0, len * 0.5, 0);
  geo.rotateX(Math.PI * 0.5);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(p0);
  mesh.lookAt(p1);
  return mesh;
}

function buildInsectLeg(len, side, idx, mat) {
  const root = new THREE.Group();
  const splayZ = side * (0.044 + idx * 0.014);
  const fwdBias = (1 - idx) * 0.024;

  // Sharp, angular arthropod joints matching real Odonata legs: coxa -> knee -> ankle -> hooked tarsus
  const pCoxa = new THREE.Vector3(0, 0, 0);
  const pKnee = new THREE.Vector3(-0.022 + fwdBias, -len * 0.24, splayZ);
  const pAnkle = new THREE.Vector3(0.032 + fwdBias * 1.4, -len * 0.62, splayZ * 1.12);
  const pTarsusMid = new THREE.Vector3(0.068 + fwdBias * 1.6, -len * 0.72, splayZ * 1.08);
  const pClaw = new THREE.Vector3(0.092 + fwdBias * 1.6, -len * 0.71, splayZ * 1.05);

  root.add(
    buildSegTube(pCoxa, pKnee, 0.0044, 0.0036, mat),
    buildSegTube(pKnee, pAnkle, 0.0034, 0.0024, mat),
    buildSegTube(pAnkle, pTarsusMid, 0.0023, 0.0017, mat),
    buildSegTube(pTarsusMid, pClaw, 0.0016, 0.0009, mat)
  );

  // Subtle fine tibial bristles along the lower leg
  for (let s = 1; s <= 4; s++) {
    const f = s / 5;
    const base = new THREE.Vector3().lerpVectors(pKnee, pAnkle, f);
    const tip = base.clone().add(new THREE.Vector3(0.011, -0.009, side * 0.004));
    root.add(buildSegTube(base, tip, 0.0008, 0.0002, mat));
  }
  return root;
}

export function buildDragonflyRig() {
  const tex = createDragonflyTextures();
  const group = new THREE.Group();

  const thoraxMat = new THREE.MeshStandardMaterial({ map: tex.thorax, roughness: 0.22, metalness: 0.68 });
  const eyeMat = new THREE.MeshPhysicalMaterial({ map: tex.eye, roughness: 0.12, metalness: 0.25, clearcoat: 1.0, clearcoatRoughness: 0.06 });
  const faceMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.26, metalness: 0.55 });
  const abdMat = new THREE.MeshStandardMaterial({ map: tex.abdomen, roughness: 0.20, metalness: 0.72 });
  const tipMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.30, metalness: 0.45 });
  const wingMat = new THREE.MeshPhysicalMaterial({ map: tex.wing, transparent: true, opacity: 0.92, roughness: 0.16, metalness: 0.12, iridescence: 0.85, iridescenceIOR: 1.38, side: THREE.DoubleSide, depthWrite: false });
  const legMat = new THREE.MeshStandardMaterial({ color: '#141922', roughness: 0.34, metalness: 0.52 });

  const thoraxPts = [
    new THREE.Vector2(0.001, -0.15), new THREE.Vector2(0.044, -0.11),
    new THREE.Vector2(0.076, -0.03), new THREE.Vector2(0.086, 0.05),
    new THREE.Vector2(0.070, 0.12),  new THREE.Vector2(0.040, 0.16),
    new THREE.Vector2(0.001, 0.18)
  ];
  const thoraxGeo = new THREE.LatheGeometry(thoraxPts, 24);
  thoraxGeo.rotateZ(-Math.PI / 2);
  thoraxGeo.scale(1.0, 1.04, 0.88);
  const thorax = new THREE.Mesh(thoraxGeo, thoraxMat);
  thorax.rotation.z = -0.22;
  thorax.position.set(0.11, 0.025, 0);
  group.add(thorax);

  const headGroup = new THREE.Group();
  headGroup.position.set(0.275, 0.038, 0);
  const frons = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), faceMat);
  frons.scale.set(0.85, 0.82, 1.25);
  frons.position.set(0.018, -0.008, 0);
  headGroup.add(frons);

  Array.of(-1, 1).forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.054, 22, 18), eyeMat);
    eye.scale.set(0.76, 0.92, 1.12);
    eye.position.set(0.002, 0.004, s * 0.042);
    eye.rotation.y = s * -0.35;
    headGroup.add(eye);
  });
  group.add(headGroup);

  const abdomenSegments = [];
  let parentNode = group;
  const segLengths = [0.09, 0.14, 0.15, 0.15, 0.15, 0.14, 0.13, 0.10];
  const segRadii = [0.042, 0.021, 0.018, 0.018, 0.019, 0.020, 0.019, 0.014];
  segLengths.forEach((len, idx) => {
    const segPivot = new THREE.Group();
    segPivot.position.set(idx === 0 ? -0.03 : -segLengths[idx - 1], idx === 0 ? 0.005 : 0, 0);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(segRadii[Math.min(7, idx + 1)], segRadii[idx], len * 1.04, 12), idx >= 6 ? tipMat : abdMat);
    cyl.rotation.z = Math.PI / 2;
    cyl.position.set(-len * 0.5, 0, 0);
    segPivot.add(cyl);
    if (idx === 7) {
      Array.of(-1, 1).forEach((s) => {
        const cercus = new THREE.Mesh(new THREE.ConeGeometry(0.0055, 0.062, 7), tipMat);
        cercus.rotation.z = Math.PI / 2;
        cercus.rotation.y = s * 0.14;
        cercus.position.set(-len - 0.024, 0.002, s * 0.008);
        segPivot.add(cercus);
      });
    }
    parentNode.add(segPivot);
    abdomenSegments.push(segPivot);
    parentNode = segPivot;
  });

  const makeWing = (xPos, yPos, span, chord, isHind, side) => {
    const pivot = new THREE.Group();
    pivot.position.set(xPos, yPos, side * 0.050);
    pivot.add(buildWingPanel(span, chord, isHind, side, wingMat));
    group.add(pivot);
    return { pivot, isHind, side };
  };
  const wings = [
    makeWing(0.17, 0.095, 0.94, 0.19, false, -1), makeWing(0.17, 0.095, 0.94, 0.19, false, 1),
    makeWing(0.06, 0.088, 0.90, 0.23, true, -1),  makeWing(0.06, 0.088, 0.90, 0.23, true, 1)
  ];

  const legsGroup = new THREE.Group();
  const legPairs = [
    { x: 0.21, len: 0.22 },
    { x: 0.15, len: 0.26 },
    { x: 0.09, len: 0.31 }
  ];
  const legPivots = [];
  legPairs.forEach((lp, idx) => {
    Array.of(-1, 1).forEach((s) => {
      const lPiv = buildInsectLeg(lp.len, s, idx, legMat);
      lPiv.position.set(lp.x, -0.042, s * 0.036);
      legsGroup.add(lPiv);
      legPivots.push({ pivot: lPiv, idx, side: s });
    });
  });
  group.add(legsGroup);

  return { group, wings, wingMat, abdomenSegments, headGroup, legsGroup, legPivots };
}
