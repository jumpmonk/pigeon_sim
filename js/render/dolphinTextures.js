import * as THREE from 'three';

function makeTex(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function createDolphinTextures() {
  const body = makeTex(512, 512, (g, w, h) => {
    // Smooth counter-shading around circumference: u=0.25 dorsal top, u=0.75 ventral belly
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0.00, '#788490');
    grad.addColorStop(0.16, '#566270');
    grad.addColorStop(0.25, '#465260');
    grad.addColorStop(0.34, '#566270');
    grad.addColorStop(0.50, '#85909c');
    grad.addColorStop(0.64, '#cbd4dc');
    grad.addColorStop(0.75, '#e8e2e4');
    grad.addColorStop(0.86, '#cbd4dc');
    grad.addColorStop(1.00, '#788490');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // Subtle organic skin sheen variation
    for (let i = 0; i < 160; i++) {
      const x = (i * 73) % w;
      const y = (i * 137) % h;
      g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(15,23,42,0.03)';
      g.beginPath();
      g.ellipse(x, y, 10 + (i % 12), 24 + (i % 24), 0, 0, Math.PI * 2);
      g.fill();
    }
  });

  const fin = makeTex(256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#434f5c');
    grad.addColorStop(0.6, '#586573');
    grad.addColorStop(1, '#36414d');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });

  return { body, fin };
}
