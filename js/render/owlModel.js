import * as THREE from 'three';
import { createOwlTextures } from './owlTextures.js';
import { buildHarpyWing, buildSlottedFeather } from './harpyGeometry.js';

function buildSculptedFacialDisc(faceMat) {
  const rings = 18;
  const segs = 48;
  const pos = [];
  const uvs = [];
  const idx = [];

  // Heart outline in (z, y) coordinates at radial parameter r = 1
  const heartEdge = (theta) => {
    const z = 0.104 * Math.sin(theta);
    const y = 0.098 * Math.cos(theta);
    return { y, z };
  };

  for (let rStep = 0; rStep <= rings; rStep++) {
    const r = rStep / rings;
    for (let sStep = 0; sStep <= segs; sStep++) {
      const theta = (sStep / segs) * Math.PI * 2;
      const edge = heartEdge(theta);
      const y = edge.y * r;
      const z = edge.z * r;

      // Base cranium ellipsoid curvature
      const rEllipSq = Math.min(0.94, (y / 0.100) * (y / 0.100) + (z / 0.106) * (z / 0.106));
      const baseX = 0.076 * Math.sqrt(1.0 - rEllipSq) + 0.014;
      const dLeftSq = Math.pow((y - 0.008) / 0.048, 2) + Math.pow((z + 0.036) / 0.045, 2);
      const dRightSq = Math.pow((y - 0.008) / 0.048, 2) + Math.pow((z - 0.036) / 0.045, 2);
      const bowlDish = -0.011 * (Math.exp(-dLeftSq * 1.4) + Math.exp(-dRightSq * 1.4));
      const browFlare = 0.014 + Math.max(0, y) * 0.38;
      const crestProfile = Math.exp(-Math.pow(z / browFlare, 2));
      const vertEnvelope = Math.exp(-Math.pow((y - 0.010) / 0.060, 2)) * (1.0 - Math.pow(r, 4) * 0.55);
      const nasalCrest = 0.018 * crestProfile * vertEnvelope;
      const rimRoll = 0.004 * Math.exp(-Math.pow((r - 0.86) / 0.10, 2));
      const edgeTuck = -0.018 * Math.pow(r, 3.0);
      const x = baseX + bowlDish + nasalCrest + rimRoll + edgeTuck;
      pos.push(x, y, z);
      uvs.push((z + 0.104) / 0.208, (y + 0.098) / 0.196);
    }
  }

  const stride = segs + 1;
  for (let rStep = 0; rStep < rings; rStep++) {
    for (let sStep = 0; sStep < segs; sStep++) {
      const a = rStep * stride + sStep;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      idx.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, faceMat);
}

export function buildOwlRig() {
  const tex = createOwlTextures();
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ map: tex.body, roughness: 0.88 });
  const headMat = new THREE.MeshStandardMaterial({ map: tex.headHood, roughness: 0.88 });
  const faceMat = new THREE.MeshStandardMaterial({ map: tex.faceDisc, roughness: 0.84, side: THREE.FrontSide });
  const upperWingMat = new THREE.MeshStandardMaterial({ map: tex.upperWing, roughness: 0.88 });
  const underWingMat = new THREE.MeshStandardMaterial({ map: tex.underWing, roughness: 0.88 });
  const primaryMat = new THREE.MeshStandardMaterial({ map: tex.primary, roughness: 0.88, side: THREE.DoubleSide });
  const legMat = new THREE.MeshStandardMaterial({ color: '#f6f2e9', roughness: 0.90 });
  const footMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.65 });
  const talonMat = new THREE.MeshStandardMaterial({ color: '#181b22', roughness: 0.28 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#e6cfc1', roughness: 0.45 });
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: '#090b10', roughness: 0.08, clearcoat: 0.9 });

  // 1. Plump, seamless Barn Owl torso (broad chest shoulders tapering smoothly to tail)
  const pts = [
    new THREE.Vector2(0.001, -0.25),
    new THREE.Vector2(0.048, -0.18),
    new THREE.Vector2(0.098, -0.06),
    new THREE.Vector2(0.126,  0.07),
    new THREE.Vector2(0.116,  0.16),
    new THREE.Vector2(0.088,  0.22),
    new THREE.Vector2(0.001,  0.25)
  ];
  const torsoGeo = new THREE.LatheGeometry(pts, 28);
  torsoGeo.rotateZ(-Math.PI / 2);
  torsoGeo.scale(1.0, 0.95, 0.95);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.position.set(0.0, 0.005, 0);
  group.add(torso);

  // 2. Large, broad owl head nestled flush into the shoulders (no thin neck step)
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0.148, 0.032, 0);

  const headGroup = new THREE.Group();
  const craniumGeo = new THREE.SphereGeometry(0.118, 28, 22);
  const cPos = craniumGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    let x = cPos.getX(i);
    let y = cPos.getY(i);
    let z = cPos.getZ(i);
    // Flatten front face (x > 0) and sweep rear crown (x < 0) smoothly back into the body/shoulders
    if (x > 0) {
      x *= 0.78;
    } else {
      x *= 1.48;
      y *= 1.04;
      z *= 1.05;
    }
    // Widen cheeks slightly to match the broad facial disc
    z *= 1.10;
    y *= 0.96;
    cPos.setXYZ(i, x, y, z);
  }
  craniumGeo.computeVertexNormals();
  const cranium = new THREE.Mesh(craniumGeo, headMat);
  headGroup.add(cranium);

  const heartDisc = buildSculptedFacialDisc(faceMat);
  headGroup.add(heartDisc);

  // Downward-curving hooked pale-ivory owl beak emerging from beneath the sculpted nasal crest
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.010, 0.042, 10), beakMat);
  beak.scale.set(1.15, 1.0, 0.78);
  beak.rotation.z = -Math.PI * 0.93;
  beak.position.set(0.102, -0.030, 0);
  headGroup.add(beak);

  // Deep-set dark eyes tucked into the facial disc grooves
  Array.of(-1, 1).forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 12), eyeMat);
    eye.scale.set(0.75, 0.92, 0.88);
    eye.position.set(0.088, 0.008, side * 0.043);
    headGroup.add(eye);
  });

  neckPivot.add(headGroup);
  group.add(neckPivot);

  // 3. Compact, slightly notched silent tail fan
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.20, 0.012, 0);
  const tailFeathers = [];
  for (let i = 0; i < 10; i++) {
    const norm = (i / 9) * 2 - 1;
    const fMesh = buildSlottedFeather(0.24 - Math.abs(norm) * 0.012, 0.044, -0.006, primaryMat);
    fMesh.rotation.y = Math.PI + norm * 0.20;
    fMesh.position.set(0.01, (1 - Math.abs(norm)) * 0.005, norm * 0.022);
    tailGroup.add(fMesh);
    tailFeathers.push({ mesh: fMesh, norm });
  }
  group.add(tailGroup);

  // 4. Proportionate, broad rounded Barn Owl wings (~0.66m half-span, soft gull arch)
  const buildWing = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.025, 0.032, side * 0.076);

    const skinned = buildHarpyWing(side, upperWingMat, underWingMat);
    skinned.mesh.scale.set(0.56, 0.78, 0.46);
    pivot.add(skinned.mesh);

    const primaryTips = [];
    for (let f = 0; f < 5; f++) {
      const pBlade = buildSlottedFeather(0.36 - f * 0.024, 0.052 - f * 0.002, 0.028 - f * 0.002, primaryMat);
      pBlade.position.set(0.048 - f * 0.020, 0.001, -side * (0.016 + f * 0.007));
      const baseYaw = -side * (Math.PI * 0.5 - 0.16 + f * 0.08);
      pBlade.rotation.y = baseYaw;
      skinned.tipBone.add(pBlade);
      primaryTips.push({ mesh: pBlade, baseYaw, idx: f });
    }

    group.add(pivot);
    return {
      mesh: skinned.mesh,
      camberScale: 0.026,
      pivot,
      outerPivot: skinned.wristBone,
      tipBone: skinned.tipBone,
      primaryTips,
      side
    };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  // 5. Long feathered legs (tucked cleanly under tail in free flight)
  const legsGroup = new THREE.Group();
  const toes = [];
  Array.of(-1, 1).forEach((side) => {
    const zPos = side * 0.058;
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.07, 6, 10), legMat);
    thigh.position.set(-0.01, -0.10, zPos);
    const tarsus = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.14, 10), legMat);
    tarsus.position.set(-0.015, -0.21, zPos);
    legsGroup.add(thigh, tarsus);

    const footPivot = new THREE.Group();
    footPivot.position.set(-0.015, -0.285, zPos);
    Array.of(-0.28, 0, 0.28).forEach((splay) => {
      const toePivot = new THREE.Group();
      toePivot.rotation.y = splay;
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0035, 0.046, 4, 8), footMat);
      toe.rotation.z = Math.PI / 2;
      toe.position.set(0.024, 0, 0);
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.0035, 0.018, 8), talonMat);
      talon.rotation.z = -Math.PI * 0.72;
      talon.position.set(0.048, -0.002, 0);
      toePivot.add(toe, talon);
      footPivot.add(toePivot);
      toes.push({ pivot: toePivot, isRear: false });
    });
    legsGroup.add(footPivot);
  });
  legsGroup.userData.toes = toes;
  group.add(legsGroup);

  return { group, leftWing, rightWing, tailGroup, tailFeathers, legsGroup, neckPivot, headGroup };
}
