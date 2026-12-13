import * as THREE from 'three';

function makeTex(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPigeon2Textures() {
  const upperWing = makeTex(256, 256, (g) => {
    g.fillStyle = '#7b8694';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(48, 56, 68, 0.30)';
    g.lineWidth = 1.6;
    for (let y = 14; y < 175; y += 18) {
      for (let x = 0; x < 256; x += 22) {
        g.beginPath();
        g.arc(x + ((y / 18) % 2) * 11, y, 11, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();
      }
    }
    g.fillStyle = '#181c24';
    g.fillRect(0, 126, 256, 15);
    g.fillRect(0, 154, 256, 14);
    const tip = g.createLinearGradient(0, 180, 0, 256);
    tip.addColorStop(0, 'rgba(36, 42, 52, 0)');
    tip.addColorStop(1, 'rgba(22, 26, 34, 0.94)');
    g.fillStyle = tip;
    g.fillRect(0, 180, 256, 76);
  });

  const underWing = makeTex(256, 256, (g) => {
    g.fillStyle = '#cbd5e1';
    g.fillRect(0, 0, 256, 170);
    const tip = g.createLinearGradient(0, 165, 0, 256);
    tip.addColorStop(0, '#94a3b8');
    tip.addColorStop(1, '#334155');
    g.fillStyle = tip;
    g.fillRect(0, 165, 256, 91);
  });

  const neck = makeTex(128, 128, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, '#3a414d');
    grad.addColorStop(0.38, '#266b54');
    grad.addColorStop(0.72, '#693875');
    grad.addColorStop(1.0, '#7c8796');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });

  const tail = makeTex(64, 256, (g) => {
    g.fillStyle = '#647080';
    g.fillRect(0, 0, 64, 256);
    g.fillStyle = '#191d24';
    g.fillRect(0, 205, 64, 38);
    g.fillStyle = '#94a3b8';
    g.fillRect(0, 243, 64, 13);
  });

  return { upperWing, underWing, neck, tail };
}
