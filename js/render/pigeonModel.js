import * as THREE from 'three';

function createWingFeatherTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');

  // Blue-gray rock pigeon covert plumage
  g.fillStyle = '#7c8796';
  g.fillRect(0, 0, 256, 256);

  // Subtle feather scallop rows
  g.strokeStyle = 'rgba(52, 60, 72, 0.35)';
  g.lineWidth = 2;
  for (let y = 16; y < 220; y += 22) {
    for (let x = 0; x < 256; x += 28) {
      g.beginPath();
      g.arc(x + ((y / 22) % 2) * 14, y, 14, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
    }
  }

  // Two signature black wing bars across the secondary coverts
  g.fillStyle = '#1b1f26';
  g.fillRect(0, 128, 256, 16);
  g.fillRect(0, 158, 256, 15);

  // Darker slate primary flight tips
  const tipGrad = g.createLinearGradient(0, 185, 0, 256);
  tipGrad.addColorStop(0, 'rgba(38, 44, 54, 0.0)');
  tipGrad.addColorStop(1, 'rgba(26, 30, 38, 0.92)');
  g.fillStyle = tipGrad;
  g.fillRect(0, 185, 256, 71);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNeckIridescenceTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#3a414d');
  grad.addColorStop(0.35, '#2b6e57'); // Iridescent emerald sheen
  grad.addColorStop(0.72, '#6c3b78'); // Iridescent violet-magenta sheen
  grad.addColorStop(1.0, '#7c8796');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildPigeonRig() {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#7c8796', roughness: 0.78, metalness: 0.04 });
  const breastMat = new THREE.MeshStandardMaterial({ color: '#8c96a4', roughness: 0.80 });
  const neckMat = new THREE.MeshStandardMaterial({
    map: createNeckIridescenceTexture(),
    roughness: 0.42,
    metalness: 0.28
  });
  const headMat = new THREE.MeshStandardMaterial({ color: '#3b424e', roughness: 0.68 });
  const wingMat = new THREE.MeshStandardMaterial({
    map: createWingFeatherTexture(),
    roughness: 0.74,
    side: THREE.DoubleSide
  });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#535c69', roughness: 0.8, side: THREE.DoubleSide });
  const tailBandMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.82, side: THREE.DoubleSide });
  const whiteRumpMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.85 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#22262e', roughness: 0.5 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#d96b78', roughness: 0.62 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#9a3412', emissiveIntensity: 0.35, roughness: 0.25 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#090b0e' });

  // 1. Plump aerodynamic torso & breast (+X = forward nose/beak)
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 18), bodyMat);
  torso.scale.set(1.75, 0.96, 0.92);
  torso.position.set(0.02, 0.02, 0);
  group.add(torso);

  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 16), breastMat);
  breast.scale.set(1.25, 1.05, 0.95);
  breast.position.set(0.22, 0.01, 0);
  group.add(breast);

  // White lower-back rump patch (signature Rock Dove trait)
  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), whiteRumpMat);
  rump.scale.set(1.4, 0.55, 0.78);
  rump.position.set(-0.28, 0.07, 0);
  group.add(rump);

  // 2. Iridescent neck & head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.145, 0.22, 18), neckMat);
  neck.position.set(0.34, 0.16, 0);
  neck.rotation.z = -0.35;
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.098, 20, 16), headMat);
  head.scale.set(1.18, 1.0, 0.95);
  head.position.set(0.41, 0.28, 0);
  group.add(head);

  // Beak + fleshy white cere at base of bill
  const cere = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), whiteRumpMat);
  cere.scale.set(1.1, 0.85, 1.15);
  cere.position.set(0.51, 0.275, 0);
  group.add(cere);

  const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.095, 10), beakMat);
  upperBeak.rotation.z = -Math.PI * 0.54;
  upperBeak.position.set(0.56, 0.265, 0);
  group.add(upperBeak);

  // Orange-red pigeon eyes with dark pupils
  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 10), eyeMat);
    eye.position.set(0.44, 0.295, side * 0.078);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.010, 8, 8), pupilMat);
    pupil.position.set(0.444, 0.295, side * 0.089);
    group.add(eye, pupil);
  });

  // 3. Fanned tail feathers with dark terminal band
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.34, 0.03, 0);
  tailGroup.rotation.z = 0.08;
  for (let i = -3; i <= 3; i++) {
    const feather = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.008, 0.055), tailMat);
    feather.position.set(-0.18, 0, i * 0.028);
    feather.rotation.y = i * 0.055;
    const tipBand = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.009, 0.056), tailBandMat);
    tipBand.position.set(-0.36, 0, i * 0.028);
    tipBand.rotation.y = i * 0.055;
    tailGroup.add(feather, tipBand);
  }
  group.add(tailGroup);

  // 4. Articulated Left & Right Wings (with wing bars & primary feathers)
  const buildWing = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.14, 0.11, side * 0.16);

    // Inner wing covert + primary wing plane
    const innerGeo = new THREE.PlaneGeometry(0.38, 0.48, 4, 4);
    innerGeo.rotateX(-Math.PI / 2);
    innerGeo.translate(-0.06, 0, side * 0.24);
    const innerWing = new THREE.Mesh(innerGeo, wingMat);
    pivot.add(innerWing);

    // Outer primary hand + individual splayed primary tip feathers
    const outerPivot = new THREE.Group();
    outerPivot.position.set(-0.04, 0, side * 0.46);
    const outerGeo = new THREE.PlaneGeometry(0.30, 0.44, 3, 3);
    outerGeo.rotateX(-Math.PI / 2);
    outerGeo.translate(-0.06, 0, side * 0.21);
    const outerWing = new THREE.Mesh(outerGeo, wingMat);
    outerPivot.add(outerWing);

    for (let f = 0; f < 5; f++) {
      const pFeather = new THREE.Mesh(new THREE.BoxGeometry(0.24 - f * 0.02, 0.005, 0.036), tailBandMat);
      pFeather.position.set(-0.14 - f * 0.028, 0.002, side * (0.36 + f * 0.022));
      pFeather.rotation.y = side * (-0.12 - f * 0.08);
      outerPivot.add(pFeather);
    }

    pivot.add(outerPivot);
    group.add(pivot);
    return { pivot, outerPivot, side };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  // 5. Coral-pink legs & 4-toed pigeon feet (sitting flush on ground at y = -0.35)
  const legsGroup = new THREE.Group();
  [-1, 1].forEach((side) => {
    const zPos = side * 0.085;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.22, 8), legMat);
    leg.position.set(-0.02, -0.23, zPos);
    leg.rotation.z = 0.12;
    legsGroup.add(leg);

    // 3 forward toes + 1 hallux rear toe at y = -0.345
    [-0.25, 0, 0.25].forEach((splay) => {
      const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.075, 6), legMat);
      toe.rotation.z = Math.PI / 2;
      toe.rotation.y = splay;
      toe.position.set(0.02, -0.345, zPos + Math.sin(splay) * 0.025);
      legsGroup.add(toe);
    });
    const backToe = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.045, 6), legMat);
    backToe.rotation.z = Math.PI / 2;
    backToe.position.set(-0.045, -0.345, zPos);
    legsGroup.add(backToe);
  });
  group.add(legsGroup);

  return { group, leftWing, rightWing, tailGroup, legsGroup, head };
}

export function updatePigeonRig(rig, heli, dt = 0.016, sticks = null) {
  if (!rig) return;
  const inAir = !heli.grounded && !heli.crashed;
  const colNorm = Math.max(-1, Math.min(1, (heli.collectiveDeg || 0) / 15));
  const rollCmd = Math.max(-1, Math.min(1, sticks?.roll ?? 0));
  const pitchCmd = Math.max(-1, Math.min(1, sticks?.pitch ?? 0));
  const rpmNorm = Math.max(0, Math.min(1.2, (heli.rpm || 0) / 2150));

  // Collective pitch & RPM govern wingbeat frequency (gliding on negative pitch / hold, fast beat on positive climb)
  const colDrive = Math.max(0, (colNorm + 0.35) / 1.35);
  const flapHz = !inAir
    ? 0.6
    : heli.hold
      ? 0.45
      : (1.6 + Math.pow(colDrive, 1.25) * 5.8) * Math.max(0.35, rpmNorm);

  rig.flapPhase = ((rig.flapPhase || 0) + dt * flapHz * Math.PI * 2) % (Math.PI * 200);
  const phase = rig.flapPhase;

  // Amplitude expands during power climbs and flattens into a wide dihedral glide when soaring
  const isGliding = inAir && (heli.hold || colNorm < -0.25);
  const flapAmp = !inAir ? 0.025 : isGliding ? 0.08 : (0.36 + colDrive * 0.48);

  const wave = Math.sin(phase);
  const wristWave = Math.sin(phase - 0.55);

  [rig.leftWing, rig.rightWing].forEach((w) => {
    if (!inAir) {
      w.pivot.rotation.x = w.side * -0.18;
      w.pivot.rotation.y = 0;
      w.pivot.rotation.z = -0.14;
      w.outerPivot.rotation.x = w.side * -0.12;
      w.outerPivot.rotation.z = 0;
    } else {
      // Differential roll dihedral + cyclic wing twist (side: -1 = left wing, +1 = right wing)
      const rollDihedral = -rollCmd * 0.28;
      const rollFeather = w.side * rollCmd * 0.24;

      // Pitch cyclic sweeps wings forward & pitches leading edge up on aft flare, or sweeps back on nose-down stoop
      const pitchSweep = w.side * pitchCmd * 0.26;
      const pitchAoa = pitchCmd * 0.28;

      w.pivot.rotation.x = w.side * (wave * flapAmp + 0.08) + rollDihedral;
      w.pivot.rotation.y = pitchSweep;
      w.pivot.rotation.z = 0.04 + pitchAoa + rollFeather;

      w.outerPivot.rotation.x = w.side * (wristWave * flapAmp * 0.65) - rollCmd * 0.14;
      w.outerPivot.rotation.z = pitchAoa * 0.65 + rollFeather * 0.7;
    }
  });

  // Tuck pink legs back in fast forward flight; extend for landing
  const tuck = inAir && (heli.airspeed || 0) > 4.5 ? 1.0 : 0.0;
  rig.legsGroup.rotation.z = tuck * -0.95;
  rig.legsGroup.position.x = tuck * -0.10;
  rig.legsGroup.position.y = tuck * 0.08;

  // Head stabilization & fanned tail elevator/rudder articulation
  rig.head.position.y = 0.28 + (inAir ? -wave * 0.012 : Math.sin(phase * 0.5) * 0.008);
  rig.tailGroup.rotation.z = 0.08 + pitchCmd * 0.34;
  rig.tailGroup.rotation.x = rollCmd * 0.22;
  rig.tailGroup.scale.z = 1.0 + Math.max(0, colNorm) * 0.35 + Math.max(0, pitchCmd) * 0.25;
}