import * as THREE from 'three';

export function buildLoftedWingPanel(opts, side, upperMat, underMat) {
  const { span, chordRoot, chordTip, sweepBack, leadCurve, archY, uStart, uEnd } = opts;
  const segsU = 22;
  const segsV = 14;
  const s = side;

  const buildSurface = (isUpper) => {
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iu = 0; iu <= segsU; iu++) {
      const t = iu / segsU;
      const z = s * t * span;
      const chord = chordRoot + (chordTip - chordRoot) * Math.pow(t, 0.92);
      const bow = Math.sin(t * Math.PI) * (leadCurve || 0);
      const xLead = chordRoot * 0.45 - sweepBack * Math.pow(t, 1.25) + bow;
      const ySpanArch = Math.sin(t * Math.PI * 0.85) * archY;

      for (let iv = 0; iv <= segsV; iv++) {
        const cFrac = iv / segsV;
        const microFeather = cFrac > 0.92 ? Math.sin(t * Math.PI * 18) * 0.0022 : 0;
        const x = xLead - cFrac * chord + microFeather;
        const camber = Math.sin(Math.pow(cFrac, 0.72) * Math.PI) * 0.024 * (1 - t * 0.4);
        const halfThick = Math.sin(Math.pow(cFrac, 0.55) * Math.PI) * 0.014 * (1 - t * 0.5);
        const y = ySpanArch + camber + (isUpper ? halfThick : -halfThick * 0.45);

        positions.push(x, y, z);
        uvs.push(uStart + t * (uEnd - uStart), 1.0 - cFrac);
      }
    }

    const row = segsV + 1;
    for (let iu = 0; iu < segsU; iu++) {
      for (let iv = 0; iv < segsV; iv++) {
        const a = iu * row + iv;
        const b = a + 1;
        const c = (iu + 1) * row + iv;
        const d = c + 1;
        if ((isUpper && side < 0) || (!isUpper && side > 0)) {
          indices.push(a, c, b, b, c, d);
        } else {
          indices.push(a, b, c, b, d, c);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, isUpper ? upperMat : underMat);
  };

  const panel = new THREE.Group();
  panel.add(buildSurface(true), buildSurface(false));
  return panel;
}

export function buildSlottedFeather(length, width, curveUp, mat) {
  const segs = 12;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const taper = Math.sin(Math.pow(1 - t, 0.72) * Math.PI * 0.5);
    const halfW = width * 0.5 * Math.max(0.05, taper);
    const x = t * length;
    const y = Math.pow(t, 1.9) * curveUp;
    const zCurve = Math.pow(t, 1.6) * -0.022;
    positions.push(x, y, zCurve - halfW, x, y, zCurve + halfW);
    uvs.push(0, 1 - t, 1, 1 - t);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

export function buildFuselage(mat) {
  const pts = [
    new THREE.Vector2(0.001, -0.46), new THREE.Vector2(0.044, -0.37),
    new THREE.Vector2(0.092, -0.22), new THREE.Vector2(0.136, -0.04),
    new THREE.Vector2(0.156, 0.13),  new THREE.Vector2(0.146, 0.27),
    new THREE.Vector2(0.110, 0.39),  new THREE.Vector2(0.058, 0.46),
    new THREE.Vector2(0.001, 0.49)
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.rotateZ(-Math.PI / 2);
  geo.scale(1.0, 0.88, 0.80);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0.02, 0.02, 0);
  return mesh;
}

export function buildOspreyLegs(whiteMat, legMat, talonMat) {
  const legsGroup = new THREE.Group();
  Array.of(-1, 1).forEach((side) => {
    const zPos = side * 0.085;
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.027, 0.085, 6, 12), whiteMat);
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
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.026, 8), talonMat);
      talon.rotation.z = -Math.PI * 0.72;
      talon.position.set(0.052, -0.348, zPos + Math.sin(splay) * 0.035);
      legsGroup.add(toe, talon);
    });
    const rearToe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.044, 4, 8), legMat);
    rearToe.rotation.z = Math.PI / 2;
    rearToe.position.set(-0.050, -0.345, zPos);
    const rearTalon = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.026, 8), talonMat);
    rearTalon.rotation.z = Math.PI * 0.72;
    rearTalon.position.set(-0.075, -0.348, zPos);
    legsGroup.add(rearToe, rearTalon);
  });
  return legsGroup;
}
