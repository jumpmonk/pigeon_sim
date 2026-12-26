import * as THREE from 'three';
import { HeliModel } from '../render/heliModel.js';
import { formatModelName } from '../ui/autoPanel.js';

let sharedPreview = null;

function getSharedPreview() {
  if (sharedPreview) return sharedPreview;

  const offCanvas = document.createElement('canvas');
  offCanvas.width = 220;
  offCanvas.height = 195;

  const renderer = new THREE.WebGLRenderer({ canvas: offCanvas, antialias: true, alpha: false });
  renderer.setSize(220, 195, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#090f1d');

  // Subtle horizon reference ring around the helicopter
  const ringGeo = new THREE.RingGeometry(1.48, 1.51, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#334155', side: THREE.DoubleSide, transparent: true, opacity: 0.45 });
  scene.add(new THREE.Mesh(ringGeo, ringMat));

  scene.add(new THREE.HemisphereLight('#e0f2fe', '#1e293b', 1.35));
  const keyLight = new THREE.DirectionalLight('#fffbeb', 1.85);
  keyLight.position.set(3.5, 5.0, 4.0);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight('#38bdf8', 0.85);
  rimLight.position.set(-4.0, 2.5, -3.5);
  scene.add(rimLight);

  const camera = new THREE.PerspectiveCamera(34, 220 / 195, 0.1, 30);
  const heliModel = new HeliModel(scene);
  heliModel.airframeShadow.mesh.visible = false;

  sharedPreview = { offCanvas, renderer, scene, camera, heliModel };
  return sharedPreview;
}

export function renderAutoHeliFrame(targetCanvas, frame, modelStyle = 'pro700') {
  const g = targetCanvas.getContext('2d');
  if (!g || !frame) return;

  if (typeof targetCanvas._camYaw !== 'number') {
    targetCanvas._camYaw = 0.52;
    targetCanvas._camPitch = 0.26;
    targetCanvas._lastFrame = frame;
    targetCanvas._modelStyle = modelStyle;
    targetCanvas.style.cursor = 'grab';
    targetCanvas.onpointerdown = (e) => {
      targetCanvas._dragX = e.clientX;
      targetCanvas._dragY = e.clientY;
      targetCanvas.setPointerCapture?.(e.pointerId);
    };
    targetCanvas.onpointermove = (e) => {
      if (typeof targetCanvas._dragX !== 'number') return;
      targetCanvas._camYaw += (e.clientX - targetCanvas._dragX) * 0.015;
      targetCanvas._camPitch = Math.max(-1.05, Math.min(1.05, targetCanvas._camPitch + (e.clientY - targetCanvas._dragY) * 0.015));
      targetCanvas._dragX = e.clientX;
      targetCanvas._dragY = e.clientY;
      renderAutoHeliFrame(targetCanvas, targetCanvas._lastFrame, targetCanvas._modelStyle);
    };
    targetCanvas.onpointerup = () => { targetCanvas._dragX = undefined; };
  }
  targetCanvas._lastFrame = frame;
  targetCanvas._modelStyle = modelStyle;

  const { offCanvas, renderer, scene, camera, heliModel } = getSharedPreview();
  const resolvedStyle = modelStyle && !['pigeon', 'pigeon_pair', 'pigeon_flock', 'osprey', 'osprey_swifts', 'harpy', 'barn_owl', 'dragonfly', 'dolphin'].includes(modelStyle)
    ? modelStyle
    : 'pro700';

  if (heliModel.currentStyle !== resolvedStyle) {
    heliModel.setModelStyle(resolvedStyle);
    heliModel.airframeShadow.mesh.visible = false;
  }

  const q = frame.q || Array.of(0, 0, 0, 1);
  const proxyHeli = {
    x: 0,
    y: 0,
    z: 0,
    q,
    rpm: Number(frame.rpm) || 0,
    collectiveDeg: Number(frame.colDeg) || 0,
    upright: frame.up !== false,
    grounded: Boolean(frame.gnd),
    crashed: Boolean(frame.crashed),
    hold: Boolean(frame.hold),
    isHeliModel: true,
    heliModel: resolvedStyle,
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0
  };

  heliModel.update(proxyHeli, { y: -10 }, 0.016, null, null, null);
  heliModel.root.position.set(0, 0, 0);
  heliModel.airframeShadow.mesh.visible = false;

  const dist = 3.55;
  const cy = Math.cos(targetCanvas._camPitch);
  camera.position.set(
    Math.sin(targetCanvas._camYaw) * cy * dist,
    Math.sin(targetCanvas._camPitch) * dist,
    Math.cos(targetCanvas._camYaw) * cy * dist
  );
  camera.lookAt(0, 0.04, 0);

  renderer.render(scene, camera);

  g.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  g.drawImage(offCanvas, 0, 0, targetCanvas.width, targetCanvas.height);

  g.font = '700 10px system-ui, sans-serif';
  g.fillStyle = '#e2e8f0';
  g.fillText(`${formatModelName(resolvedStyle)} • ${frame.up ? 'UPRIGHT' : 'INVERTED'}`, 8, 14);
  g.fillStyle = '#94a3b8';
  g.fillText('Close Crop (drag to orbit)', 8, targetCanvas.height - 6);
}
