import * as THREE from 'three';
import { createFurTexture, createHornTexture } from './goatTextures.js';
import { buildGoatHead } from './goatHead.js';

function buildOrganicTorso(mat) {
  const pts = [
    new THREE.Vector2(0.001, -0.35),
    new THREE.Vector2(0.085, -0.31),
    new THREE.Vector2(0.155, -0.22),
    new THREE.Vector2(0.178, -0.10),
    new THREE.Vector2(0.172,  0.02),
    new THREE.Vector2(0.196,  0.15),
    new THREE.Vector2(0.184,  0.25),
    new THREE.Vector2(0.125,  0.32),
    new THREE.Vector2(0.001,  0.35)
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateZ(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (x + 0.35) / 0.70));
    const shoulderArch = Math.exp(-Math.pow((t - 0.72) / 0.20, 2)) * 0.032;
    y = y * (y >= 0 ? 1.04 : 0.96) + shoulderArch;
    z *= (0.80 + Math.sin(t * Math.PI) * 0.06) * (y < 0 ? 0.88 : 1.0);
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0.49, 0);
  return mesh;
}

export function buildGoatMesh() {
  const root = new THREE.Group();
  const furTex = createFurTexture();
  const hornTex = createHornTexture();

  const woolMat = new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.90 });
  const ruffMat = new THREE.MeshStandardMaterial({ color: '#e6ebf0', roughness: 0.94 });
  const faceMat = new THREE.MeshStandardMaterial({ color: '#d8dee6', roughness: 0.84 });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 });
  const hornMat = new THREE.MeshStandardMaterial({ map: hornTex, bumpMap: hornTex, bumpScale: 0.006, roughness: 0.38, metalness: 0.12 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: '#0f1115', roughness: 0.42 });

  root.add(buildOrganicTorso(woolMat));

  const neckPts = [
    new THREE.Vector2(0.001, -0.17),
    new THREE.Vector2(0.125, -0.12),
    new THREE.Vector2(0.112, -0.02),
    new THREE.Vector2(0.088,  0.09),
    new THREE.Vector2(0.072,  0.16),
    new THREE.Vector2(0.001,  0.19)
  ];
  const neckGeo = new THREE.LatheGeometry(neckPts, 20);
  neckGeo.scale(0.95, 1.0, 0.82);
  const neck = new THREE.Mesh(neckGeo, ruffMat);
  neck.position.set(0.30, 0.62, 0);
  neck.rotation.z = -0.58;

  const mane = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 12), ruffMat);
  mane.position.set(0.30, 0.46, 0);
  mane.rotation.z = 2.65;

  const headGroup = buildGoatHead(faceMat, ruffMat, noseMat, hornMat);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.11, 10), woolMat);
  tail.position.set(-0.33, 0.56, 0);
  tail.rotation.z = 0.52;

  root.add(neck, mane, headGroup, tail);

  const legSpecs = [
    { x:  0.20, z: -0.088, phase: 0,       isFront: true },
    { x:  0.20, z:  0.088, phase: Math.PI, isFront: true },
    { x: -0.21, z: -0.088, phase: Math.PI, isFront: false },
    { x: -0.21, z:  0.088, phase: 0,       isFront: false }
  ];

  const legs = legSpecs.map((ls) => {
    const pivot = new THREE.Group();
    pivot.position.set(ls.x, 0.44, ls.z);

    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(ls.isFront ? 0.046 : 0.056, 0.028, 0.22, 12),
      ruffMat
    );
    upper.position.y = -0.10;
    pivot.add(upper);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.21, 0);

    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), faceMat);
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.020, 0.19, 10), faceMat);
    cannon.position.y = -0.095;

    const hoofGroup = new THREE.Group();
    hoofGroup.position.set(0.006, -0.205, 0);
    Array.of(-0.011, 0.011).forEach((hz) => {
      const toe = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.017), hoofMat);
      toe.position.set(0.004, 0, hz);
      hoofGroup.add(toe);
    });

    kneePivot.add(joint, cannon, hoofGroup);
    pivot.add(kneePivot);
    root.add(pivot);

    return { pivot, kneePivot, phase: ls.phase, isFront: ls.isFront };
  });

  return { root, headGroup, legs };
}
