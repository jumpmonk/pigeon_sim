import * as THREE from 'three';

// Cross-section stations along spine from tail base (x = -0.25) through chest/shoulders to flat-faced head (x = +0.255)
const STATIONS = [
  { x: -0.225, cy:  0.018, ry: 0.002, rz: 0.002, v: 0.00 },
  { x: -0.215, cy:  0.018, ry: 0.032, rz: 0.058, v: 0.05 }, // Broad squared tail root (no pointed nipple)
  { x: -0.150, cy:  0.014, ry: 0.056, rz: 0.076, v: 0.22 }, // Linear cone taper
  { x: -0.060, cy:  0.010, ry: 0.082, rz: 0.094, v: 0.42 }, // Linear cone taper
  { x:  0.040, cy:  0.014, ry: 0.104, rz: 0.108, v: 0.60 }, // Broadest chest & shoulders
  { x:  0.130, cy:  0.024, ry: 0.110, rz: 0.114, v: 0.74 }, // Continuous shoulder-to-head cone (no neck pinch)
  { x:  0.195, cy:  0.036, ry: 0.114, rz: 0.128, v: 0.84 }, // Broad facial ruff
  { x:  0.228, cy:  0.038, ry: 0.108, rz: 0.124, v: 0.90 }, // Wide heart-shaped anterior facial plane
  { x:  0.242, cy:  0.036, ry: 0.068, rz: 0.082, v: 0.96 },
  { x:  0.246, cy:  0.034, ry: 0.001, rz: 0.001, v: 1.00 }
];

function sampleStation(t) {
  const scaled = Math.max(0, Math.min(1, t)) * (STATIONS.length - 1);
  const idx = Math.min(STATIONS.length - 2, Math.floor(scaled));
  const f = scaled - idx;
  const s = f * f * (3 - 2 * f);
  const a = STATIONS[idx];
  const b = STATIONS[idx + 1];
  return {
    x: a.x + (b.x - a.x) * f,
    cy: a.cy + (b.cy - a.cy) * s,
    ry: a.ry + (b.ry - a.ry) * s,
    rz: a.rz + (b.rz - a.rz) * s,
    v: a.v + (b.v - a.v) * f
  };
}

function computeNeckWeights(x) {
  // Bone 0 = bodyBone, Bone 1 = neckBone (x=0.125), Bone 2 = headBone (x=0.185)
  if (x <= 0.06) return [0, 1, 2, 0, 1.0, 0.0, 0.0, 0];
  if (x <= 0.145) {
    const u = (x - 0.06) / 0.085;
    const wNeck = u * u * (3 - 2 * u);
    return [0, 1, 2, 0, 1.0 - wNeck, wNeck, 0.0, 0];
  }
  if (x <= 0.205) {
    const u = (x - 0.145) / 0.060;
    const wHead = u * u * (3 - 2 * u);
    return [0, 1, 2, 0, 0.0, 1.0 - wHead, wHead, 0];
  }
  return [0, 1, 2, 0, 0.0, 0.0, 1.0, 0];
}

export function buildUnifiedOwlBody(bodyMat, beakMat, eyeMat) {
  const segsU = 44; // Circumference segments
  const segsV = 42; // Longitudinal spine segments

  const positions = [];
  const uvs = [];
  const skinIndices = [];
  const skinWeights = [];
  const indices = [];

  for (let iv = 0; iv <= segsV; iv++) {
    const t = iv / segsV;
    const st = sampleStation(t);

    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU;
      // theta = 0 is dorsal top (+Y), theta = PI is ventral bottom (-Y), theta = +-PI/2 are sides (+-Z)
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let x = st.x;
      const y = st.cy + cosT * st.ry;
      const z = sinT * st.rz;

      // Flatten anterior head plane & sculpt concave facial bowls + Y-shaped nasal ridge (v > 0.76)
      if (st.v > 0.76) {
        const faceBlend = Math.min(1.0, (st.v - 0.76) / 0.14);
        const dy = y - 0.036;
        const dz = z;

        // Two concave parabolic acoustic bowls centered on the eyes (dy = +0.006, dz = +-0.036)
        const dLeftSq = Math.pow((dy - 0.006) / 0.044, 2) + Math.pow((dz + 0.036) / 0.042, 2);
        const dRightSq = Math.pow((dy - 0.006) / 0.044, 2) + Math.pow((dz - 0.036) / 0.042, 2);
        const bowlHollow = -0.014 * (Math.exp(-dLeftSq * 1.4) + Math.exp(-dRightSq * 1.4));

        // Proud Y-shaped feathered brow & nasal crest along midline (dz = 0)
        const browSpread = 0.013 + Math.max(0, dy) * 0.36;
        const crestWave = Math.exp(-Math.pow(dz / browSpread, 2));
        const vertEnv = Math.exp(-Math.pow((dy - 0.008) / 0.055, 2));
        const nasalCrest = 0.017 * crestWave * vertEnv;

        // Subtle outer facial-ruff bevel around perimeter
        const rDisc = Math.hypot(dy / 0.095, dz / 0.108);
        const ruffRim = 0.005 * Math.exp(-Math.pow((rDisc - 0.88) / 0.14, 2));

        x += (bowlHollow + nasalCrest + ruffRim) * faceBlend;

        // Map anterior face UVs cleanly onto the painted heart facial disc (center u=0.5, v=0.84)
        if (st.v >= 0.80) {
          const mapBlend = Math.min(1.0, (st.v - 0.80) / 0.08);
          const faceU = 0.5 + (dz / 0.116) * 0.195;
          const faceV = 0.84 + (dy / 0.102) * 0.145;
          const finalU = u * (1 - mapBlend) + faceU * mapBlend;
          const finalV = st.v * (1 - mapBlend) + faceV * mapBlend;
          positions.push(x, y, z);
          uvs.push(finalU, finalV);
          const sk = computeNeckWeights(x);
          skinIndices.push(sk[0], sk[1], sk[2], sk[3]);
          skinWeights.push(sk[4], sk[5], sk[6], sk[7]);
          continue;
        }
      }

      positions.push(x, y, z);
      uvs.push(u, st.v);
      const sk = computeNeckWeights(x);
      skinIndices.push(sk[0], sk[1], sk[2], sk[3]);
      skinWeights.push(sk[4], sk[5], sk[6], sk[7]);
    }
  }

  const row = segsU + 1;
  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = (iv + 1) * row + iu;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // 3-Bone Spine & Cervical Skeleton (smoothly deforms neck/shoulders when head turns)
  const bodyBone = new THREE.Bone();
  const neckBone = new THREE.Bone();
  const headBone = new THREE.Bone();

  neckBone.position.set(0.115, 0.018, 0);
  headBone.position.set(0.065, 0.016, 0); // World rest position = (0.180, 0.047, 0)

  bodyBone.add(neckBone);
  neckBone.add(headBone);

  const skeleton = new THREE.Skeleton([bodyBone, neckBone, headBone]);
  const mesh = new THREE.SkinnedMesh(geo, bodyMat);
  mesh.add(bodyBone);
  mesh.bind(skeleton);
  mesh.frustumCulled = false;

  // Attach downward-pointing hooked ivory bill & deep-set dark eyes directly to headBone
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.010, 0.040, 10), beakMat);
  beak.scale.set(1.15, 1.0, 0.78);
  beak.rotation.z = -Math.PI * 0.93;
  beak.position.set(0.078, -0.024, 0);
  headBone.add(beak);

  Array.of(-1, 1).forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 14), eyeMat);
    eye.scale.set(0.78, 0.94, 0.90);
    eye.position.set(0.067, 0.011, side * 0.041);
    headBone.add(eye);
  });

  return { mesh, bodyBone, neckBone, headBone };
}

export function buildOwlWing(side, upperMat, underMat) {
  const span = 1.04;
  const wristFrac = 0.45;
  const segsU = 38;
  const segsV = 14;

  const positions = [];
  const uvs = [];
  const skinIndices = [];
  const skinWeights = [];
  const indices = [];

  // Smooth, unbroken elliptical Barn Owl wing planform (zero spiky finger tips or scalloped trailing edge)
  const evalStation = (t) => {
    const clampedT = Math.max(0, Math.min(1, t));
    const z = side * t * span;
    let chord, xLead, archY, sparThick;
    if (clampedT <= wristFrac) {
      const u = clampedT / wristFrac;
      const midSwelling = Math.sin(Math.pow(u, 0.78) * Math.PI) * 0.068;
      const wristKnuckle = Math.exp(-Math.pow((u - 1.0) / 0.18, 2)) * 0.012;
      chord = 0.36 + 0.05 * u + midSwelling;
      xLead = 0.130 - 0.015 * u + wristKnuckle;
      archY = u * 0.034;
      sparThick = 0.044 * (1 - u * 0.24) + wristKnuckle * 0.5;
    } else {
      const u = (clampedT - wristFrac) / (1.0 - wristFrac);
      const roundTip = Math.pow(Math.max(0, 1 - Math.pow(u, 2.0)), 0.44);
      chord = 0.455 * roundTip;
      xLead = 0.115 - 0.22 * Math.pow(u, 1.50);
      archY = 0.034 + u * 0.012;
      sparThick = 0.032 * Math.pow(1 - u, 1.15);
    }
    return { z, chord, xLead, archY, sparThick };
  };

  const computeSkin = (t) => {
    if (t <= 0.34) return Array.of(0, 1, 0, 0, 1, 0, 0, 0);
    if (t < 0.58) {
      const u = (t - 0.34) / 0.24;
      const w1 = u * u * (3 - 2 * u);
      return Array.of(0, 1, 0, 0, 1 - w1, w1, 0, 0);
    }
    if (t < 0.86) return Array.of(1, 2, 0, 0, 1, 0, 0, 0);
    const u = (t - 0.86) / 0.14;
    const w2 = u * u * (3 - 2 * u);
    return [1, 2, 0, 0, 1 - w2, w2, 0, 0];
  };

  const addSurface = (isUpper) => {
    const baseVertex = positions.length / 3;
    for (let iu = 0; iu <= segsU; iu++) {
      const t = -0.045 + (iu / segsU) * 1.045;
      const { z, chord, xLead, archY, sparThick } = evalStation(t);
      const sk = computeSkin(t);

      for (let iv = 0; iv <= segsV; iv++) {
        const cFrac = iv / segsV;
        const x = xLead - cFrac * chord;
        const camber = Math.sin(Math.pow(cFrac, 0.60) * Math.PI) * 0.046 * (1 - Math.max(0, t) * 0.22);
        // Pronounced musculoskeletal bone/muscle spar peaking at ~16% chord, tapering into thin flight feathers aft
        // Blunt muscular bullnose leading edge (peaking at 14% chord) with deep forearm volume
        const leadNose = Math.pow(Math.sin(Math.min(1, cFrac / 0.28) * Math.PI * 0.5), 0.38);
        const aftTaper = Math.pow(Math.max(0, 1 - Math.max(0, cFrac - 0.14) / 0.86), 1.85);
        const sparEnv = leadNose * aftTaper;
        const y = archY + camber + (isUpper ? sparThick * 0.52 * sparEnv : -sparThick * 0.48 * sparEnv);

        positions.push(x, y, z);
        uvs.push(Math.max(0, t) * 0.98, 1.0 - cFrac);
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
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));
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

  const skeleton = new THREE.Skeleton([shoulderBone, wristBone, tipBone]);
  const mesh = new THREE.SkinnedMesh(geo, [upperMat, underMat]);
  const trisPerSurface = segsU * segsV * 6;
  geo.addGroup(0, trisPerSurface, 0);
  geo.addGroup(trisPerSurface, trisPerSurface, 1);

  mesh.add(shoulderBone);
  mesh.bind(skeleton);
  mesh.frustumCulled = false;

  return { mesh, shoulderBone, wristBone, tipBone };
}
