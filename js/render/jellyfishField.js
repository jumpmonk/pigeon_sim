import * as THREE from 'three';

const PALETTES = [
  { bell: '#22d3ee', core: '#a5f3fc', tentacle: '#38bdf8' },
  { bell: '#818cf8', core: '#e0e7ff', tentacle: '#a78bfa' },
  { bell: '#2dd4bf', core: '#ccfbf1', tentacle: '#5eead4' },
  { bell: '#f472b6', core: '#fce7f3', tentacle: '#c084fc' }
];

function createJellyfishMesh(palette) {
  const root = new THREE.Group();

  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    new THREE.MeshBasicMaterial({
      color: palette.bell,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  root.add(bell);

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 12, 8),
    new THREE.MeshBasicMaterial({
      color: palette.core,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  core.position.y = 0.28;
  root.add(core);

  const tentacleMat = new THREE.MeshBasicMaterial({
    color: palette.tentacle,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const tentacles = new THREE.Group();
  for (let t = 0; t < 7; t++) {
    const angle = (t / 7) * Math.PI * 2;
    const rad = t === 0 ? 0 : 0.68;
    const len = t === 0 ? 2.8 : 2.1 + (t % 3) * 0.45;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.008, len, 5), tentacleMat);
    cyl.position.set(Math.cos(angle) * rad, -len * 0.5 + 0.08, Math.sin(angle) * rad);
    tentacles.add(cyl);
  }
  root.add(tentacles);

  return { root, bell, tentacles };
}

export class JellyfishField {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.jellies = [];

    for (let i = 0; i < 28; i++) {
      const jf = createJellyfishMesh(PALETTES[i % PALETTES.length]);
      const scale = 1.6 + Math.random() * 2.4;
      // Spawn several jellyfish closer to the launch zone so rotor wash interaction is immediate
      const spread = i < 10 ? 95 : 320;
      const ox = (Math.random() - 0.5) * spread;
      const oy = (i < 10 ? 12 : 14) + Math.random() * (i < 10 ? 28 : 65);
      const oz = (Math.random() - 0.5) * spread;
      jf.root.scale.setScalar(scale);
      jf.root.position.set(ox, oy, oz);
      this.group.add(jf.root);
      this.jellies.push({
        ...jf,
        offsetX: ox,
        baseY: oy,
        offsetZ: oz,
        washX: 0,
        washY: 0,
        washZ: 0,
        velX: 0,
        velY: 0,
        velZ: 0,
        agitation: 0,
        phase: Math.random() * Math.PI * 2,
        swimPhase: Math.random() * Math.PI * 2,
        pulseFreq: 1.4 + Math.random() * 0.9,
        driftFactor: 0.35 + Math.random() * 0.45
      });
    }
  }

  setVisible(v) {
    this.group.visible = Boolean(v);
  }

  update(pilotX, pilotZ, windMph, elapsed, dt, heli = null) {
    if (!this.group.visible) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const drift = Math.max(0.6, windMph * 0.14);

    // Compute rotor wash thrust vector & power from live aircraft telemetry
    const rpmNorm = heli ? Math.max(0, Math.min(1.25, (heli.rpm || 0) / 2150)) : 0;
    const colDeg = heli ? (heli.collectiveDeg || 0) : 0;
    const thrustSign = Math.abs(colDeg) < 0.4 ? 0 : Math.sign(colDeg);
    const washPower = heli && !heli.crashed
      ? (rpmNorm * rpmNorm) * (0.25 + Math.min(1.0, Math.abs(colDeg) / 12.0) * 1.15)
      : 0;

    // Downwash direction points opposite to mast lift direction (reverses on negative collective)
    const mast = heli?.mastWorld || [0, 1, 0];
    const dirSign = thrustSign === 0 ? 1 : thrustSign;
    const washDirX = -mast[0] * dirSign;
    const washDirY = -mast[1] * dirSign;
    const washDirZ = -mast[2] * dirSign;

    const damp = Math.exp(-safeDt * 2.2);
    const springReturn = 1 - Math.exp(-safeDt * 0.55);

    for (let i = 0; i < this.jellies.length; i++) {
      const j = this.jellies[i];
      j.offsetX -= drift * j.driftFactor * safeDt;
      if (j.offsetX < -160) j.offsetX += 320;
      if (j.offsetX > 160) j.offsetX -= 320;

      const curX = pilotX + j.offsetX + j.washX;
      const curY = j.baseY + j.washY;
      const curZ = pilotZ + j.offsetZ + j.washZ;

      let localWash = 0;
      if (heli && washPower > 0.02) {
        const dx = curX - heli.x;
        const dy = curY - heli.y;
        const dz = curZ - heli.z;

        // Axial distance along the rotor slipstream cone & radial distance from jet centerline
        const axial = dx * washDirX + dy * washDirY + dz * washDirZ;
        const perpX = dx - washDirX * axial;
        const perpY = dy - washDirY * axial;
        const perpZ = dz - washDirZ * axial;
        const radial = Math.hypot(perpX, perpY, perpZ);

        // Slipstream cone widens slightly with distance behind the rotor (max reach ~24m)
        const coneRadius = 4.2 + Math.max(0, axial) * 0.34;
        if (axial > -3.5 && axial < 24.0 && radial < coneRadius) {
          const axialFalloff = axial < 0
            ? Math.max(0, 1 + axial / 3.5)
            : Math.max(0, 1 - axial / 24.0);
          const radialFalloff = 1 - (radial / coneRadius);
          localWash = washPower * axialFalloff * (radialFalloff * radialFalloff);

          const invRad = radial > 0.05 ? 1 / radial : 0;
          const pushAccel = localWash * 11.5;
          const radialSpread = localWash * 4.5;

          j.velX += (washDirX * pushAccel + perpX * invRad * radialSpread) * safeDt;
          j.velY += (washDirY * pushAccel + perpY * invRad * radialSpread) * safeDt;
          j.velZ += (washDirZ * pushAccel + perpZ * invRad * radialSpread) * safeDt;
        }
      }

      // Integrate rotor-wash velocity & gently restore neutral buoyancy once out of the wake
      j.velX *= damp;
      j.velY *= damp;
      j.velZ *= damp;

      j.washX = (j.washX + j.velX * safeDt) * (1 - springReturn);
      j.washY = (j.washY + j.velY * safeDt) * (1 - springReturn);
      j.washZ = (j.washZ + j.velZ * safeDt) * (1 - springReturn);

      j.agitation += (Math.min(1.0, localWash * 1.1) - j.agitation) * (1 - Math.exp(-safeDt * 2.2));

      // Accumulate swimPhase incrementally so pulse speed shifts smoothly with zero phase jump
      j.swimPhase += safeDt * (j.pulseFreq + j.agitation * 1.15);
      const cycle = j.swimPhase;
      const pulse = Math.sin(cycle);
      const sway = Math.sin(cycle * 0.65 + j.phase) * j.agitation;

      j.bell.scale.set(
        1.0 + pulse * (0.16 + j.agitation * 0.08),
        1.0 - pulse * (0.14 + j.agitation * 0.09),
        1.0 + pulse * (0.16 + j.agitation * 0.08)
      );
      j.tentacles.scale.set(
        1.0 + pulse * 0.08 + sway * 0.12,
        1.0 + Math.cos(cycle) * 0.08 + j.agitation * 0.14,
        1.0 + pulse * 0.08 - sway * 0.12
      );

      // Tilt jellyfish body away from rotor slipstream velocity
      const tiltX = Math.max(-0.55, Math.min(0.55, j.velZ * 0.14 + sway * 0.08));
      const tiltZ = Math.max(-0.55, Math.min(0.55, -j.velX * 0.14 + sway * 0.08));
      j.root.rotation.set(tiltX, 0, tiltZ);

      j.root.position.set(
        pilotX + j.offsetX + j.washX,
        Math.max(4.0, j.baseY + j.washY + Math.sin(cycle * 0.5) * 1.4),
        pilotZ + j.offsetZ + j.washZ
      );
    }
  }
}
