import * as THREE from 'three';
import { createDolphinTextures } from './dolphinTextures.js';

function buildSweptFin(span, chordRoot, chordTip, sweepBack, thickness, mat, side = 1) {
  const segU = 22, segV = 10;
  const positions = [], uvs = [], indices = [];
  for (let iu = 0; iu <= segU; iu++) {
    const t = iu / segU;
    const z = side * t * span;
    const taper = Math.pow(Math.max(0, 1 - Math.pow(t, 1.35)), 0.62);
    const chord = Math.max(0.008, chordTip + (chordRoot - chordTip) * taper);
    const xLead = chordRoot * 0.40 - sweepBack * Math.pow(t, 1.45);
    for (let iv = 0; iv <= segV; iv++) {
      const cFrac = iv / segV;
      const x = xLead - cFrac * chord;
      const foil = Math.sin(Math.pow(cFrac, 0.65) * Math.PI) * thickness * (1 - t * 0.7);
      positions.push(x, foil, z);
      uvs.push(t, cFrac);
    }
  }
  const topCount = (segU + 1) * (segV + 1);
  for (let i = 0; i < topCount; i++) {
    positions.push(positions[i * 3], -positions[i * 3 + 1], positions[i * 3 + 2]);
    uvs.push(uvs[i * 2], uvs[i * 2 + 1]);
  }
  const row = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * row + iv, b = a + 1, c = (iu + 1) * row + iv, d = c + 1;
      if (side >= 0) {
        indices.push(a, b, c, b, d, c, topCount + a, topCount + c, topCount + b, topCount + b, topCount + c, topCount + d);
      } else {
        indices.push(a, c, b, b, c, d, topCount + a, topCount + b, topCount + c, topCount + b, topCount + d, topCount + c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function buildSeamlessBodyGeometry() {
  const segX = 96, segR = 40;
  const positions = [], uvs = [], indices = [];

  // Smooth C2 cubic spline control points (x, ry, rz, cy) — zero lumpiness, seamless melon-to-rostrum transition
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.94, 0.020, 0.018), // Fluke peduncle base
    new THREE.Vector3(-0.62, 0.062, 0.044), // Mid peduncle
    new THREE.Vector3(-0.26, 0.128, 0.102), // Aft torso
    new THREE.Vector3( 0.06, 0.168, 0.140), // Max chest girth
    new THREE.Vector3( 0.34, 0.136, 0.118), // Head / eye line
    new THREE.Vector3( 0.47, 0.094, 0.086), // Melon forehead
    new THREE.Vector3( 0.54, 0.048, 0.052), // Smooth melon-to-rostrum crease
    new THREE.Vector3( 0.64, 0.028, 0.034), // Mid rostrum
    new THREE.Vector3( 0.70, 0.008, 0.012)  // Rostrum tip
  ], false, 'centripetal', 0.5);

  const pts = curve.getSpacedPoints(segX);

  for (let ix = 0; ix <= segX; ix++) {
    const v = ix / segX;
    const pt = pts[ix];
    const x = pt.x;
    // End-cap taper at v=0 and v=1 so tips close cleanly
    const capTaper = v < 0.02 ? Math.sqrt(v / 0.02) : v > 0.97 ? Math.sqrt(Math.max(0, (1 - v) / 0.03)) : 1.0;
    const ry = Math.max(0.0005, pt.y * capTaper);
    const rz = Math.max(0.0005, pt.z * capTaper);
    // Subtle natural dorsal arch & rostrum centerline
    const cy = Math.sin(v * Math.PI) * 0.016 - (x > 0.48 ? (x - 0.48) * 0.045 : 0);

    for (let ir = 0; ir <= segR; ir++) {
      const u = ir / segR;
      const theta = u * Math.PI * 2;
      let y = Math.sin(theta) * ry + cy;
      const z = Math.cos(theta) * rz;

      // Smooth palate flattening along upper jaw (x > 0.49) so lower jaw seats flush when closed
      if (x > 0.49 && y < cy - 0.003) {
        const blend = Math.min(1, (x - 0.49) / 0.05);
        const flatY = cy - 0.003 + (y - (cy - 0.003)) * 0.12;
        y = y * (1 - blend) + flatY * blend;
      }
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const row = segR + 1;
  for (let ix = 0; ix < segX; ix++) {
    for (let ir = 0; ir < segR; ir++) {
      const a = ix * row + ir, b = a + 1, c = (ix + 1) * row + ir, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildDolphinRig() {
  const tex = createDolphinTextures();
  const group = new THREE.Group();

  const skinMat = new THREE.MeshPhysicalMaterial({ map: tex.body, roughness: 0.26, metalness: 0.04, clearcoat: 0.65, clearcoatRoughness: 0.18 });
  const finMat = new THREE.MeshPhysicalMaterial({ map: tex.fin, roughness: 0.28, metalness: 0.05, clearcoat: 0.55, clearcoatRoughness: 0.20 });
  const jawMat = new THREE.MeshPhysicalMaterial({ color: '#cfc8cc', roughness: 0.26, clearcoat: 0.6 });
  const palateMat = new THREE.MeshStandardMaterial({ color: '#d89ca4', roughness: 0.48 });
  const toothMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.25 });
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: '#0b1017', roughness: 0.08, clearcoat: 1.0 });

  // 1. Smooth C2 Spline Body
  const bodyGeo = buildSeamlessBodyGeometry();
  const basePos = new Float32Array(bodyGeo.attributes.position.array);
  const bodyMesh = new THREE.Mesh(bodyGeo, skinMat);
  group.add(bodyMesh);

  // 2. Integrated Lower Mandible + Palate + Conical Teeth (opens on vertical tic-tocs)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0.49, -0.004, 0);
  const jawGeo = new THREE.ConeGeometry(0.036, 0.21, 20);
  jawGeo.rotateZ(-Math.PI * 0.5);
  jawGeo.scale(1.0, 0.46, 0.90);
  const jawMesh = new THREE.Mesh(jawGeo, jawMat);
  jawMesh.position.set(0.10, -0.007, 0);

  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.005, 0.038), palateMat);
  tongue.position.set(0.09, -0.001, 0);
  jawPivot.add(jawMesh, tongue);

  const toothGeo = new THREE.ConeGeometry(0.0020, 0.0085, 5);
  for (let t = 0; t < 11; t++) {
    const frac = t / 10;
    const tx = 0.022 + frac * 0.155;
    const tz = 0.023 - frac * 0.013;
    Array.of(-1, 1).forEach((s) => {
      const lowT = new THREE.Mesh(toothGeo, toothMat);
      lowT.position.set(tx, 0.003, s * tz);
      jawPivot.add(lowT);

      const upT = new THREE.Mesh(toothGeo, toothMat);
      upT.rotation.x = Math.PI;
      upT.position.set(0.512 + frac * 0.155, -0.004, s * tz);
      group.add(upT);
    });
  }
  group.add(jawPivot);

  // Eyes & Blowhole flush with smooth head contour
  Array.of(-1, 1).forEach((s) => {
    const rim = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), jawMat);
    rim.scale.set(1.25, 0.82, 0.55);
    rim.position.set(0.41, 0.014, s * 0.104);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), eyeMat);
    eye.position.set(0.412, 0.014, s * 0.109);
    group.add(rim, eye);
  });
  const blowhole = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), eyeMat);
  blowhole.scale.set(0.55, 0.25, 1.3);
  blowhole.position.set(0.32, 0.148, 0);
  group.add(blowhole);

  // 3. Sleek Falcate Dorsal Fin
  const dorsal = buildSweptFin(0.22, 0.21, 0.014, 0.15, 0.014, finMat, 1);
  dorsal.rotation.x = -Math.PI / 2;
  dorsal.position.set(-0.02, 0.168, 0);
  group.add(dorsal);

  // 4. Swept Pectoral Flippers
  const flippers = Array.of(-1, 1).map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.20, -0.086, side * 0.120);
    pivot.add(buildSweptFin(0.36, 0.14, 0.018, 0.17, 0.011, finMat, side));
    group.add(pivot);
    return { pivot, side };
  });

  // 5. Crescent Horizontal Tail Fluke
  const flukePivot = new THREE.Group();
  flukePivot.position.set(-0.93, 0, 0);
  Array.of(-1, 1).forEach((side) => {
    flukePivot.add(buildSweptFin(0.34, 0.16, 0.015, 0.16, 0.009, finMat, side));
  });
  group.add(flukePivot);

  return { group, bodyGeo, basePos, jawPivot, dorsal, flippers, flukePivot };
}
