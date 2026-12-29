import * as THREE from 'three';

export const BLADE_COUNT = 16000;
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
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 256);

  const grad = g.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0.00, 'rgba(42, 50, 22, 0.85)');
  grad.addColorStop(0.18, '#3f4a22');
  grad.addColorStop(0.55, '#7e763b');
  grad.addColorStop(0.84, '#b8a35c');
  grad.addColorStop(1.00, 'rgba(224, 208, 142, 0.0)');

  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(16, 256);
  g.quadraticCurveTo(18, 145, 28, 36);
  g.lineTo(32, 2);
  g.lineTo(36, 36);
  g.quadraticCurveTo(46, 145, 48, 256);
  g.closePath();
  g.fill();

  g.lineWidth = 1.1;
  for (let y = 14; y < 86; y += 4) {
    const spread = 4 + (y - 14) * 0.22;
    const alpha = Math.max(0.15, 0.72 - (y - 14) * 0.007);
    g.strokeStyle = 'rgba(232, 218, 156, ' + alpha.toFixed(2) + ')';
    g.beginPath();
    g.moveTo(32, y + 6);
    g.quadraticCurveTo(32 - spread * 0.6, y + 1, 32 - spread, y - 4);
    g.moveTo(32, y + 8);
    g.quadraticCurveTo(32 + spread * 0.6, y + 3, 32 + spread, y - 2);
    g.stroke();
  }

  const rad = g.createRadialGradient(96, 128, 2, 96, 128, 30);
  rad.addColorStop(0.0, 'rgba(22, 26, 11, 0.78)');
  rad.addColorStop(0.55, 'rgba(34, 40, 18, 0.42)');
  rad.addColorStop(1.0, 'rgba(34, 40, 18, 0.0)');
  g.fillStyle = rad;
  g.fillRect(64, 0, 64, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createThatchPileTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#182110'; g.fillRect(0, 0, 256, 256);
  let s = 1337; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 240; i++) {
    const x0 = rnd() * 256, y0 = rnd() * 256, ang = rnd() * Math.PI * 2, len = 35 + rnd() * 85;
    g.strokeStyle = rnd() > 0.45 ? 'rgba(68, 46, 32, 0.72)' : 'rgba(42, 56, 26, 0.68)';
    g.lineWidth = 1.2 + rnd() * 2.2; g.beginPath(); g.moveTo(x0, y0);
    g.quadraticCurveTo(x0 + Math.cos(ang + 0.5) * len * 0.5, y0 + Math.sin(ang + 0.5) * len * 0.5, x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

export function createBrambleTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d'); g.strokeStyle = '#5c3c28'; g.lineWidth = 3.2;
  g.beginPath(); g.moveTo(18, 118); g.quadraticCurveTo(56, 72, 108, 22); g.stroke();
  const leaf = (cx, cy, ang, rx, ry, col) => {
    g.save(); g.translate(cx, cy); g.rotate(ang); g.fillStyle = col; g.beginPath();
    g.moveTo(-rx, 0); g.quadraticCurveTo(0, -ry, rx, 0); g.quadraticCurveTo(0, ry, -rx, 0); g.fill(); g.restore();
  };
  leaf(46, 86, -2.2, 22, 11, '#31491e'); leaf(58, 94, 0.6, 21, 10, '#3b5624');
  leaf(84, 52, -1.9, 24, 12, '#425d27'); leaf(94, 64, 0.4, 22, 11, '#4f6e2f');
  leaf(104, 28, -0.75, 23, 11, '#567532');
  for (const [bx, by, col] of [[68,42,'#141118'],[75,38,'#1c1522'],[72,48,'#100d14'],[80,45,'#5a1c2e']]) {
    g.fillStyle = col; g.beginPath(); g.arc(bx, by, 4.1, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

export function buildCurvedBladeGeometry() {
  const segs = 5, pos = [], uvs = [], idx = [];
  const subs = [
    { yaw: 0, ox: 0, oz: 0, h: 1.0, b: 0.34, w: 0.044 },
    { yaw: 1.35, ox: 0.02, oz: -0.02, h: 0.9, b: 0.4, w: 0.04 },
    { yaw: 2.55, ox: -0.02, oz: 0.02, h: 0.62, b: 0.68, w: 0.046 },
    { yaw: 4.1, ox: 0.02, oz: 0.02, h: 0.54, b: 0.74, w: 0.046 }
  ];
  for (const sb of subs) {
    const cy = Math.cos(sb.yaw), sy = Math.sin(sb.yaw), bv = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, hw = sb.w * Math.pow(1 - t * 0.82, 0.72);
      const zb = Math.pow(t, 2) * sb.b, yd = (t - Math.pow(t, 3) * 0.14) * sb.h;
      for (const [k, lx, lz] of [[0, -hw, zb], [1, 0, zb - hw * 0.25], [2, hw, zb]]) {
        pos.push(sb.ox + lx * cy - lz * sy, yd, sb.oz + lx * sy + lz * cy);
        uvs.push(k * 0.25, t);
      }
    }
    for (let i = 0; i < segs; i++) {
      const r0 = bv + i * 3, r1 = bv + (i + 1) * 3;
      idx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1, r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
    }
  }
  const sv = pos.length / 3, sr = 0.28;
  pos.push(-sr, 0.015, -sr, sr, 0.015, -sr, sr, 0.015, sr, -sr, 0.015, sr);
  uvs.push(0.52, 0.05, 0.98, 0.05, 0.98, 0.95, 0.52, 0.95);
  idx.push(sv, sv + 2, sv + 1, sv, sv + 3, sv + 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
