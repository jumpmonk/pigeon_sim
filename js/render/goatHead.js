import * as THREE from 'three';

function buildCurvedHorn(side, mat) {
  const pts = [
    new THREE.Vector3(0.00, 0.00, 0.00),
    new THREE.Vector3(-0.03, 0.08, side * 0.015),
    new THREE.Vector3(-0.10, 0.16, side * 0.038),
    new THREE.Vector3(-0.19, 0.21, side * 0.062),
    new THREE.Vector3(-0.27, 0.21, side * 0.082)
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const segsU = 18;
  const segsR = 10;
  const positions = [];
  const uvs = [];
  const indices = [];

  const frames = curve.computeFrenetFrames(segsU, false);
  for (let iu = 0; iu <= segsU; iu++) {
    const t = iu / segsU;
    const p = curve.getPointAt(t);
    const N = frames.normals[iu];
    const B = frames.binormals[iu];
    const r = Math.max(0.003, 0.023 * Math.pow(1 - t, 0.72));

    for (let ir = 0; ir <= segsR; ir++) {
      const u = ir / segsR;
      const th = u * Math.PI * 2;
      const cos = Math.cos(th);
      const sin = Math.sin(th);
      positions.push(
        p.x + (cos * N.x * 1.15 + sin * B.x * 0.85) * r,
        p.y + (cos * N.y * 1.15 + sin * B.y * 0.85) * r,
        p.z + (cos * N.z * 1.15 + sin * B.z * 0.85) * r
      );
      uvs.push(u, t);
    }
  }

  const row = segsR + 1;
  for (let iu = 0; iu < segsU; iu++) {
    for (let iv = 0; iv < segsR; iv++) {
      const a = iu * row + iv;
      const b = a + 1;
      const c = (iu + 1) * row + iv;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

export function buildGoatHead(faceMat, ruffMat, noseMat, hornMat) {
  const headGroup = new THREE.Group();
  headGroup.position.set(0.41, 0.74, 0);
  headGroup.rotation.z = -0.22;

  const eyeMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.2 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#090b0e' });

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.084, 20, 16), faceMat);
  cranium.scale.set(1.32, 0.94, 0.84);

  const snoutPts = [
    new THREE.Vector2(0.001, 0.00),
    new THREE.Vector2(0.062, 0.02),
    new THREE.Vector2(0.046, 0.11),
    new THREE.Vector2(0.034, 0.17),
    new THREE.Vector2(0.001, 0.19)
  ];
  const snoutGeo = new THREE.LatheGeometry(snoutPts, 18);
  snoutGeo.rotateZ(-Math.PI / 2);
  snoutGeo.scale(1.0, 0.88, 0.82);
  const snout = new THREE.Mesh(snoutGeo, faceMat);
  snout.position.set(0.02, -0.014, 0);

  const nosePad = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), noseMat);
  nosePad.scale.set(0.85, 0.82, 1.05);
  nosePad.position.set(0.195, -0.008, 0);

  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13, 10), ruffMat);
  beard.position.set(0.11, -0.095, 0);
  beard.rotation.z = 2.85;

  headGroup.add(cranium, snout, nosePad, beard);

  Array.of(-1, 1).forEach((s) => {
    const horn = buildCurvedHorn(s, hornMat);
    horn.position.set(-0.01, 0.058, s * 0.026);
    headGroup.add(horn);

    const earGeo = new THREE.SphereGeometry(0.048, 12, 10);
    earGeo.scale(1.35, 0.32, 0.58);
    const ear = new THREE.Mesh(earGeo, faceMat);
    ear.position.set(-0.045, 0.032, s * 0.072);
    ear.rotation.set(s * 0.45, s * -0.55, 0.25);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), eyeMat);
    eye.position.set(0.048, 0.020, s * 0.056);
    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.004, 0.005), pupilMat);
    pupil.position.set(0.050, 0.020, s * 0.067);

    headGroup.add(ear, eye, pupil);
  });

  return headGroup;
}
