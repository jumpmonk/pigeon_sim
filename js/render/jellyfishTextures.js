import * as THREE from 'three';

function makeTex(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createJellyfishTextures(palette) {
  // LatheGeometry UV: u wraps around bell circumference (0..1), v runs from margin (0) to apex (1)
  const bell = makeTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);

    // Translucent mesoglea gradient: glowing scalloped margin -> delicate apex dome
    const vGrad = g.createLinearGradient(0, h, 0, 0);
    vGrad.addColorStop(0.00, palette.rim);
    vGrad.addColorStop(0.14, palette.bell);
    vGrad.addColorStop(0.55, palette.mid);
    vGrad.addColorStop(1.00, palette.apex);
    g.fillStyle = vGrad;
    g.fillRect(0, 0, w, h);

    // 16 bioluminescent radial canals & speckled nematocyst dots
    for (let i = 0; i < 16; i++) {
      const x = (i / 16) * w + 8;
      const canal = g.createLinearGradient(0, h, 0, h * 0.25);
      canal.addColorStop(0, palette.core);
      canal.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = canal;
      g.lineWidth = i % 2 === 0 ? 2.4 : 1.3;
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x, h * 0.22);
      g.stroke();
    }

    // Subtle bioluminescent margin spots
    g.fillStyle = palette.core;
    for (let i = 0; i < 48; i++) {
      const x = (i * 37) % w;
      const y = h * (0.68 + ((i * 19) % 30) * 0.01);
      g.beginPath();
      g.arc(x, y, 1.3 + (i % 2) * 0.8, 0, Math.PI * 2);
      g.fill();
    }
  });

  const arm = makeTex(64, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, palette.core);
    grad.addColorStop(0.45, palette.tentacle);
    grad.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // Delicate longitudinal frill veins along oral arms
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(w * 0.5, 0);
    g.lineTo(w * 0.5, h);
    g.stroke();
  });

  return { bell, arm };
}
