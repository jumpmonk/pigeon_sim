import * as THREE from 'three';

function createOspreyWingTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3b2b20';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(218, 200, 178, 0.25)';
  g.lineWidth = 2;
  for (let y = 14; y < 190; y += 22) {
    for (let x = 0; x < 256; x += 26) {
      g.beginPath();
      g.arc(x + ((y / 22) % 2) * 13, y, 13, 0.12 * Math.PI, 0.88 * Math.PI);
      g.stroke();
    }
  }
  g.fillStyle = '#1c140f';
  g.fillRect(0, 108, 95, 38);
  for (let y = 175; y < 256; y += 14) {
    g.fillStyle = y % 28 === 0 ? '#241a14' : '#4a382b';
    g.fillRect(0, y, 256, 7);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOspreyBodyTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');

  // Top & bottom halves in UV V space: white belly + dark chocolate mantle
  g.fillStyle = '#f5f2eb';
  g.fillRect(0, 0, 256, 256);

  // Dark brown back mantle across the upper hemisphere
  g.fillStyle = '#3b2b20';
  g.fillRect(48, 0, 160, 256);

  // Smooth feathered transition along flanks
  const flankL = g.createLinearGradient(34, 0, 56, 0);
  flankL.addColorStop(0, 'rgba(59, 43, 32, 0)');
  flankL.addColorStop(1, 'rgba(59, 43, 32, 1)');
  g.fillStyle = flankL;
  g.fillRect(34, 0, 22, 256);

  const flankR = g.createLinearGradient(200, 0, 222, 0);
  flankR.addColorStop(0, 'rgba(59, 43, 32, 1)');
  flankR.addColorStop(1, 'rgba(59, 43, 32, 0)');
  g.fillStyle = flankR;
  g.fillRect(200, 0, 22, 256);

  // Faint brown breast necklace speckles on forward white chest
  g.fillStyle = 'rgba(74, 54, 40, 0.36)';
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 6; col++) {
      g.beginPath();
      g.ellipse(8 + col * 6, 155 + row * 12, 2, 4, 0.15, 0, Math.PI * 2);
      g.ellipse(222 + col * 6, 155 + row * 12, 2, 4, -0.15, 0, Math.PI * 2);
      g.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOspreyHeadTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#2d2018';
  g.fillRect(0, 52, 128, 22);
  g.fillStyle = 'rgba(59, 43, 32, 0.3)';
  for (let i = 0; i < 16; i++) g.fillRect((i * 19) % 120, 12 + (i % 3) * 8, 6, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStreamlinedFuselage(mat) {
  // Smooth aerodynamic teardrop profile from tail root (-0.46) to forward breast (+0.48)
  const pts = [
    new THREE.Vector2(0.001, -0.46),
    new THREE.Vector2(0.042, -0.38),
    new THREE.Vector2(0.088, -0.24),
    new THREE.Vector2(0.132, -0.06),
    new THREE.Vector2(0.152, 0.12),
    new THREE.Vector2(0.144, 0.26),
    new THREE.Vector2(0.112, 0.38),
    new THREE.Vector2(0.062, 0.45),
    new THREE.Vector2(0.001, 0.48)
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  // Rotate lathe Y-axis to +X nose, slightly flatten vertically & laterally for a sleek raptor silhouette
  geo.rotateZ(-Math.PI / 2);
  geo.scale(1.0, 0.88, 0.82);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0.02, 0.02, 0);
  return mesh;
}

function buildSmoothWingPanel(chordRoot, chordTip, span, sweepBack, side, mat) {
  const s = -side;
  const shape = new THREE.Shape();
  shape.moveTo(chordRoot * 0.5, 0);
  shape.bezierCurveTo(
    chordRoot * 0.52, s * span * 0.35,
    chordTip * 0.52 - sweepBack * 0.6, s * span * 0.72,
    chordTip * 0.45 - sweepBack, s * span
  );
  shape.bezierCurveTo(
    -chordTip * 0.2 - sweepBack, s * (span + 0.03),
    -chordTip * 0.55 - sweepBack, s * span * 0.94,
    -chordTip * 0.5 - sweepBack, s * span * 0.85
  );
  shape.bezierCurveTo(
    -chordRoot * 0.48 - sweepBack * 0.4, s * span * 0.45,
    -chordRoot * 0.5, s * span * 0.15,
    -chordRoot * 0.5, 0
  );
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.008,
    bevelSegments: 4,
    curveSegments: 24
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.006, 0);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

export function buildOspreyRig() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ map: createOspreyBodyTexture(), roughness: 0.76, metalness: 0.04 });
  const headMat = new THREE.MeshStandardMaterial({ map: createOspreyHeadTexture(), roughness: 0.70 });
  const wingMat = new THREE.MeshStandardMaterial({ map: createOspreyWingTexture(), roughness: 0.72 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#4a392d', roughness: 0.78 });
  const tailBarMat = new THREE.MeshStandardMaterial({ color: '#231912', roughness: 0.80 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.82 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#16181d', roughness: 0.35, metalness: 0.20 });
  const cereMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.52 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.60 });
  const talonMat = new THREE.MeshStandardMaterial({ color: '#111317', roughness: 0.32 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#a16207', emissiveIntensity: 0.35, roughness: 0.20 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#090b0e' });

  // 1. Sleek tapered lathe fuselage
  group.add(buildStreamlinedFuselage(bodyMat));

  // 2. Smoothly blended neck & sculpted raptor head
  const headGroup = new THREE.Group();
  headGroup.position.set(0.33, 0.095, 0);

  // Smoothly tapered, rounded-base neck collar so no hard cylinder edge shows when extended
  const neckPts = [
    new THREE.Vector2(0.001, -0.18),
    new THREE.Vector2(0.095, -0.15),
    new THREE.Vector2(0.132, -0.08),
    new THREE.Vector2(0.122, 0.00),
    new THREE.Vector2(0.096, 0.08),
    new THREE.Vector2(0.074, 0.15),
    new THREE.Vector2(0.001, 0.17)
  ];
  const neckGeo = new THREE.LatheGeometry(neckPts, 28);
  neckGeo.scale(0.92, 1.0, 0.86);
  neckGeo.computeVertexNormals();
  const neck = new THREE.Mesh(neckGeo, whiteMat);
  neck.position.set(0.05, 0.02, 0);
  neck.rotation.z = -0.62;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.094, 24, 18), headMat);
  head.scale.set(1.36, 0.94, 0.88);
  head.position.set(0.17, 0.135, 0);

  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.11, 14), whiteMat);
  crest.rotation.z = Math.PI * 0.64;
  crest.position.set(0.06, 0.18, 0);

  const cere = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), cereMat);
  cere.scale.set(1.2, 0.88, 1.05);
  cere.position.set(0.27, 0.131, 0);

  const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.023, 0.105, 14), beakMat);
  upperBeak.rotation.z = -Math.PI * 0.56;
  upperBeak.position.set(0.325, 0.121, 0);

  const hookTip = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.042, 12), beakMat);
  hookTip.rotation.z = -Math.PI * 0.88;
  hookTip.position.set(0.37, 0.101, 0);

  headGroup.add(neck, head, crest, cere, upperBeak, hookTip);

  Array.of(-1, 1).forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 12), eyeMat);
    eye.position.set(0.205, 0.151, side * 0.074);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 10), pupilMat);
    pupil.position.set(0.209, 0.151, side * 0.084);
    headGroup.add(eye, pupil);
  });

  group.add(headGroup);

  // 3. Smoothly beveled tail fan
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.40, 0.025, 0);
  tailGroup.rotation.z = 0.04;
  for (let i = -3; i <= 3; i++) {
    const fGeo = new THREE.CapsuleGeometry(0.024, 0.42, 4, 10);
    fGeo.rotateZ(Math.PI / 2);
    fGeo.scale(1.0, 0.18, 1.15);
    const feather = new THREE.Mesh(fGeo, tailMat);
    feather.position.set(-0.21, 0, i * 0.028);
    feather.rotation.y = i * 0.045;

    const tipBand = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.055, 10).rotateZ(Math.PI / 2), tailBarMat);
    tipBand.scale.set(1.0, 0.20, 1.16);
    tipBand.position.set(-0.39, 0, i * 0.028);
    tipBand.rotation.y = i * 0.045;
    tailGroup.add(feather, tipBand);
  }
  group.add(tailGroup);

  // 4. Cambered, beveled M-shaped gull wings with tapered slotted primary feathers
  const buildWing = (side) => {
    const pivot = new THREE.Group();
    // Tuck wing root deep into fuselage shoulder so zero gap opens on upstroke/downstroke
    pivot.position.set(0.14, 0.082, side * 0.055);

    const innerWing = buildSmoothWingPanel(0.40, 0.32, 0.58, -0.05, side, wingMat);
    innerWing.position.set(0, 0.015, 0);
    pivot.add(innerWing);

    // Overlap carpal wrist joint cleanly with inner wing tip
    const outerPivot = new THREE.Group();
    outerPivot.position.set(0.035, 0.015, side * 0.51);

    const wristCap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), wingMat);
    wristCap.scale.set(2.8, 0.35, 1.4);
    outerPivot.add(wristCap);

    const outerWing = buildSmoothWingPanel(0.32, 0.19, 0.56, 0.16, side, wingMat);
    outerPivot.add(outerWing);

    for (let f = 0; f < 5; f++) {
      const len = 0.30 - f * 0.022;
      const pGeo = new THREE.CapsuleGeometry(0.015, len, 4, 8);
      pGeo.rotateZ(Math.PI / 2);
      pGeo.scale(1.0, 0.20, 1.15);
      const pFeather = new THREE.Mesh(pGeo, tailBarMat);
      pFeather.position.set(-0.12 - f * 0.028, -0.004, side * (0.42 + f * 0.025));
      pFeather.rotation.y = side * (0.06 - f * 0.085);
      outerPivot.add(pFeather);
    }
    pivot.add(outerPivot);
    group.add(pivot);
    return { pivot, outerPivot, side };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  // 5. Streamlined feathered thighs, slender tarsi & curved black talons (ground at y = -0.35)
  const legsGroup = new THREE.Group();
  Array.of(-1, 1).forEach((side) => {
    const zPos = side * 0.085;
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.08, 6, 12), whiteMat);
    thigh.position.set(-0.01, -0.15, zPos);
    thigh.rotation.z = 0.14;
    const tarsus = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.15, 10), legMat);
    tarsus.position.set(-0.025, -0.265, zPos);
    tarsus.rotation.z = 0.08;
    legsGroup.add(thigh, tarsus);

    Array.of(-0.30, 0, 0.30).forEach((splay) => {
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.068, 4, 8), legMat);
      toe.rotation.z = Math.PI / 2;
      toe.rotation.y = splay;
      toe.position.set(0.015, -0.345, zPos + Math.sin(splay) * 0.024);
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.024, 8), talonMat);
      talon.rotation.z = -Math.PI * 0.72;
      talon.position.set(0.052, -0.348, zPos + Math.sin(splay) * 0.035);
      legsGroup.add(toe, talon);
    });
    const rearToe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.044, 4, 8), legMat);
    rearToe.rotation.z = Math.PI / 2;
    rearToe.position.set(-0.050, -0.345, zPos);
    const rearTalon = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.024, 8), talonMat);
    rearTalon.rotation.z = Math.PI * 0.72;
    rearTalon.position.set(-0.075, -0.348, zPos);
    legsGroup.add(rearToe, rearTalon);
  });
  group.add(legsGroup);

  return { group, leftWing, rightWing, tailGroup, legsGroup, headGroup };
}

export function updateOspreyRig(rig, heli, dt = 0.016, sticks = null) {
  if (!rig) return;
  const inAir = !heli.grounded && !heli.crashed;
  const colNorm = Math.max(-1, Math.min(1, (heli.collectiveDeg || 0) / 15));
  const rollCmd = Math.max(-1, Math.min(1, sticks?.roll ?? 0));
  const pitchCmd = Math.max(-1, Math.min(1, sticks?.pitch ?? 0));
  const rpmNorm = Math.max(0, Math.min(1.2, (heli.rpm || 0) / 2150));

  const colDrive = Math.max(0, (colNorm + 0.35) / 1.35);
  const flapHz = !inAir ? 0.55 : heli.hold ? 0.42 : (1.45 + Math.pow(colDrive, 1.25) * 5.2) * Math.max(0.35, rpmNorm);
  rig.flapPhase = ((rig.flapPhase || 0) + dt * flapHz * Math.PI * 2) % (Math.PI * 200);
  const phase = rig.flapPhase;

  const isGliding = inAir && (heli.hold || colNorm < -0.25);
  const flapAmp = !inAir ? 0.025 : isGliding ? 0.075 : (0.36 + colDrive * 0.48);
  const wave = Math.sin(phase);
  const wristWave = Math.sin(phase - 0.55);

  Array.of(rig.leftWing, rig.rightWing).forEach((w) => {
    if (!inAir) {
      w.pivot.rotation.x = w.side * -0.18;
      w.pivot.rotation.y = 0;
      w.pivot.rotation.z = -0.14;
      w.outerPivot.rotation.x = w.side * -0.12;
      w.outerPivot.rotation.z = 0;
    } else {
      const rollDihedral = -rollCmd * 0.28;
      const rollFeather = w.side * rollCmd * 0.24;
      const pitchSweep = w.side * pitchCmd * 0.26;
      const pitchAoa = pitchCmd * 0.28;
      const gullArch = isGliding ? w.side * 0.10 : 0;
      const gullDroop = isGliding ? w.side * -0.16 : 0;

      w.pivot.rotation.x = w.side * (wave * flapAmp + 0.08) + rollDihedral + gullArch;
      w.pivot.rotation.y = pitchSweep;
      w.pivot.rotation.z = 0.04 + pitchAoa + rollFeather;
      w.outerPivot.rotation.x = w.side * (wristWave * flapAmp * 0.65) - rollCmd * 0.14 + gullDroop;
      w.outerPivot.rotation.z = pitchAoa * 0.65 + rollFeather * 0.7;
    }
  });

  const tuck = inAir && (heli.airspeed || 0) > 4.5 ? 1.0 : 0.0;
  rig.legsGroup.rotation.z = tuck * -0.95;
  rig.legsGroup.position.x = tuck * -0.10;
  rig.legsGroup.position.y = tuck * 0.08;

  // Extend and lower head/neck forward in flight into a streamlined hunting posture
  const flightPosture = inAir ? 1.0 : 0.0;
  rig.headGroup.position.x = 0.33 + flightPosture * 0.065;
  rig.headGroup.position.y = 0.095 - flightPosture * 0.052 + (inAir ? -wave * 0.010 : Math.sin(phase * 0.5) * 0.006);
  rig.headGroup.rotation.z = -flightPosture * 0.34;
  rig.tailGroup.rotation.z = 0.04 + pitchCmd * 0.34;
  rig.tailGroup.rotation.x = rollCmd * 0.22;
  rig.tailGroup.scale.z = 1.0 + Math.max(0, colNorm) * 0.35 + Math.max(0, pitchCmd) * 0.25;
}
