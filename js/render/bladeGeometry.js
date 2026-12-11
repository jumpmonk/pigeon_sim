import * as THREE from 'three';

function make717BladeTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');

  g.fillStyle = '#1f2228';
  g.fillRect(0, 0, 512, 128);

  g.strokeStyle = 'rgba(255,255,255,0.06)';
  g.lineWidth = 1;
  for (let x = 0; x < 512; x += 6) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 24, 128);
    g.stroke();
  }

  g.fillStyle = '#0d0f13';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(105, 0);
  g.lineTo(80, 128);
  g.lineTo(0, 128);
  g.closePath();
  g.fill();

  g.fillStyle = '#f1f5f9';
  g.beginPath();
  g.moveTo(92, 0);
  g.lineTo(512, 0);
  g.lineTo(512, 22);
  g.lineTo(108, 20);
  g.closePath();
  g.fill();

  g.beginPath();
  g.moveTo(445, 0);
  g.lineTo(512, 0);
  g.lineTo(512, 128);
  g.lineTo(420, 128);
  g.closePath();
  g.fill();

  g.strokeStyle = '#d4a373';
  g.lineWidth = 2.5;
  g.strokeRect(112, 54, 16, 16);

  g.fillStyle = '#181a1f';
  g.font = 'bold 16px monospace';
  g.fillText('717', 428, 72);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMainBlade(style = 'pro700') {
  const planform = new THREE.Shape();
  planform.moveTo(0.055, 0.015);
  planform.lineTo(0.145, 0.017);
  planform.bezierCurveTo(0.175, 0.025, 0.205, 0.031, 0.245, 0.031);
  planform.lineTo(0.765, 0.031);
  planform.bezierCurveTo(0.805, 0.030, 0.828, 0.016, 0.830, -0.004);
  planform.bezierCurveTo(0.828, -0.022, 0.805, -0.031, 0.760, -0.031);
  planform.lineTo(0.220, -0.031);
  planform.bezierCurveTo(0.175, -0.031, 0.145, -0.016, 0.115, -0.015);
  planform.lineTo(0.055, -0.015);
  planform.closePath();

  const geo = new THREE.ExtrudeGeometry(planform, {
    steps: 1,
    depth: 0.007,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0015,
    bevelSegments: 2,
    curveSegments: 24
  });

  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.0035, 0);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const chordNorm = Math.max(0, Math.min(1, (-z + 0.032) / 0.064));
    const thicknessScale = 0.25 + Math.sin(Math.pow(chordNorm, 0.65) * Math.PI) * 0.95;
    pos.setY(i, y * thicknessScale);

    uv.setXY(i, Math.max(0, Math.min(1, (x - 0.055) / 0.775)), 1.0 - chordNorm);
  }
  geo.computeVertexNormals();

  const mat = style === 'pro700'
    ? new THREE.MeshStandardMaterial({ map: make717BladeTexture(), roughness: 0.28, metalness: 0.22, transparent: true, opacity: 1.0 })
    : new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.32, metalness: 0.2, transparent: true, opacity: 1.0 });

  const mesh = new THREE.Mesh(geo, mat);
  const bolt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.011, 12),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.25 })
  );
  bolt.position.set(0.072, 0, 0);
  mesh.add(bolt);

  return mesh;
}
