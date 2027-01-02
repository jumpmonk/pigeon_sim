import * as THREE from 'three';
import { createFuryTopTexture, createFuryBottomTexture, createRoseMandalaTopTexture, createRoseMandalaBottomTexture, createBgreenTopTexture, createBgreenBottomTexture } from './dlgTextures.js';

function evalFuryPlanform(absZ, spanScale = 1.0) {
  const halfSpan = 0.75 * spanScale;
  const t = Math.min(1, absZ / halfSpan);
  const ellip = Math.pow(Math.max(0.012, 1 - Math.pow(t, 3.8)), 0.34);
  const chordScale = 1 + (spanScale - 1) * 0.35;
  const xLead = (0.088 * ellip - 0.022 * Math.pow(t, 2.4)) * chordScale;
  const xTrail = (-0.104 * ellip - 0.012 * Math.pow(t, 2.4)) * chordScale;
  const chord = Math.max(0.010, xLead - xTrail);
  const hingeX = Math.max(xTrail + 0.004, Math.min(xLead - 0.004, -0.052 * chordScale));
  const polyhedralY = absZ <= 0.44 * spanScale
    ? absZ * 0.082
    : 0.44 * spanScale * 0.082 + (absZ - 0.44 * spanScale) * 0.160;
  return { xLead, xTrail, hingeX, chord, polyhedralY, t };
}

function buildUnifiedWingHalf(side, topMat, botMat, edgeMat, spanScale = 1.0) {
  const segsZ = 44;
  const halfSpan = 0.75 * spanScale;
  const zStart = side < 0 ? -halfSpan : 0.0;
  const zEnd = side < 0 ? 0.0 : halfSpan;
  const pos = [];
  const uvs = [];
  const topIdx = [];
  const botIdx = [];
  const edgeIdx = [];
  const hingeMeta = [];

  const chordScale = 1 + (spanScale - 1) * 0.35;
  const xMinPlan = -0.112 * chordScale;
  const xMaxPlan = 0.092 * chordScale;
  const spanX = xMaxPlan - xMinPlan;

  for (let iz = 0; iz <= segsZ; iz++) {
    const z = zStart + (zEnd - zStart) * (iz / segsZ);
    const absZ = Math.abs(z);
    const { xLead, xTrail, hingeX, polyhedralY, t } = evalFuryPlanform(absZ, spanScale);
    const thick = 0.011 * chordScale * (1 - t * 0.62);
    const u = (z + halfSpan) / (2 * halfSpan);

    const vLead = Math.max(0, Math.min(1, (xLead - xMinPlan) / spanX));
    const vHinge = Math.max(0, Math.min(1, (hingeX - xMinPlan) / spanX));
    const vTrail = Math.max(0, Math.min(1, (xTrail - xMinPlan) / spanX));

    pos.push(
      xLead, polyhedralY + thick * 0.65, z,
      xLead, polyhedralY - thick * 0.35, z,
      hingeX, polyhedralY + thick * 0.34, z,
      hingeX, polyhedralY - thick * 0.18, z,
      xTrail, polyhedralY + thick * 0.10, z,
      xTrail, polyhedralY - thick * 0.06, z
    );
    uvs.push(
      u, vLead, u, vLead,
      u, vHinge, u, vHinge,
      u, vTrail, u, vTrail
    );
    hingeMeta.push({
      hingeX,
      polyhedralY,
      dxTop: xTrail - hingeX,
      dyTop: thick * 0.10 - thick * 0.34,
      dxBot: xTrail - hingeX,
      dyBot: -thick * 0.06 - -thick * 0.18,
      active: absZ >= 0.032 * spanScale && absZ <= 0.695 * spanScale
    });
  }

  for (let iz = 0; iz < segsZ; iz++) {
    const a = iz * 6;
    const b = (iz + 1) * 6;
    topIdx.push(
      a, a + 2, b, a + 2, b + 2, b,
      a + 2, a + 4, b + 2, a + 4, b + 4, b + 2
    );
    botIdx.push(
      a + 1, b + 1, a + 3, a + 3, b + 1, b + 3,
      a + 3, b + 3, a + 5, a + 5, b + 3, b + 5
    );
    edgeIdx.push(
      a, b, a + 1, a + 1, b, b + 1,
      a + 4, a + 5, b + 4, a + 5, b + 5, b + 4
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex([...topIdx, ...botIdx, ...edgeIdx]);
  geo.computeVertexNormals();

  geo.addGroup(0, topIdx.length, 0);
  geo.addGroup(topIdx.length, botIdx.length, 1);
  geo.addGroup(topIdx.length + botIdx.length, edgeIdx.length, 2);

  const mesh = new THREE.Mesh(geo, Array.of(topMat, botMat, edgeMat));
  mesh.position.set(0, 0.016, 0);
  return { mesh, geo, hingeMeta, lastAngle: NaN };
}

function setFlaperonAngle(wing, angleRad) {
  if (!wing || Math.abs((wing.lastAngle ?? NaN) - angleRad) < 0.002) return;
  wing.lastAngle = angleRad;
  const pos = wing.geo.attributes.position;
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);

  for (let iz = 0; iz < wing.hingeMeta.length; iz++) {
    const m = wing.hingeMeta[iz];
    const a = m.active ? angleRad : 0;
    const c = m.active ? cosA : 1;
    const s = m.active ? sinA : 0;
    const base = iz * 6;

    const rxTop = m.dxTop * c - m.dyTop * s;
    const ryTop = m.dxTop * s + m.dyTop * c;
    pos.setXY(base + 4, m.hingeX + rxTop, m.polyhedralY + (a === 0 ? m.dyTop : ryTop) + 0.0015);

    const rxBot = m.dxBot * c - m.dyBot * s;
    const ryBot = m.dxBot * s + m.dyBot * c;
    pos.setXY(base + 5, m.hingeX + rxBot, m.polyhedralY + (a === 0 ? m.dyBot : ryBot) - 0.001);
  }
  pos.needsUpdate = true;
  wing.geo.computeVertexNormals();
}

function buildConicalFuselage(mat) {
  const pts = [
    new THREE.Vector2(0.001, -0.76),
    new THREE.Vector2(0.0042, -0.66),
    new THREE.Vector2(0.0075, -0.44),
    new THREE.Vector2(0.0115, -0.22),
    new THREE.Vector2(0.0175, -0.06),
    new THREE.Vector2(0.0205, 0.06),
    new THREE.Vector2(0.0195, 0.16),
    new THREE.Vector2(0.0145, 0.25),
    new THREE.Vector2(0.0065, 0.305),
    new THREE.Vector2(0.001, 0.32)
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.rotateZ(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const podBlend = Math.max(0, Math.min(1, (x + 0.10) / 0.36));
    pos.setXYZ(i, x, y * (1 + podBlend * 0.16) - 0.008, z * (1 - podBlend * 0.10));
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

export function buildDlgRig(variant = 'dlg_15m') {
  const group = new THREE.Group();
  const is10m = variant === 'dlg_10m';
  const topTex = is10m ? createBgreenTopTexture() : variant === 'dlg_15m_pink' ? createRoseMandalaTopTexture() : createFuryTopTexture();
  const botTex = is10m ? createBgreenBottomTexture() : variant === 'dlg_15m_pink' ? createRoseMandalaBottomTexture() : createFuryBottomTexture();
  const spanScale = is10m ? (1.0 / 1.5) : variant === 'dlg_15m_pink' ? (2.5 / 1.5) : 1.0;
  const tipHex = is10m ? '#f48fb1' : variant === 'dlg_15m_pink' ? '#f48fb1' : '#f05438';

  const topMat = new THREE.MeshPhysicalMaterial({ map: topTex, roughness: 0.20, metalness: 0.12, clearcoat: 0.85, clearcoatRoughness: 0.12 });
  const botMat = new THREE.MeshPhysicalMaterial({ map: botTex, roughness: 0.22, metalness: 0.12, clearcoat: 0.80, clearcoatRoughness: 0.14 });
  const carbonMat = new THREE.MeshPhysicalMaterial({ color: '#111419', roughness: 0.22, metalness: 0.35, clearcoat: 0.75 });
  const accentMat = new THREE.MeshStandardMaterial({ color: tipHex, roughness: 0.25 });

  group.add(buildConicalFuselage(carbonMat));

  const finShape = new THREE.Shape();
  finShape.moveTo(0.048, -0.085);
  finShape.bezierCurveTo(0.032, -0.020, 0.012, 0.075, -0.018, 0.115);
  finShape.bezierCurveTo(-0.032, 0.122, -0.042, 0.110, -0.042, 0.092);
  finShape.lineTo(-0.042, -0.082);
  finShape.bezierCurveTo(-0.036, -0.096, 0.015, -0.095, 0.048, -0.085);
  const vTailGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.003, bevelEnabled: false });
  vTailGeo.translate(0, 0, -0.0015);
  const vTail = new THREE.Mesh(vTailGeo, carbonMat);
  vTail.position.set(-0.688, 0.026, 0);

  const rudShape = new THREE.Shape();
  rudShape.moveTo(0.0, 0.102);
  rudShape.bezierCurveTo(-0.020, 0.096, -0.034, 0.055, -0.036, 0.005);
  rudShape.bezierCurveTo(-0.034, -0.045, -0.020, -0.082, 0.0, -0.086);
  rudShape.closePath();
  const rudGeo = new THREE.ExtrudeGeometry(rudShape, { depth: 0.0026, bevelEnabled: false });
  rudGeo.translate(0, 0, -0.0013);
  const rudderPivot = new THREE.Group();
  rudderPivot.position.set(-0.730, 0.026, 0);
  rudderPivot.add(new THREE.Mesh(rudGeo, carbonMat));

  const stabShape = new THREE.Shape();
  stabShape.moveTo(0.036, 0.0);
  stabShape.bezierCurveTo(0.034, 0.085, 0.018, 0.148, -0.004, 0.156);
  stabShape.bezierCurveTo(-0.022, 0.156, -0.032, 0.095, -0.034, 0.0);
  stabShape.bezierCurveTo(-0.032, -0.095, -0.022, -0.156, -0.004, -0.156);
  stabShape.bezierCurveTo(0.018, -0.148, 0.034, -0.085, 0.036, 0.0);
  const hStabGeo = new THREE.ExtrudeGeometry(stabShape, { depth: 0.003, bevelEnabled: false });
  hStabGeo.rotateX(-Math.PI / 2);
  hStabGeo.translate(0, -0.0015, 0);
  const hStabPivot = new THREE.Group();
  hStabPivot.position.set(-0.672, 0.014, 0);
  hStabPivot.add(new THREE.Mesh(hStabGeo, carbonMat));

  group.add(vTail, rudderPivot, hStabPivot);

  const leftWing = buildUnifiedWingHalf(-1, topMat, botMat, carbonMat, spanScale);
  const rightWing = buildUnifiedWingHalf(1, topMat, botMat, carbonMat, spanScale);
  group.add(leftWing.mesh, rightWing.mesh);

  const tipSt = evalFuryPlanform(0.735 * spanScale, spanScale);
  const pegShape = new THREE.Shape();
  pegShape.moveTo(-0.015, -0.025);
  pegShape.lineTo(-0.015, 0.025);
  pegShape.bezierCurveTo(-0.015, 0.041, 0.015, 0.041, 0.015, 0.025);
  pegShape.lineTo(0.015, -0.025);
  pegShape.bezierCurveTo(0.015, -0.041, -0.015, -0.041, -0.015, -0.025);
  const pegGeo = new THREE.ExtrudeGeometry(pegShape, { depth: 0.0035, bevelEnabled: false });
  pegGeo.translate(0, 0, -0.00175);
  const peg = new THREE.Mesh(pegGeo, accentMat);
  peg.position.set((tipSt.xLead + tipSt.xTrail) * 0.5, 0.016 + tipSt.polyhedralY, -0.738 * spanScale);
  group.add(peg);

  return { group, leftWing, rightWing, hStabPivot, rudderPivot };
}

export function updateDlgRig(rig, heli, sticks = null) {
  if (!rig) return;
  const camber = Math.max(-1, Math.min(1, (heli.collectiveDeg || 0) / 8.0));
  const roll = Math.max(-1, Math.min(1, sticks?.roll ?? 0));
  const pitch = Math.max(-1, Math.min(1, sticks?.pitch ?? 0));
  const yaw = Math.max(-1, Math.min(1, sticks?.yaw ?? 0));

  const brakeAngle = heli.hold ? 0.72 : 0;
  const camberAngle = camber * 0.36;

  setFlaperonAngle(rig.leftWing, Math.min(0.88, camberAngle + brakeAngle) - roll * 0.28);
  setFlaperonAngle(rig.rightWing, Math.min(0.88, camberAngle + brakeAngle) + roll * 0.28);
  rig.hStabPivot.rotation.z = pitch * 0.24 - (heli.hold ? 0.10 : 0);
  rig.rudderPivot.rotation.y = -yaw * 0.34;
}
