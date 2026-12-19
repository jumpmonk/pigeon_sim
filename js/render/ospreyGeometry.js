import * as THREE from 'three';

export function buildContinuousSkinnedWing(side, upperMat, underMat) {
  const span = 1.06;
  const wristFrac = 0.48;
  const isMobile = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
  const segsU = isMobile ? 28 : 48;
  const segsV = isMobile ? 10 : 18;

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
      // Narrower root chord (~0.29m) that swells gently into the secondary curve (~0.35m) before the carpal wrist (0.31m)
      const rootPinch = Math.sin(Math.pow(u, 0.72) * Math.PI) * 0.055;
      chord = 0.29 + 0.02 * u + rootPinch;
      xLead = 0.17 - 0.04 * u;
      archY = u * 0.045;
      sparThick = 0.022 * (1 - u * 0.22);
    } else {
      const u = (t - wristFrac) / (1.0 - wristFrac);
      chord = 0.31 * (1 - u * 0.86);
      xLead = 0.13 - 0.25 * Math.pow(u, 1.15);
      archY = 0.045 + u * 0.015;
      sparThick = 0.017 * (1 - u * 0.80);
    }
    return { z, chord, xLead, archY, sparThick };
  };

  const computeSkin = (t) => {
    if (t <= 0.42) return Array.of(0, 1, 0, 0, 1, 0, 0, 0);
    if (t < 0.54) {
      const u = (t - 0.42) / 0.12;
      const w1 = u * u * (3 - 2 * u);
      return Array.of(0, 1, 0, 0, 1 - w1, w1, 0, 0);
    }
    if (t < 0.85) return Array.of(1, 2, 0, 0, 1, 0, 0, 0);
    const u = (t - 0.85) / 0.15;
    const w2 = u * u * (3 - 2 * u);
    return Array.of(1, 2, 0, 0, 1 - w2, w2, 0, 0);
  };

  const addSurface = (isUpper) => {
    const baseVertex = positions.length / 3;
    for (let iu = 0; iu <= segsU; iu++) {
      const t = -0.06 + (iu / segsU) * 1.06;
      const { z, chord, xLead, archY, sparThick } = evalStation(t);
      const sk = computeSkin(t);

      for (let iv = 0; iv <= segsV; iv++) {
        const cFrac = iv / segsV;
        const microFeather = cFrac > 0.90 ? Math.sin(t * Math.PI * 26) * 0.0025 : 0;
        const x = xLead - cFrac * chord + microFeather;

        // Airfoil camber + forward-peaked musculoskeletal leading-edge spar (peaks at 22% chord)
        const camber = Math.sin(Math.pow(cFrac, 0.68) * Math.PI) * 0.028 * (1 - t * 0.35);
        const sparEnvelope = Math.pow(Math.sin(Math.pow(cFrac, 0.42) * Math.PI), 1.35);
        const upperThick = sparThick * sparEnvelope;
        const lowerThick = sparThick * 0.32 * sparEnvelope;

        const y = archY + camber + (isUpper ? upperThick : -lowerThick);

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

export function buildSlottedFeather(length, width, curveUp, mat) {
  const segs = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const taper = Math.sin(Math.pow(1 - t, 0.72) * Math.PI * 0.5);
    const halfW = width * 0.5 * Math.max(0.05, taper);
    const x = t * length;
    const y = Math.pow(t, 1.9) * curveUp;
    const zCurve = Math.pow(t, 1.6) * -0.022;
    positions.push(x, y, zCurve - halfW, x, y, zCurve + halfW);
    uvs.push(0, 1 - t, 1, 1 - t);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

export function buildFuselage(mat) {
  // Sleek, streamlined Osprey torso (-0.38 tail base to +0.37 throat/neck blend)
  const pts = [
    new THREE.Vector2(0.001, -0.38),
    new THREE.Vector2(0.040, -0.30),
    new THREE.Vector2(0.076, -0.18),
    new THREE.Vector2(0.112, -0.04),
    new THREE.Vector2(0.132,  0.09),
    new THREE.Vector2(0.122,  0.20),
    new THREE.Vector2(0.092,  0.29),
    new THREE.Vector2(0.056,  0.34),
    new THREE.Vector2(0.001,  0.37)
  ];
  const geo = new THREE.LatheGeometry(pts, 36);
  geo.rotateZ(-Math.PI / 2);

  // Asymmetric sculpting: sleek lateral width, gentle pectoral keel depth, smooth neck taper
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const t = Math.max(0, Math.min(1, (x + 0.38) / 0.75)); // 0 = tail, 1 = chest
    const chestWeight = Math.sin(Math.pow(t, 1.35) * Math.PI);

    if (y >= 0) {
      y *= 0.78;
    } else {
      // Moderate pectoral depth without bulbous overhang
      const keelFactor = 0.84 + chestWeight * 0.24 - (1 - t) * 0.14;
      y *= keelFactor;
    }

    // Slender, aerodynamic lateral profile (~26% slimmer across the chest)
    z *= (0.74 + chestWeight * 0.04) * (y < 0 ? 0.88 : 1.0);

    const centerlineY = (t - 0.5) * 0.028 - Math.sin(t * Math.PI) * 0.010;
    pos.setXYZ(i, x, y + centerlineY, z);
  }

  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0.01, 0.02, 0);
  return mesh;
}

export function buildOspreyLegs(whiteMat, legMat, talonMat) {
  const legsGroup = new THREE.Group();
  const toes = [];

  Array.of(-1, 1).forEach((side) => {
    const zPos = side * 0.085;
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.027, 0.085, 6, 12), whiteMat);
    thigh.position.set(-0.01, -0.15, zPos);
    thigh.rotation.z = 0.14;
    const tarsus = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.15, 10), legMat);
    tarsus.position.set(-0.025, -0.265, zPos);
    tarsus.rotation.z = 0.08;
    legsGroup.add(thigh, tarsus);

    const footPivot = new THREE.Group();
    footPivot.position.set(-0.025, -0.345, zPos);

    Array.of(-0.30, 0, 0.30).forEach((splay) => {
      const toePivot = new THREE.Group();
      toePivot.rotation.y = splay;
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.068, 4, 8), legMat);
      toe.rotation.z = Math.PI / 2;
      toe.position.set(0.036, 0, 0);
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.026, 8), talonMat);
      talon.rotation.z = -Math.PI * 0.72;
      talon.position.set(0.072, -0.003, 0);
      toePivot.add(toe, talon);
      footPivot.add(toePivot);
      toes.push({ pivot: toePivot, isRear: false, splay });
    });

    const rearPivot = new THREE.Group();
    const rearToe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.044, 4, 8), legMat);
    rearToe.rotation.z = Math.PI / 2;
    rearToe.position.set(-0.024, 0, 0);
    const rearTalon = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.026, 8), talonMat);
    rearTalon.rotation.z = Math.PI * 0.72;
    rearTalon.position.set(-0.048, -0.003, 0);
    rearPivot.add(rearToe, rearTalon);
    footPivot.add(rearPivot);
    toes.push({ pivot: rearPivot, isRear: true, splay: 0 });

    legsGroup.add(footPivot);
  });

  legsGroup.userData.toes = toes;
  return legsGroup;
}

export function buildLoftedWingPanel(opts, side, upperMat, underMat) {
  const { span, chordRoot, chordTip, sweepBack, leadCurve, archY, uStart, uEnd } = opts;
  const segsU = 22;
  const segsV = 14;
  const s = side;

  const buildSurface = (isUpper) => {
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iu = 0; iu <= segsU; iu++) {
      const t = iu / segsU;
      const z = s * t * span;
      const chord = chordRoot + (chordTip - chordRoot) * Math.pow(t, 0.92);
      const bow = Math.sin(t * Math.PI) * (leadCurve || 0);
      const xLead = chordRoot * 0.45 - sweepBack * Math.pow(t, 1.25) + bow;
      const ySpanArch = Math.sin(t * Math.PI * 0.85) * archY;

      for (let iv = 0; iv <= segsV; iv++) {
        const cFrac = iv / segsV;
        const microFeather = cFrac > 0.92 ? Math.sin(t * Math.PI * 18) * 0.0022 : 0;
        const x = xLead - cFrac * chord + microFeather;
        const camber = Math.sin(Math.pow(cFrac, 0.72) * Math.PI) * 0.024 * (1 - t * 0.4);
        const halfThick = Math.sin(Math.pow(cFrac, 0.55) * Math.PI) * 0.014 * (1 - t * 0.5);
        const y = ySpanArch + camber + (isUpper ? halfThick : -halfThick * 0.45);

        positions.push(x, y, z);
        uvs.push(uStart + t * (uEnd - uStart), 1.0 - cFrac);
      }
    }

    const row = segsV + 1;
    for (let iu = 0; iu < segsU; iu++) {
      for (let iv = 0; iv < segsV; iv++) {
        const a = iu * row + iv;
        const b = a + 1;
        const c = (iu + 1) * row + iv;
        const d = c + 1;
        if ((isUpper && side < 0) || (!isUpper && side > 0)) {
          indices.push(a, c, b, b, c, d);
        } else {
          indices.push(a, b, c, b, d, c);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, isUpper ? upperMat : underMat);
  };

  const panel = new THREE.Group();
  panel.add(buildSurface(true), buildSurface(false));
  return panel;
}

export function applyWingThermalCamber(wing, camberAmt = 0) {
  const geo = wing?.mesh?.geometry;
  const pos = geo?.attributes?.position;
  const uv = geo?.attributes?.uv;
  if (!pos || !uv) return;
  if (!geo.userData.basePositions) {
    geo.userData.basePositions = new Float32Array(pos.array);
  }
  const base = geo.userData.basePositions;
  const c = Math.max(-0.4, Math.min(1.2, Number(camberAmt) || 0));
  if (Math.abs((geo.userData.lastCamber ?? -9) - c) < 0.005) return;
  geo.userData.lastCamber = c;

  const amp = (wing.camberScale ?? 0.024) * 2.4;
  for (let i = 0; i < pos.count; i++) {
    const t = uv.getX(i);
    const cFrac = 1.0 - uv.getY(i);
    const spanEnv = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI * 0.94);
    const archBoost = Math.sin(Math.pow(cFrac, 0.72) * Math.PI) * amp * c * spanEnv;
    const flapHinge = Math.max(0, (cFrac - 0.45) / 0.55);
    const trailDroop = Math.pow(flapHinge, 1.35) * (amp * 1.15) * c * spanEnv;
    pos.setY(i, base[i * 3 + 1] + archBoost - trailDroop);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}
