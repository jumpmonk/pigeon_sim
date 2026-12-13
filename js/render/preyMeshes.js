import * as THREE from 'three';

function createSockeyeTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');

  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, '#2d4a2b');
  grad.addColorStop(0.18, '#b91c1c');
  grad.addColorStop(0.72, '#ef4444');
  grad.addColorStop(0.80, '#365314');
  grad.addColorStop(1.0, '#1a2e05');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 128);

  g.fillStyle = 'rgba(15, 23, 12, 0.38)';
  for (let i = 0; i < 48; i++) {
    g.beginPath();
    g.arc(36 + (i * 19) % 165, 22 + (i * 11) % 34, 1.8, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(254, 202, 202, 0.30)';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(25, 64);
  g.lineTo(205, 64);
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildSockeyeSalmon() {
  const root = new THREE.Group();
  root.scale.setScalar(1.55);

  const bodyMat = new THREE.MeshStandardMaterial({ map: createSockeyeTexture(), roughness: 0.24, metalness: 0.15 });
  const finMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.35, side: THREE.DoubleSide });
  const jawMat = new THREE.MeshStandardMaterial({ color: '#273c18', roughness: 0.30 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#090b0e' });

  const pts = [
    new THREE.Vector2(0.001, -0.26), new THREE.Vector2(0.018, -0.21),
    new THREE.Vector2(0.044, -0.10), new THREE.Vector2(0.056, 0.02),
    new THREE.Vector2(0.052, 0.12),  new THREE.Vector2(0.036, 0.20),
    new THREE.Vector2(0.014, 0.25),  new THREE.Vector2(0.001, 0.27)
  ];
  const bodyGeo = new THREE.LatheGeometry(pts, 20);
  bodyGeo.rotateZ(-Math.PI / 2);
  bodyGeo.scale(1.0, 1.18, 0.64);
  root.add(new THREE.Mesh(bodyGeo, bodyMat));

  const kype = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.045, 8), jawMat);
  kype.rotation.z = -Math.PI * 0.45;
  kype.position.set(0.255, -0.010, 0);
  root.add(kype);

  const dorsal = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.048), finMat);
  dorsal.position.set(-0.02, 0.070, 0);
  dorsal.rotation.z = -0.25;
  root.add(dorsal);

  Array.of(-1, 1).forEach((s) => {
    const pec = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.03), finMat);
    pec.position.set(0.11, -0.035, s * 0.034);
    pec.rotation.set(s * 0.55, s * -0.45, -0.35);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), eyeMat);
    eye.position.set(0.205, 0.016, s * 0.022);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 8), pupilMat);
    pupil.position.set(0.207, 0.016, s * 0.027);
    root.add(pec, eye, pupil);
  });

  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.22, 0, 0);
  const tailFin = new THREE.Mesh(new THREE.PlaneGeometry(0.105, 0.125), finMat);
  tailFin.position.set(-0.046, 0, 0);
  tailPivot.add(tailFin);
  root.add(tailPivot);

  return { root, tailPivot };
}

export function buildCarriedJellyfish() {
  const root = new THREE.Group();
  root.scale.setScalar(1.85);

  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
    new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
  );
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#a5f3fc', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  core.position.y = 0.03;
  root.add(bell, core);

  const tentMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false });
  const tentacles = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.072;
    const len = i === 0 ? 0.36 : 0.27 + (i % 3) * 0.04;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0015, len, 5), tentMat);
    cyl.position.set(Math.cos(a) * r, -len * 0.5 + 0.01, Math.sin(a) * r);
    tentacles.add(cyl);
  }
  root.add(tentacles);
  return { root, bell, tentacles };
}

export function buildCarriedMartian() {
  const root = new THREE.Group();
  const tex = new THREE.TextureLoader().load("./assets/martian_01.png");
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    color: "#f2d2b6",
    transparent: true,
    alphaTest: 0.05,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(mat);
  const h = 1.45;
  sprite.scale.set(h * 0.42, h, 1);
  sprite.position.set(0, -0.38, 0);
  root.add(sprite);
  return { root, sprite };
}
