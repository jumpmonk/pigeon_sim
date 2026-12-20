import * as THREE from 'three';

export const BLADE_COUNT = 26000;
export const CLIPPING_COUNT = 2400;
export const ZONE = { minX: -88, maxX: 85, minZ: -112, maxZ: -38 };

// Low tan/golden cut-grass & thatch mounds along the front border & corners (visible in both photos)
export const CORNER_PILES = [
  { x: -72, z: -38.5, r: 2.9, h: 0.72 },
  { x: -48, z: -38.0, r: 2.6, h: 0.65 },
  { x: -16, z: -38.2, r: 2.8, h: 0.68 },
  { x:  14, z: -38.5, r: 2.7, h: 0.66 },
  { x:  52, z: -39.0, r: 3.1, h: 0.74 },
  { x: -80, z: -106,  r: 3.6, h: 0.85 },
  { x:  80, z: -106,  r: 3.5, h: 0.82 }
];

export function createGrassBladeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 256);

  // Authentic late-summer PNW meadow grass: olive-sage base -> warm golden-tan stalks -> pale wheat seed plumes
  const grad = g.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0.00, '#3a4622');
  grad.addColorStop(0.28, '#5f6832');
  grad.addColorStop(0.55, '#8f8344');
  grad.addColorStop(0.78, '#b59f58');
  grad.addColorStop(0.92, '#cbb66e');
  grad.addColorStop(1.00, '#dfd08e');

  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(8, 256);
  g.quadraticCurveTo(10, 140, 22, 56);
  g.lineTo(32, 2);
  g.lineTo(42, 56);
  g.quadraticCurveTo(54, 140, 56, 256);
  g.closePath();
  g.fill();

  g.fillStyle = 'rgba(226, 210, 144, 0.88)';
  for (let y = 12; y < 74; y += 5) {
    const spread = 6 + (y - 12) * 0.24;
    g.beginPath();
    g.ellipse(32 - spread * 0.5, y, spread * 0.6, 2.4, -0.45, 0, Math.PI * 2);
    g.ellipse(32 + spread * 0.5, y + 2, spread * 0.6, 2.4, 0.45, 0, Math.PI * 2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createThatchPileTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  // Warm sandy-tan & cured golden hay color matching the foreground border mounds
  g.fillStyle = '#9e8456';
  g.fillRect(0, 0, 256, 256);
  const tones = ['#b59a68', '#866e44', '#c7ae7a', '#735e38', '#d4be8a'];
  for (let i = 0; i < 1400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const ang = ((i * 29) % 314) * 0.01;
    const len = 8 + (i % 14);
    g.strokeStyle = tones[i % tones.length];
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function buildCurvedBladeGeometry() {
  const segs = 6;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const halfW = 0.072 * Math.pow(1 - t * 0.70, 0.62);
    const zBend = Math.pow(t, 2.0) * 0.34;
    const yDrop = t - Math.pow(t, 3.0) * 0.05;
    const ribZ = -halfW * 0.28;
    pos.push(-halfW, yDrop, zBend, 0, yDrop, zBend + ribZ, halfW, yDrop, zBend);
    uvs.push(0, t, 0.5, t, 1, t);
  }
  for (let i = 0; i < segs; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    idx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
    idx.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function buildPileMoundGeometry(radius, height) {
  const geo = new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const lobe = 1.0 + 0.18 * Math.sin(ang * 3 + 0.5) + 0.12 * Math.cos(ang * 5 - 1.1);
    const tuft = 1.0 + 0.14 * Math.sin(vx * 7.0 + vz * 6.0) * (1 - vy * 0.5);
    pos.setXYZ(i, vx * radius * lobe, Math.max(0, vy * height * tuft), vz * radius * lobe);
  }
  geo.computeVertexNormals();
  return geo;
}
