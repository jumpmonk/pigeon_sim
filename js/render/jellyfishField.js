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
      const ox = (Math.random() - 0.5) * 320;
      const oy = 14 + Math.random() * 65;
      const oz = (Math.random() - 0.5) * 320;
      jf.root.scale.setScalar(scale);
      jf.root.position.set(ox, oy, oz);
      this.group.add(jf.root);
      this.jellies.push({
        ...jf,
        offsetX: ox,
        baseY: oy,
        offsetZ: oz,
        phase: Math.random() * Math.PI * 2,
        pulseFreq: 1.4 + Math.random() * 0.9,
        driftFactor: 0.35 + Math.random() * 0.45
      });
    }
  }

  setVisible(v) {
    this.group.visible = Boolean(v);
  }

  update(pilotX, pilotZ, windMph, elapsed, dt) {
    if (!this.group.visible) return;
    const drift = Math.max(0.6, windMph * 0.14);
    for (let i = 0; i < this.jellies.length; i++) {
      const j = this.jellies[i];
      j.offsetX -= drift * j.driftFactor * dt;
      if (j.offsetX < -160) j.offsetX += 320;
      if (j.offsetX > 160) j.offsetX -= 320;

      const cycle = elapsed * j.pulseFreq + j.phase;
      const pulse = Math.sin(cycle);
      j.bell.scale.set(1.0 + pulse * 0.16, 1.0 - pulse * 0.14, 1.0 + pulse * 0.16);
      j.tentacles.scale.set(1.0 + pulse * 0.08, 1.0 + Math.cos(cycle) * 0.08, 1.0 + pulse * 0.08);
      j.root.position.set(pilotX + j.offsetX, j.baseY + Math.sin(cycle * 0.5) * 1.4, pilotZ + j.offsetZ);
    }
  }
}
