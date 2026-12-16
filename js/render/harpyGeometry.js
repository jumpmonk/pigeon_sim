import * as THREE from 'three';
import { buildSlottedFeather } from './ospreyGeometry.js';

export function buildHarpyWing(side, upperMat, underMat) {
  // Shorter, much broader rounded forest wing (0.92m half-span, deep 0.44m mid-wing chord)
  const span = 1.72;
  const wristFrac = 0.46;
  const segsU = 34;
  const segsV = 14;

  const positions = [];
  const uvs = [];
  const skinIndices = [];
  const skinWeights = [];
  const indices = [];

  const evalStation = (t) => {
    const z = side * t * span;
    let chord, xLead, archY, sparThick;
    if (t <= wristFrac) {
      const u = Math.max(0, t / wristFrac);
      const bulge = Math.sin(Math.pow(u, 0.75) * Math.PI) * 0.115;
      chord = 0.54 + 0.10 * u + bulge;
      xLead = 0.27 - 0.03 * u;
      archY = u * 0.032;
      sparThick = 0.058 * (1 - u * 0.22);
    } else {
      const u = (t - wristFrac) / (1.0 - wristFrac);
      // Smooth rounded forest-raptor paddle tip tapering cleanly into the slotted primaries
      const paddle = Math.pow(Math.max(0, 1 - Math.pow(u, 1.75)), 0.55);
      chord = Math.max(0.11, 0.68 * paddle);
      xLead = 0.24 - 0.28 * Math.pow(u, 1.35);
      archY = 0.032 + u * 0.010;
      sparThick = 0.042 * (1 - u * 0.76);
    }
    return { z, chord, xLead, archY, sparThick };
  };

  const computeSkin = (t) => {
    // Broad overlapping feather fan across the carpal wrist (0.34..0.60) prevents trailing-edge step creases
    if (t <= 0.34) return Array.of(0, 1, 0, 0, 1, 0, 0, 0);
    if (t < 0.60) {
      const u = (t - 0.34) / 0.26;
      const w1 = u * u * (3 - 2 * u);
      return Array.of(0, 1, 0, 0, 1 - w1, w1, 0, 0);
    }
    if (t < 0.88) return Array.of(1, 2, 0, 0, 1, 0, 0, 0);
    const u = (t - 0.88) / 0.12;
    const w2 = u * u * (3 - 2 * u);
    return Array.of(1, 2, 0, 0, 1 - w2, w2, 0, 0);
  };

  const addSurface = (isUpper) => {
    const baseVertex = positions.length / 3;
    for (let iu = 0; iu <= segsU; iu++) {
      const t = -0.05 + (iu / segsU) * 1.05;
      const { z, chord, xLead, archY, sparThick } = evalStation(t);
      const sk = computeSkin(t);

      for (let iv = 0; iv <= segsV; iv++) {
        const cFrac = iv / segsV;
        const x = xLead - cFrac * chord;
        // Prominent leading-edge humerus/forearm muscle ridge (peaks at ~20% chord), flattening into stiff flight feathers aft
        const camber = Math.sin(Math.pow(cFrac, 0.55) * Math.PI) * 0.038 * (1 - t * 0.22);
        const sparEnv = Math.pow(Math.sin(Math.pow(cFrac, 0.36) * Math.PI), 1.85);
        const y = archY + camber + (isUpper ? sparThick * sparEnv : -sparThick * 0.30 * sparEnv);

        positions.push(x, y, z);
        uvs.push(Math.max(0, t) * 0.96, 1.0 - cFrac);
        skinIndices.push(sk[0], sk[1], sk[2], sk[3]);
        skinWeights.push(sk[4], sk[5], sk[6], sk[7]);
      }
    }

    const row = segsV + 1;
    for (let iu = 0; iu < segsU; iu++) {
      for (let iv = 0; iv < segsV; iv++) {
        const a = baseVertex + iu * row + iv;
        const b = a + 1;
        const c = baseVertex + (iu + 1) * row + iv;
        const d = c + 1;
        if ((isUpper && side < 0) || (!isUpper && side > 0)) {
          indices.push(a, c, b, b, c, d);
        } else {
          indices.push(a, b, c, b, d, c);
        }
      }
    }
  };

  addSurface(true);
  addSurface(false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const shoulderBone = new THREE.Bone();
  const wristBone = new THREE.Bone();
  const tipBone = new THREE.Bone();

  const wristPos = evalStation(wristFrac);
  const tipPos = evalStation(1.0);
  wristBone.position.set(wristPos.xLead, wristPos.archY, side * (span * wristFrac));
  tipBone.position.set(tipPos.xLead - wristPos.xLead, tipPos.archY - wristPos.archY, side * (span * (1.0 - wristFrac)));

  shoulderBone.add(wristBone);
  wristBone.add(tipBone);

  const skeleton = new THREE.Skeleton(Array.of(shoulderBone, wristBone, tipBone));
  const mesh = new THREE.SkinnedMesh(geo, Array.of(upperMat, underMat));
  const trisPerSurface = segsU * segsV * 6;
  geo.addGroup(0, trisPerSurface, 0);
  geo.addGroup(trisPerSurface, trisPerSurface, 1);

  mesh.add(shoulderBone);
  mesh.bind(skeleton);
  mesh.frustumCulled = false;

  return { mesh, shoulderBone, wristBone, tipBone };
}

export function buildHarpyTorso(mat) {
  // Sleek, tapered raptor torso (avoids bulbous avocado/teardrop width)
  const pts = [
    new THREE.Vector2(0.001, -0.39),
    new THREE.Vector2(0.038, -0.30),
    new THREE.Vector2(0.072, -0.18),
    new THREE.Vector2(0.106, -0.04),
    new THREE.Vector2(0.126,  0.09),
    new THREE.Vector2(0.116,  0.20),
    new THREE.Vector2(0.088,  0.29),
    new THREE.Vector2(0.054,  0.35),
    new THREE.Vector2(0.001,  0.39)
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.rotateZ(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (x + 0.39) / 0.78));
    const chestWeight = Math.sin(Math.pow(t, 1.35) * Math.PI);
    y *= y >= 0 ? 0.80 : (0.86 + chestWeight * 0.20 - (1 - t) * 0.14);
    z *= (0.72 + chestWeight * 0.04) * (y < 0 ? 0.88 : 1.0);
    pos.setXYZ(i, x, y + (t - 0.5) * 0.024, z);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0.01, 0.02, 0);
  return mesh;
}

export function buildHarpyLegs(legMat, footMat, talonMat) {
  const legsGroup = new THREE.Group();
  const toes = [];

  Array.of(-1, 1).forEach((side) => {
    const zPos = side * 0.095;
    // Heavy feathered eagle thighs & thick tarsi
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.095, 6, 12), legMat);
    thigh.position.set(-0.01, -0.15, zPos);
    thigh.rotation.z = 0.16;
    const tarsus = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.019, 0.14, 10), footMat);
    tarsus.position.set(-0.02, -0.265, zPos);
    tarsus.rotation.z = 0.08;
    legsGroup.add(thigh, tarsus);

    const footPivot = new THREE.Group();
    footPivot.position.set(-0.02, -0.34, zPos);

    Array.of(-0.32, 0, 0.32).forEach((splay) => {
      const toePivot = new THREE.Group();
      toePivot.rotation.y = splay;
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.074, 4, 8), footMat);
      toe.rotation.z = Math.PI / 2;
      toe.position.set(0.038, 0, 0);
      // Massive grizzly-bear-claw-sized Harpy talons
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.038, 8), talonMat);
      talon.rotation.z = -Math.PI * 0.72;
      talon.position.set(0.078, -0.005, 0);
      toePivot.add(toe, talon);
      footPivot.add(toePivot);
      toes.push({ pivot: toePivot, isRear: false });
    });

    const rearPivot = new THREE.Group();
    const rearToe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.048, 4, 8), footMat);
    rearToe.rotation.z = Math.PI / 2;
    rearToe.position.set(-0.026, 0, 0);
    const rearTalon = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.038, 8), talonMat);
    rearTalon.rotation.z = Math.PI * 0.72;
    rearTalon.position.set(-0.054, -0.005, 0);
    rearPivot.add(rearToe, rearTalon);
    footPivot.add(rearPivot);
    toes.push({ pivot: rearPivot, isRear: true });

    legsGroup.add(footPivot);
  });

  legsGroup.userData.toes = toes;
  return legsGroup;
}

export { buildSlottedFeather };
