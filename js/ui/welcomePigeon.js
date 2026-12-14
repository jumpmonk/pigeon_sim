import * as THREE from 'three';
import { buildPigeon2Rig } from '../render/pigeon2Model.js';
import { updatePigeon2Rig } from '../render/pigeon2Update.js';

export function initWelcomePigeon() {
  const overlay = document.getElementById('welcomeOverlay');
  if (!overlay || overlay.classList.contains('hidden')) return;

  overlay.style.overflow = 'hidden';

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;';
  overlay.insertBefore(canvas, overlay.firstChild);

  const card = overlay.querySelector('.welcome-card');
  if (card) {
    card.style.position = 'relative';
    card.style.zIndex = '1';
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch (_) {
    canvas.remove();
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 0.4, 5.6);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight('#e0f2fe', '#64748b', 1.8));
  const key = new THREE.DirectionalLight('#fffbeb', 2.4);
  key.position.set(3, 5, 4);
  scene.add(key);

  const rig = buildPigeon2Rig();
  rig.group.scale.set(0.85, 0.82, 0.78);
  scene.add(rig.group);

  const resize = () => {
    const rect = overlay.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  const pos = new THREE.Vector3(0, 0, 0);
  const vel = new THREE.Vector3(1.6, 0.3, 0.4);
  const quat = new THREE.Quaternion();
  const targetQuat = new THREE.Quaternion();
  const upVec = new THREE.Vector3(0, 1, 0);
  const fwdVec = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const localUp = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();

  let orbitAngle = Math.random() * Math.PI * 2;
  let orbitSpeed = 1.35;
  let jinkTimer = 0.25;
  let jinkX = 0;
  let jinkY = 0;
  let jinkZ = 0;
  let glideTimer = 0.6;
  let isGliding = false;

  let rafId = 0;
  let elapsed = 0;
  let last = performance.now();

  const tick = (now) => {
    if (overlay.classList.contains('hidden')) {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      renderer.dispose();
      canvas.remove();
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    elapsed += dt;

    const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z * 0.68;
    const halfW = halfH * camera.aspect * 0.78;

    jinkTimer -= dt;
    if (jinkTimer <= 0) {
      jinkTimer = 0.35 + Math.random() * 1.1;
      jinkX = (Math.random() - 0.5) * halfW * 1.35;
      jinkY = (Math.random() - 0.45) * halfH * 1.25;
      jinkZ = (Math.random() - 0.5) * 1.9;
      if (Math.random() < 0.38) orbitSpeed = -orbitSpeed;
    }

    glideTimer -= dt;
    if (glideTimer <= 0) {
      isGliding = !isGliding;
      glideTimer = isGliding ? (0.4 + Math.random() * 0.8) : (0.65 + Math.random() * 1.3);
    }

    orbitAngle += orbitSpeed * dt;
    const pulse = 0.65 + 0.35 * Math.sin(elapsed * 2.1);
    const tx = Math.max(-halfW, Math.min(halfW, Math.cos(orbitAngle) * halfW * 0.65 * pulse + jinkX));
    const ty = Math.max(-halfH * 0.72, Math.min(halfH * 0.72, Math.sin(orbitAngle * 1.3) * halfH * 0.45 + jinkY));
    const tz = Math.max(-1.2, Math.min(1.2, Math.sin(orbitAngle) * 0.75 + jinkZ));

    const agility = 6.8;
    const damping = 3.3;
    const ax = (tx - pos.x) * agility - vel.x * damping;
    const ay = (ty - pos.y) * agility - vel.y * damping;
    const az = (tz - pos.z) * agility - vel.z * damping;

    vel.x += ax * dt;
    vel.y += ay * dt;
    vel.z += az * dt;
    pos.addScaledVector(vel, dt);

    pos.x = Math.max(-halfW, Math.min(halfW, pos.x));
    pos.y = Math.max(-halfH * 0.75, Math.min(halfH * 0.75, pos.y));
    pos.z = Math.max(-1.3, Math.min(1.3, pos.z));

    const spd = vel.length();
    if (spd > 0.15) {
      fwdVec.copy(vel).divideScalar(spd);
      const horizSpd = Math.hypot(fwdVec.x, fwdVec.z) || 0.001;
      const latAccel = (-fwdVec.z * ax + fwdVec.x * az) / horizSpd;
      const bank = Math.max(-1.15, Math.min(1.15, latAccel * 0.22));

      sideVec.crossVectors(fwdVec, upVec);
      if (sideVec.lengthSq() < 1e-5) sideVec.set(0, 0, 1);
      else sideVec.normalize();

      localUp.crossVectors(sideVec, fwdVec).normalize();
      localUp.applyAxisAngle(fwdVec, bank);
      sideVec.crossVectors(fwdVec, localUp).normalize();

      rotMat.makeBasis(fwdVec, localUp, sideVec);
      targetQuat.setFromRotationMatrix(rotMat);
      quat.slerp(targetQuat, 1 - Math.exp(-dt * 9.0));
    }

    rig.group.position.copy(pos);
    rig.group.quaternion.copy(quat);

    const climbDrive = Math.max(-12, Math.min(14, vel.y * 4.5 + ay * 1.1));
    const birdRoll = Math.max(-1, Math.min(1, (-vel.z * ax + vel.x * az) * 0.12));
    const birdPitch = Math.max(-1, Math.min(1, -vel.y * 0.28));

    updatePigeon2Rig(
      rig,
      {
        grounded: false,
        crashed: false,
        hold: isGliding && vel.y < 0.4,
        q: [quat.w, quat.x, quat.y, quat.z],
        collectiveDeg: climbDrive,
        rpm: 2150,
        airspeed: spd * 3.2
      },
      dt,
      { roll: birdRoll, pitch: birdPitch }
    );

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
}
