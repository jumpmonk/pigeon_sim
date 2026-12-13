import * as THREE from 'three';

const PLUMAGE_VARIANTS = [
  { body: '#9c8c84', head: '#6b5350', bar: '#6e3526', tip: '#483834', neckA: '#6b5350', neckB: '#7a5864', tail: '#8c7a74' }, // Hen ash-red
  { body: '#6e7988', head: '#323945', bar: '#161a22', tip: '#14171e', neckA: '#2f3742', neckB: '#22634d', tail: '#586474' }, // Dark blue-bar
  { body: '#8994a3', head: '#434c59', bar: '#202530', tip: '#1e222b', neckA: '#3f4754', neckB: '#6d3b7a', tail: '#6e7a8a' }, // Silver-blue
  { body: '#75808f', head: '#373e4a', bar: '#181c24', tip: '#161a22', neckA: '#363d49', neckB: '#287058', tail: '#5e6a7a', checker: true }, // Blue-check
  { body: '#94867f', head: '#5c4846', bar: '#633022', tip: '#423330', neckA: '#5e4b49', neckB: '#73505e', tail: '#80706b', checker: true }, // Red-check
  { body: '#a6aeb8', head: '#505866', bar: '#2c3340', tip: '#262c38', neckA: '#4a5260', neckB: '#2e6b58', tail: '#87919e' }, // Pale silver
  { body: '#646e7d', head: '#2b313b', bar: '#14171f', tip: '#11141a', neckA: '#2a303a', neckB: '#63326e', tail: '#4e5866' }, // Deep slate
  { body: '#8c837e', head: '#4f4442', bar: '#4a2c24', tip: '#362b28', neckA: '#4d4240', neckB: '#296652', tail: '#756c68' }  // Bronze-gray
];

function makeCanvas(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  fn(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function applyFlockBirdMorph(rig, idx) {
  const v = PLUMAGE_VARIANTS[idx % PLUMAGE_VARIANTS.length];
  const wingTex = makeCanvas(256, 256, (g) => {
    g.fillStyle = v.body;
    g.fillRect(0, 0, 256, 256);
    for (let y = 14; y < 175; y += 18) {
      for (let x = 0; x < 256; x += 22) {
        const ox = x + ((y / 18) % 2) * 11;
        if (v.checker) {
          g.fillStyle = 'rgba(20, 24, 32, 0.24)';
          g.beginPath(); g.ellipse(ox, y, 7, 4.5, 0.1, 0, Math.PI * 2); g.fill();
        }
        g.strokeStyle = 'rgba(40, 46, 56, 0.30)';
        g.lineWidth = 1.5;
        g.beginPath(); g.arc(ox, y, 11, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      }
    }
    g.fillStyle = v.bar;
    g.fillRect(0, 126, 256, 15);
    g.fillRect(0, 154, 256, 14);
    const tip = g.createLinearGradient(0, 180, 0, 256);
    tip.addColorStop(0, 'rgba(30, 34, 42, 0)');
    tip.addColorStop(1, v.tip);
    g.fillStyle = tip;
    g.fillRect(0, 180, 256, 76);
  });

  const neckTex = makeCanvas(128, 128, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, v.neckA);
    grad.addColorStop(0.48, v.neckB);
    grad.addColorStop(1.0, v.body);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });

  const tailTex = makeCanvas(64, 256, (g) => {
    g.fillStyle = v.tail;
    g.fillRect(0, 0, 64, 256);
    g.fillStyle = v.bar;
    g.fillRect(0, 205, 64, 38);
    g.fillStyle = v.body;
    g.fillRect(0, 243, 64, 13);
  });

  const headMult = 0.91 + ((idx * 7) % 13) * 0.01;
  rig.headGroup?.scale.multiplyScalar(headMult);
  rig.group.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const hex = obj.material.color?.getHexString?.();
    if (obj.material.map && hex === 'ffffff') {
      obj.material = obj.material.clone();
      if (obj.material.roughness < 0.55) obj.material.map = neckTex;
      else if (obj.material.side === THREE.DoubleSide) obj.material.map = tailTex;
      else if (obj.material.roughness < 0.72) obj.material.map = wingTex;
      obj.material.needsUpdate = true;
    } else if (hex === '7c8796') {
      obj.material = obj.material.clone();
      obj.material.color.set(v.body);
      obj.scale.y *= 0.93 + ((idx * 5) % 11) * 0.01;
      obj.scale.z *= 0.91 + ((idx * 3) % 11) * 0.01;
    } else if (hex === '3b424e') {
      obj.material = obj.material.clone();
      obj.material.color.set(v.head);
    }
  });
}
