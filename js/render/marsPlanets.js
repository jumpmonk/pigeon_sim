import * as THREE from 'three';

const PLANETS = [
  { name: 'Venus',   a: 0.723, e: 0.0068, inc: 3.39, period: 224.70,  L0: 181.98, r: 22.0, color: '#c4ab76', emissive: '#3d3014' },
  { name: 'Earth',   a: 1.000, e: 0.0167, inc: 0.00, period: 365.25,  L0: 100.46, r: 26.0, color: '#4d88a8', emissive: '#102a3b', hasMoon: true },
  { name: 'Jupiter', a: 5.203, e: 0.0484, inc: 1.31, period: 4332.59, L0: 34.40,  r: 48.0, color: '#b59472', emissive: '#362314', banded: true },
  { name: 'Saturn',  a: 9.537, e: 0.0542, inc: 2.49, period: 10759.2, L0: 49.94,  r: 40.0, color: '#bfa878', emissive: '#382c16', hasRings: true }
];

const MARS_ORBIT = { a: 1.524, e: 0.0934, inc: 1.85, period: 686.98, L0: 355.45 };

function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 4; i++) {
    E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  return E;
}

function heliocentricPos(orb, simDays) {
  const deg2rad = Math.PI / 180;
  const n = (2 * Math.PI) / orb.period;
  const M = (orb.L0 * deg2rad + n * simDays) % (2 * Math.PI);
  const E = solveKepler(M, orb.e);
  const xv = orb.a * (Math.cos(E) - orb.e);
  const yv = orb.a * Math.sqrt(1 - orb.e * orb.e) * Math.sin(E);
  const incRad = orb.inc * deg2rad;
  return new THREE.Vector3(xv, yv * Math.sin(incRad), yv * Math.cos(incRad));
}

function createJupiterTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  const bands = ['#a68868', '#855a3d', '#b89f80', '#70442b', '#ad8f6c', '#8a6042'];
  bands.forEach((col, idx) => {
    g.fillStyle = col;
    g.fillRect(0, (idx / bands.length) * 64, 128, 64 / bands.length + 1);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class MarsPlanets {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.simDays = 140;
    this.bodies = [];

    for (const p of PLANETS) {
      const holder = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: p.color,
        emissive: p.emissive,
        emissiveIntensity: 0.14,
        roughness: 0.88,
        transparent: true,
        opacity: 0.56,
        fog: true
      });
      if (p.banded) mat.map = createJupiterTexture();

      const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.r, 24, 18), mat);
      holder.add(mesh);

      let moon = null;
      if (p.hasMoon) {
        moon = new THREE.Mesh(
          new THREE.SphereGeometry(7.0, 14, 12),
          new THREE.MeshStandardMaterial({
            color: '#94a3b8',
            emissive: '#1e293b',
            emissiveIntensity: 0.12,
            roughness: 0.92,
            transparent: true,
            opacity: 0.52,
            fog: true
          })
        );
        holder.add(moon);
      }

      if (p.hasRings) {
        const ringGeo = new THREE.RingGeometry(p.r * 1.35, p.r * 2.25, 40);
        ringGeo.rotateX(Math.PI * 0.42);
        const ringMat = new THREE.MeshBasicMaterial({
          color: '#b59d6b',
          transparent: true,
          opacity: 0.36,
          side: THREE.DoubleSide,
          fog: true
        });
        holder.add(new THREE.Mesh(ringGeo, ringMat));
      }

      this.group.add(holder);
      this.bodies.push({ cfg: p, holder, mesh, moon });
    }
  }

  setVisible(v) {
    this.group.visible = Boolean(v);
  }

  update(pilotX, pilotZ, dt) {
    if (!this.group.visible) return;
    this.simDays += dt * 6.0;

    const marsPos = heliocentricPos(MARS_ORBIT, this.simDays);
    const skyRadius = 1850;

    for (const b of this.bodies) {
      const pPos = heliocentricPos(b.cfg, this.simDays);
      const rel = pPos.sub(marsPos);
      const dir = rel.normalize();

      const elevY = Math.abs(dir.y) * 0.45 + 0.24;
      const skyDir = new THREE.Vector3(dir.x, elevY, dir.z).normalize();

      b.holder.position.set(
        pilotX + skyDir.x * skyRadius,
        skyDir.y * skyRadius,
        pilotZ + skyDir.z * skyRadius
      );
      b.mesh.rotation.y += dt * 0.18;

      if (b.moon) {
        const mAngle = (this.simDays / 27.32) * Math.PI * 2;
        b.moon.position.set(Math.cos(mAngle) * 52, Math.sin(mAngle) * 14, Math.sin(mAngle) * 52);
      }
    }
  }
}
