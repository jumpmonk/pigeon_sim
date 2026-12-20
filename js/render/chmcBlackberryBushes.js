import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { CHMC_BLACKBERRY_BUSHES } from '../physics/chmcObstacles.js';

function createBrambleFoliageTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');

  g.fillStyle = '#182b12';
  g.fillRect(0, 0, 256, 256);

  const leafTones = ['#1f3817', '#2b4a20', '#14240f', '#385c29', '#25421b'];
  for (let i = 0; i < 1600; i++) {
    const x = (i * 89) % 256;
    const y = (i * 151) % 256;
    const ang = ((i * 41) % 314) * 0.01;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.fillStyle = leafTones[i % leafTones.length];
    g.beginPath();
    g.ellipse(0, 0, 11, 5.5, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function createLeafSprayTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);

  // Central woody stem
  g.strokeStyle = '#4e2c1e';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(64, 122);
  g.quadraticCurveTo(60, 64, 64, 14);
  g.stroke();

  // 5-leaflet palmate blackberry leaf spray
  const leaflets = [
    { x: 64, y: 26, rx: 14, ry: 24, ang: 0, col: '#345826' },
    { x: 40, y: 54, rx: 12, ry: 21, ang: -0.65, col: '#2a491e' },
    { x: 88, y: 54, rx: 12, ry: 21, ang: 0.65, col: '#2e4e21' },
    { x: 44, y: 88, rx: 10, ry: 17, ang: -0.95, col: '#233e19' },
    { x: 84, y: 88, rx: 10, ry: 17, ang: 0.95, col: '#26421b' }
  ];
  for (const lf of leaflets) {
    g.save();
    g.translate(lf.x, lf.y);
    g.rotate(lf.ang);
    g.fillStyle = lf.col;
    g.beginPath();
    g.ellipse(0, 0, lf.rx, lf.ry, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(130, 165, 95, 0.35)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(0, lf.ry * 0.8);
    g.lineTo(0, -lf.ry * 0.8);
    g.stroke();
    g.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildArchingCaneGeometry() {
  // Curved arching cane that rises and droops naturally downward at the tip
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.28, 0.52, 0),
    new THREE.Vector3(0.68, 0.72, 0.04),
    new THREE.Vector3(1.08, 0.56, 0.08),
    new THREE.Vector3(1.42, 0.24, 0.10)
  ]);
  return new THREE.TubeGeometry(curve, 8, 0.024, 5, false);
}

function buildDiffuseBrambleGeometry(rx, rz, h) {
  const geo = new THREE.SphereGeometry(1, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const spread = 0.72 + 0.22 * Math.sin(ang * 4 + 0.4) + 0.15 * Math.cos(ang * 7 - 1.2);
    const billowY = 0.84 + 0.20 * Math.sin(vx * 6.5 + vz * 5.8) * (1.0 - vy * 0.2) + 0.09 * Math.cos(vx * 11.0 - vz * 10.0);
    pos.setXYZ(i, vx * rx * spread, Math.max(0, vy * h * billowY), vz * rz * spread);
  }
  geo.computeVertexNormals();
  return geo;
}

export class ChmcBlackberryBushes {
  constructor(group) {
    this.container = new THREE.Group();
    group.add(this.container);

    const tex = createBrambleFoliageTexture();
    const foliageMat = new THREE.MeshStandardMaterial({
      map: tex,
      bumpMap: tex,
      bumpScale: 0.22,
      roughness: 0.90,
      metalness: 0.01
    });

    const sprigMat = new THREE.MeshStandardMaterial({
      map: createLeafSprayTexture(),
      alphaTest: 0.35,
      roughness: 0.82,
      side: THREE.DoubleSide
    });

    const caneMat = new THREE.MeshStandardMaterial({ color: '#4e2b1f', roughness: 0.82 });
    const berryMat = new THREE.MeshStandardMaterial({ color: '#140e1f', roughness: 0.26, metalness: 0.14 });

    const caneGeo = buildArchingCaneGeometry();
    const sprigGeo = new THREE.PlaneGeometry(1.15, 1.15);
    const berryGeo = new THREE.SphereGeometry(0.075, 6, 5);

    const dummy = new THREE.Object3D();
    const canesPerBush = 55;
    const sprigsPerBush = 220;
    const berriesPerBush = 85;

    this.caneMesh = new THREE.InstancedMesh(caneGeo, caneMat, CHMC_BLACKBERRY_BUSHES.length * canesPerBush);
    this.sprigMesh = new THREE.InstancedMesh(sprigGeo, sprigMat, CHMC_BLACKBERRY_BUSHES.length * sprigsPerBush);
    this.berryMesh = new THREE.InstancedMesh(berryGeo, berryMat, CHMC_BLACKBERRY_BUSHES.length * berriesPerBush);
    this.caneMesh.frustumCulled = false;
    this.sprigMesh.frustumCulled = false;
    this.berryMesh.frustumCulled = false;

    const sprigColors = new Float32Array(CHMC_BLACKBERRY_BUSHES.length * sprigsPerBush * 3);
    const col = new THREE.Color();

    let caneIdx = 0;
    let sprigIdx = 0;
    let berryIdx = 0;

    this.bushes = CHMC_BLACKBERRY_BUSHES.map((cfg, bIdx) => {
      const mound = new THREE.Mesh(buildDiffuseBrambleGeometry(cfg.rx, cfg.rz, cfg.h), foliageMat);
      mound.position.set(cfg.x, 12, cfg.z);
      this.container.add(mound);

      const caneLocal = [];
      for (let c = 0; c < canesPerBush; c++) {
        const ang = ((c * 2.39996 + bIdx) % (Math.PI * 2));
        const rFrac = 0.22 + ((c * 17) % 100) / 130;
        const lx = Math.cos(ang) * cfg.rx * rFrac * 0.78;
        const lz = Math.sin(ang) * cfg.rz * rFrac * 0.78;
        const ly = cfg.h * Math.max(0.15, 1.0 - rFrac * rFrac * 0.72) * 0.76;
        const sc = 0.85 + ((c * 13) % 10) * 0.08;
        caneLocal.push({ idx: caneIdx++, lx, ly, lz, ang, sc });
      }

      const sprigLocal = [];
      for (let s = 0; s < sprigsPerBush; s++) {
        const ang = ((s * 1.61803 + bIdx * 0.7) % (Math.PI * 2));
        const rFrac = 0.18 + ((s * 23) % 100) / 98;
        const lx = Math.cos(ang) * cfg.rx * rFrac * 0.88;
        const lz = Math.sin(ang) * cfg.rz * rFrac * 0.88;
        const ly = cfg.h * Math.max(0.10, 1.0 - rFrac * rFrac * 0.65) * (0.76 + ((s * 11) % 10) * 0.032);
        const rx = -0.5 + ((s * 19) % 100) * 0.025;
        const ry = ang + ((s * 7) % 10) * 0.4;
        const rz = ((s * 13) % 100) * 0.02;
        const sc = 0.90 + ((s * 29) % 10) * 0.08;

        col.setRGB(0.76 + ((s * 17) % 10) * 0.028, 0.88 + ((s * 31) % 10) * 0.018, 0.68 + ((s * 13) % 10) * 0.02);
        sprigColors[sprigIdx * 3] = col.r;
        sprigColors[sprigIdx * 3 + 1] = col.g;
        sprigColors[sprigIdx * 3 + 2] = col.b;
        sprigLocal.push({ idx: sprigIdx++, lx, ly, lz, rx, ry, rz, sc });
      }

      const berryLocal = [];
      for (let k = 0; k < berriesPerBush; k++) {
        const ang = ((k * 1.91 + bIdx * 1.3) % (Math.PI * 2));
        const rFrac = 0.25 + ((k * 29) % 100) / 115;
        const lx = Math.cos(ang) * cfg.rx * rFrac * 0.85;
        const lz = Math.sin(ang) * cfg.rz * rFrac * 0.85;
        const ly = cfg.h * Math.max(0.18, 1.0 - rFrac * rFrac * 0.68) * 0.94;
        berryLocal.push({ idx: berryIdx++, lx, ly, lz });
      }

      return { cfg, mound, caneLocal, sprigLocal, berryLocal, dummy };
    });

    this.sprigMesh.instanceColor = new THREE.InstancedBufferAttribute(sprigColors, 3);
    this.container.add(this.caneMesh);
    this.container.add(this.sprigMesh);
    this.container.add(this.berryMesh);
  }

  seedHeights() {
    for (let i = 0; i < this.bushes.length; i++) {
      const b = this.bushes[i];
      const baseY = terrainHeight(b.cfg.x, b.cfg.z) - 0.14;
      b.mound.position.y = baseY;

      for (const c of b.caneLocal) {
        b.dummy.position.set(b.cfg.x + c.lx, baseY + c.ly, b.cfg.z + c.lz);
        b.dummy.rotation.set(0, -c.ang, 0);
        b.dummy.scale.setScalar(c.sc);
        b.dummy.updateMatrix();
        this.caneMesh.setMatrixAt(c.idx, b.dummy.matrix);
      }

      for (const s of b.sprigLocal) {
        b.dummy.position.set(b.cfg.x + s.lx, baseY + s.ly, b.cfg.z + s.lz);
        b.dummy.rotation.set(s.rx, s.ry, s.rz);
        b.dummy.scale.setScalar(s.sc);
        b.dummy.updateMatrix();
        this.sprigMesh.setMatrixAt(s.idx, b.dummy.matrix);
      }

      for (const k of b.berryLocal) {
        b.dummy.position.set(b.cfg.x + k.lx, baseY + k.ly, b.cfg.z + k.lz);
        b.dummy.rotation.set(0, 0, 0);
        b.dummy.scale.setScalar(1.0);
        b.dummy.updateMatrix();
        this.berryMesh.setMatrixAt(k.idx, b.dummy.matrix);
      }
    }
    this.caneMesh.instanceMatrix.needsUpdate = true;
    this.sprigMesh.instanceMatrix.needsUpdate = true;
    this.berryMesh.instanceMatrix.needsUpdate = true;
  }
}
