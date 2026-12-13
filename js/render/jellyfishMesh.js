import * as THREE from 'three';

function buildFlutedBell() {
  const segR = 44, segY = 18, pos = [], uvs = [], idx = [];
  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY, ang = (1 - v) * Math.PI * 0.54;
    const flare = v < 0.22 ? Math.sin(((0.22 - v) / 0.22) * Math.PI) * 0.06 : 0;
    const y = Math.cos(ang) * 0.88 - 0.14;
    for (let ir = 0; ir <= segR; ir++) {
      const u = ir / segR, th = u * Math.PI * 2;
      const r = Math.max(0.001, Math.sin(ang) + flare + Math.cos(th * 16) * 0.032 * Math.pow(1 - v, 2.2));
      pos.push(Math.cos(th) * r, y, Math.sin(th) * r);
      uvs.push(u, v);
    }
  }
  const row = segR + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ir = 0; ir < segR; ir++) {
      const a = iy * row + ir, b = a + 1, c = (iy + 1) * row + ir, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildOralArm(len, angle, mat) {
  const segY = 20, pos = [], uvs = [], idx = [];
  const ox = Math.cos(angle) * 0.18, oz = Math.sin(angle) * 0.18;
  for (let i = 0; i <= segY; i++) {
    const t = i / segY, y = -t * len;
    const halfW = (0.14 * (1 - t * 0.78)) * (0.75 + 0.35 * Math.sin(t * 28));
    const tw = angle + t * 5.2 + Math.sin(t * 14) * 0.45;
    const cx = ox + Math.sin(t * 4.5 + angle) * 0.14 * t, cz = oz + Math.cos(t * 4.2 + angle) * 0.14 * t;
    pos.push(cx - Math.cos(tw) * halfW, y, cz - Math.sin(tw) * halfW, cx + Math.cos(tw) * halfW, y, cz + Math.sin(tw) * halfW);
    uvs.push(0, 1 - t, 1, 1 - t);
  }
  for (let i = 0; i < segY; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

export function createJellyfishMesh(palette, tex) {
  const root = new THREE.Group();
  const bell = new THREE.Mesh(buildFlutedBell(), new THREE.MeshPhysicalMaterial({
    map: tex.bell, transparent: true, opacity: 0.88, roughness: 0.18,
    emissive: palette.core, emissiveIntensity: 0.22, side: THREE.DoubleSide, depthWrite: false
  }));
  root.add(bell);

  const gonadMat = new THREE.MeshBasicMaterial({ color: palette.core, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending, depthWrite: false });
  const gonads = new THREE.Group();
  gonads.position.y = 0.42;
  for (let g = 0; g < 4; g++) {
    const a = (g / 4) * Math.PI * 2 + 0.4;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 18), gonadMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22);
    gonads.add(ring);
  }
  root.add(gonads);

  const armMat = new THREE.MeshBasicMaterial({ map: tex.arm, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  const tMat = new THREE.MeshBasicMaterial({ color: palette.core, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false });
  const tentacles = new THREE.Group();
  for (let a = 0; a < 4; a++) tentacles.add(buildOralArm(2.1 + (a % 2) * 0.35, (a / 4) * Math.PI * 2, armMat));
  for (let t = 0; t < 16; t++) {
    const ang = (t / 16) * Math.PI * 2, len = 2.2 + (t % 4) * 0.45;
    const pts = Array.from({ length: 7 }, (_, i) => {
      const f = i / 6, r = 0.88 + Math.sin(f * 5.5 + ang) * 0.12 * f;
      return new THREE.Vector3(Math.cos(ang + Math.sin(f * 4) * 0.15) * r, -f * len - 0.12, Math.sin(ang + Math.cos(f * 4) * 0.15) * r);
    });
    tentacles.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.0085, 4, false), tMat));
  }
  root.add(tentacles);
  return { root, bell, gonads, tentacles };
}
