import { makeQ580NerveCanopyTexture } from './dlgTextures.js';
import * as THREE from 'three';

function makeQ700CanopyTexture(accentHex = '#ff4f14') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');

  // Gloss dark carbon-charcoal base
  g.fillStyle = accentHex === '#38bdf8' ? '#cbd5e1' : '#181b20';
  g.fillRect(0, 0, 512, 256);

  // Subtle smoked windshield tint along upper crown
  g.fillStyle = '#22262f';
  g.beginPath();
  g.moveTo(130, 0);
  g.lineTo(430, 0);
  g.quadraticCurveTo(335, 88, 185, 82);
  g.closePath();
  g.fill();

  // Reversed Q700 lightning-bolt ribbon:
  // Bottom cutout terminates forward (x ≈ 348) of the top cutout (x ≈ 242),
  // with steep, near-vertical short zig-zag step lines
  g.save();
  g.beginPath();
  g.moveTo(32, 74);                                    // 1. Rear tail tip (top)
  g.quadraticCurveTo(145, 70, 242, 78);                // 2. Top-left black wedge terminates further aft (x=242)
  g.lineTo(256, 122);                                  // 3. Steep near-vertical step down into the orange stripe
  g.quadraticCurveTo(380, 134, 502, 134);              // 4. Upper-front orange arm sweeping to nose tip
  g.lineTo(486, 198);                                  // 5. Lower-front orange arm at nose chin
  g.quadraticCurveTo(420, 178, 348, 156);              // 6. Bottom-right black wedge terminates forward (x=348)
  g.lineTo(334, 112);                                  // 7. Steep near-vertical step up into the orange stripe
  g.quadraticCurveTo(185, 96, 32, 74);                 // 8. Lower rear edge tapering cleanly to tail tip
  g.closePath();

  g.fillStyle = accentHex;
  g.fill();

  g.strokeStyle = '#f8fafc';
  g.lineWidth = 3.5;
  g.lineJoin = 'round';
  g.stroke();
  g.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildClassicBody(group) {
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#e89e40', roughness: 0.25, metalness: 0.15 });
  const visorMat = new THREE.MeshStandardMaterial({ color: '#141c28', roughness: 0.12, metalness: 0.6 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: '#242830', roughness: 0.45, metalness: 0.35 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#b4bcc8', roughness: 0.3, metalness: 0.8 });

  const canopyGeo = new THREE.SphereGeometry(0.18, 24, 16);
  canopyGeo.scale(2.3, 0.92, 0.68);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0.22, 0.02, 0);
  group.add(canopy);

  const visorGeo = new THREE.SphereGeometry(0.165, 20, 14);
  visorGeo.scale(1.85, 0.85, 0.66);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0.30, 0.055, 0);
  group.add(visor);

  const boomGeo = new THREE.CylinderGeometry(0.015, 0.024, 0.86, 12);
  boomGeo.rotateZ(Math.PI / 2);
  const boom = new THREE.Mesh(boomGeo, carbonMat);
  boom.position.set(-0.52, 0.04, 0);
  const tailCaseMat = new THREE.MeshStandardMaterial({ color: "#475569", roughness: 0.32, metalness: 0.55 });
  const tailCaseGeo = new THREE.CylinderGeometry(0.0225, 0.0235, 0.076, 16);
  tailCaseGeo.rotateZ(Math.PI / 2);
  const tailCase = new THREE.Mesh(tailCaseGeo, tailCaseMat);
  tailCase.position.set(-0.910, 0.044, 0);
  group.add(boom, tailCase);

  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.008), canopyMat);
  vFin.position.set(-0.92, 0.07, 0);
  vFin.rotation.z = 0.22;
  group.add(vFin);

  const hFin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.008, 0.26), carbonMat);
  hFin.position.set(-0.82, 0.045, 0);
  group.add(hFin);

  const zList = Array.of(-0.14, 0.14);
  const xList = Array.of(-0.16, 0.18);
  zList.forEach((zOff) => {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.66, 8), metalMat);
    skid.rotation.z = Math.PI / 2;
    skid.position.set(0.02, -0.24, zOff);
    group.add(skid);

    xList.forEach((xOff) => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.15, 8), metalMat);
      strut.position.set(xOff, -0.17, zOff * 0.85);
      strut.rotation.x = zOff > 0 ? -0.22 : 0.22;
      group.add(strut);
    });
  });

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 10), metalMat);
  mast.position.set(0, 0.17, 0);
  group.add(mast);
}

export function buildPro700Body(group, variant = "pro700", canopyStyle = "default") {
  const isNitro = variant === "pro700_nitro" || variant === "pro580_nitro" || variant === true;
  const is580 = variant === "pro580" || variant === "pro580_nitro";
  const isQs1 = variant === "qs1";
  const accentHex = variant === 'pro580_nitro' ? '#ff1493' : isNitro ? '#39ff14' : isQs1 ? '#facc15' : is580 ? '#38bdf8' : '#ff4f14';
  const useNerveCanopy = canopyStyle === "nerve" || (canopyStyle === "default" && is580);
  const canopyTex = useNerveCanopy ? makeQ580NerveCanopyTexture(accentHex) : makeQ700CanopyTexture(accentHex);
  const canopyMat = new THREE.MeshStandardMaterial({ map: canopyTex, roughness: useNerveCanopy ? 0.22 : (is580 ? 0.27 : 0.2), metalness: useNerveCanopy ? 0.18 : (is580 ? 0.32 : 0.16) });
  const carbonMat = new THREE.MeshStandardMaterial({ color: '#16181d', roughness: 0.38, metalness: 0.35 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#20242c', roughness: 0.35, metalness: 0.5 });
  const alumMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.26, metalness: 0.82 });
  const gearMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.1 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: (is580 && !isNitro) ? "#e2e8f0" : accentHex, roughness: is580 ? 0.30 : 0.28, metalness: is580 ? 0.42 : 0.15 });

  // Seamless curved Q700 canopy profile
  const profile = new THREE.Shape();
  profile.moveTo(-0.15, 0.044);
  profile.bezierCurveTo(-0.04, 0.042, 0.04, 0.002, 0.095, -0.088);
  profile.bezierCurveTo(0.19, -0.098, 0.29, -0.058, 0.34, -0.008);
  profile.bezierCurveTo(0.24, 0.085, 0.06, 0.122, -0.15, 0.078);
  profile.closePath();

  const canopyGeo = new THREE.ExtrudeGeometry(profile, {
    steps: 1, depth: 0.082, bevelEnabled: true, bevelThickness: 0.032, bevelSize: 0.022, bevelSegments: 5, curveSegments: 36
  });
  canopyGeo.translate(0, 0, -0.041);

  const pos = canopyGeo.attributes.position;
  const uv = canopyGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const noseFactor = x > 0.06 ? Math.max(0.14, 1.0 - Math.pow((x - 0.06) / 0.30, 1.3) * 0.86) : 1.0;
    const rearFactor = x < -0.03 ? Math.max(0.45, 1.0 - ((-0.03 - x) / 0.15) * 0.55) : 1.0;
    pos.setZ(i, pos.getZ(i) * noseFactor * rearFactor);
    uv.setXY(i, Math.max(0, Math.min(1, (x + 0.18) / 0.55)), Math.max(0, Math.min(1, (y + 0.12) / 0.26)));
  }
  canopyGeo.computeVertexNormals();

  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0.01, 0.0, 0);
  group.add(canopy);

  Array.of(-0.048, 0.048).forEach((zSide) => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.085, 0.005), frameMat);
    plate.position.set(-0.015, -0.008, zSide);
    group.add(plate);
  });

  const lipoPack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.042, 0.068), carbonMat);
  lipoPack.position.set(0.025, -0.028, 0);
  lipoPack.rotation.z = -0.14;

  const mainGear = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.012, 24), gearMat);
  mainGear.position.set(-0.015, -0.005, 0);
  if (isNitro) {
    // Finned nitro cylinder head, amber fuel header tank, and side-mounted aluminum tuned pipe
    const headBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.062, 16), alumMat);
    headBlock.position.set(0.036, 0.015, 0);
    for (let f = 0; f < 5; f++) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.004, 18), alumMat);
      fin.position.set(0.036, -0.004 + f * 0.011, 0);
      group.add(fin);
    }
    // Translucent left-side fuel tank with draining pink nitro fuel column
    const tankShell = new THREE.Mesh(
      new THREE.BoxGeometry(0.115, 0.056, 0.036),
      new THREE.MeshPhysicalMaterial({ color: "#f8fafc", transparent: true, opacity: 0.34, roughness: 0.18, depthWrite: false })
    );
    tankShell.position.set(0.015, -0.022, -0.068);
    const pinkFuel = new THREE.Mesh(
      new THREE.BoxGeometry(0.108, 0.050, 0.030),
      new THREE.MeshStandardMaterial({ color: "#ff4db8", emissive: "#ec4899", emissiveIntensity: 0.32, transparent: true, opacity: 0.88, roughness: 0.22 })
    );
    pinkFuel.position.set(0.015, -0.022, -0.068);
    group.userData.nitroFuelMesh = pinkFuel;
    const pipeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.027, 0.24, 16), alumMat);
    pipeBody.rotation.z = Math.PI * 0.52;
    pipeBody.position.set(-0.08, -0.088, 0.072);
    const stinger = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.075, 10), alumMat);
    stinger.rotation.z = Math.PI * 0.56;
    stinger.rotation.y = -0.22;
    stinger.position.set(-0.21, -0.098, 0.082);
    group.add(headBlock, tankShell, pinkFuel, pipeBody, stinger, mainGear);
  } else {
    const motorCan = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.055, 16), orangeMat);
    motorCan.position.set(0.04, 0.028, 0);
    group.add(lipoPack, motorCan, mainGear);
  }

  // Lowered stout dark carbon 700-class tail boom
  const boomGeo = new THREE.CylinderGeometry(0.020, 0.026, 0.80, 16);
  boomGeo.rotateZ(Math.PI / 2);
  const boom = new THREE.Mesh(boomGeo, carbonMat);
  boom.position.set(-0.51, 0.044, 0);
  const tailCaseMat = new THREE.MeshStandardMaterial({ color: "#475569", roughness: 0.32, metalness: 0.55 });
  const tailCaseGeo = new THREE.CylinderGeometry(0.0225, 0.0235, 0.076, 16);
  tailCaseGeo.rotateZ(Math.PI / 2);
  const tailCase = new THREE.Mesh(tailCaseGeo, tailCaseMat);
  tailCase.position.set(-0.910, 0.044, 0);
  group.add(boom, tailCase);

  // Narrow neon-orange under-boom vertical tail fin / skid
  const finShape = new THREE.Shape();
  finShape.moveTo(0.015, 0.0);
  finShape.lineTo(0.052, 0.0);
  finShape.lineTo(0.002, -0.175);
  finShape.lineTo(-0.026, -0.175);
  finShape.closePath();
  const vFinGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.004, bevelEnabled: false });
  vFinGeo.translate(0, 0, -0.002);
  const vFin = new THREE.Mesh(vFinGeo, orangeMat);
  vFin.position.set(-0.94, 0.034, 0);
  group.add(vFin);

  // Vertically flat orange carbon landing skids + two-tone struts (top 3/4 black, bottom 1/4 orange)
  Array.of(-0.115, 0.115).forEach((zOff) => {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.212, 0.013, 0.0035), orangeMat);
    skid.position.set(-0.014, -0.145, zOff);
    group.add(skid);

    const bowCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0.092, -0.145, zOff),
      new THREE.Vector3(0.120, -0.145, zOff),
      new THREE.Vector3(0.135, -0.126, zOff)
    );
    const pts = bowCurve.getPoints(5);
    for (let s = 0; s < 5; s++) {
      const p0 = pts[s];
      const p1 = pts[s + 1];
      const seg = new THREE.Mesh(new THREE.BoxGeometry(p0.distanceTo(p1) + 0.002, 0.013, 0.0035), orangeMat);
      seg.position.copy(p0).lerp(p1, 0.5);
      seg.rotation.z = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      group.add(seg);
    }

    Array.of(-0.102, 0.088).forEach((xOff) => {
      const strutGroup = new THREE.Group();
      strutGroup.position.set(xOff, -0.112, zOff * 0.85);
      strutGroup.rotation.x = zOff > 0 ? -0.24 : 0.24;
      strutGroup.rotation.z = -0.22;

      const topBlack = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.051, 0.004), carbonMat);
      topBlack.position.y = 0.0085;

      const botOrange = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.017, 0.004), orangeMat);
      botOrange.position.y = -0.0255;

      strutGroup.add(topBlack, botOrange);
      group.add(strutGroup);
    });
  });

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.12, 12), alumMat);
  mast.position.set(0, 0.145, 0);
  const swash = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.014, 16), orangeMat);
  swash.position.set(0, 0.122, 0);
  group.add(mast, swash);
}

function make717BladeTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');

  // Raw dark carbon-fiber weave body
  g.fillStyle = '#1f2228';
  g.fillRect(0, 0, 512, 128);

  // Subtle woven carbon texture lines
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  g.lineWidth = 1;
  for (let x = 0; x < 512; x += 6) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 24, 128);
    g.stroke();
  }

  // Gloss black root grip section (left side, x = 0..95)
  g.fillStyle = '#0d0f13';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(105, 0);
  g.lineTo(80, 128);
  g.lineTo(0, 128);
  g.closePath();
  g.fill();

  // Crisp white leading-edge strip along the working span (top edge, y = 0..22)
  g.fillStyle = '#f1f5f9';
  g.beginPath();
  g.moveTo(92, 0);
  g.lineTo(512, 0);
  g.lineTo(512, 22);
  g.lineTo(108, 20);
  g.closePath();
  g.fill();

  // Swept white high-visibility blade tip (right side, x = 435..512)
  g.beginPath();
  g.moveTo(445, 0);
  g.lineTo(512, 0);
  g.lineTo(512, 128);
  g.lineTo(420, 128);
  g.closePath();
  g.fill();

  // Gold/amber root emblem diamond & "717" tip stencil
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
  // Planform in X-Z plane (X = spanwise 0.055m -> 0.83m, Z = chordwise leading +Z to trailing -Z)
  // Models the narrow root tang, curved shoulder transition, full 62mm chord, and rounded swept tip
  const planform = new THREE.Shape();
  planform.moveTo(0.055, 0.015);                                  // Root grip leading edge
  planform.lineTo(0.145, 0.017);                                  // Root neck leading edge
  planform.bezierCurveTo(0.175, 0.025, 0.205, 0.031, 0.245, 0.031); // Smooth transition to full leading edge
  planform.lineTo(0.765, 0.031);                                  // Straight working leading edge
  planform.bezierCurveTo(0.805, 0.030, 0.828, 0.016, 0.830, -0.004); // Rounded aerodynamic tip nose
  planform.bezierCurveTo(0.828, -0.022, 0.805, -0.031, 0.760, -0.031); // Swept tip trailing corner
  planform.lineTo(0.220, -0.031);                                 // Straight working trailing edge
  planform.bezierCurveTo(0.175, -0.031, 0.145, -0.016, 0.115, -0.015); // Curved root shoulder cut-in
  planform.lineTo(0.055, -0.015);                                 // Root grip trailing edge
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

  // Rotate from X-Y extrude space into horizontal X-Z rotor plane
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.0035, 0);

  // Sculpt symmetrical airfoil thickness profile (thick leading spar -> razor-thin trailing edge)
  // and map spanwise/chordwise UVs cleanly across the blade
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    // Note: rotateX(-PI/2) maps original +Y to -Z (leading edge at -Z, trailing edge at +Z)
    const chordNorm = Math.max(0, Math.min(1, (-z + 0.032) / 0.064)); // 1 = leading edge, 0 = trailing edge
    const thicknessScale = 0.25 + Math.sin(Math.pow(chordNorm, 0.65) * Math.PI) * 0.95;
    pos.setY(i, y * thicknessScale);

    const u = Math.max(0, Math.min(1, (x - 0.055) / 0.775));
    const v = 1.0 - chordNorm; // v=0 at leading edge (top of texture), v=1 at trailing edge
    uv.setXY(i, u, v);
  }
  geo.computeVertexNormals();

  const mat = style === 'pro700'
    ? new THREE.MeshStandardMaterial({ map: make717BladeTexture(), roughness: 0.28, metalness: 0.22 })
    : new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.32, metalness: 0.2 });

  const mesh = new THREE.Mesh(geo, mat);

  // Root bolt hole collar detail
  const bolt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.011, 12),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.25 })
  );
  bolt.position.set(0.072, 0, 0);
  mesh.add(bolt);

  return mesh;
}
