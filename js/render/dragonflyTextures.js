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

export function createDragonflyTextures() {
  const wing = makeTex(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);

    // Rich iridescent sapphire-teal & amber-gold translucent wing tint
    const wash = g.createLinearGradient(0, 0, w, h * 0.4);
    wash.addColorStop(0.0, 'rgba(180, 145, 55, 0.34)');
    wash.addColorStop(0.28, 'rgba(28, 125, 195, 0.28)');
    wash.addColorStop(0.68, 'rgba(18, 95, 175, 0.34)');
    wash.addColorStop(1.0, 'rgba(35, 145, 185, 0.22)');
    g.fillStyle = wash;
    g.fillRect(0, 0, w, h);

    // Bold, continuous reticulated cell network (prevents sub-pixel dot breakup)
    g.strokeStyle = 'rgba(18, 22, 28, 0.56)';
    g.lineWidth = 2.1;
    const stepX = 22;
    const stepY = 24;
    for (let y = 20; y < h - 10; y += stepY) {
      const row = Math.floor(y / stepY);
      const shift = (row % 2) * (stepX * 0.5);
      for (let x = 8; x < w - 12; x += stepX) {
        const px = x + shift;
        const jit = Math.sin(px * 0.05 + row * 1.4) * 3.0;
        g.beginPath();
        g.moveTo(px, y);
        g.lineTo(px + stepX * 0.5, y + stepY * 0.55 + jit);
        g.lineTo(px + stepX, y);
        g.moveTo(px + stepX * 0.5, y + stepY * 0.55 + jit);
        g.lineTo(px + stepX * 0.5, y + stepY);
        g.stroke();
      }
    }

    // Thick primary longitudinal veins & leading/trailing borders
    const veins = [
      { y0: 8, y1: 12, lw: 7.0, col: 'rgba(14, 16, 20, 0.96)' },
      { y0: 28, y1: 30, lw: 4.5, col: 'rgba(18, 22, 26, 0.92)' },
      { y0: 56, y1: 74, lw: 3.6, col: 'rgba(20, 24, 30, 0.86)' },
      { y0: 96, y1: 170, lw: 3.0, col: 'rgba(22, 26, 32, 0.78)' },
      { y0: 142, y1: 278, lw: 2.6, col: 'rgba(24, 28, 34, 0.70)' },
      { y0: 190, y1: 390, lw: 2.2, col: 'rgba(26, 30, 36, 0.62)' }
    ];
    veins.forEach((v) => {
      g.strokeStyle = v.col;
      g.lineWidth = v.lw;
      g.beginPath();
      g.moveTo(0, v.y0);
      g.bezierCurveTo(w * 0.36, v.y0 + 6, w * 0.72, v.y1 - 4, w - 6, v.y1);
      g.stroke();
    });

    // Nodus & dark pterostigma cell near outer leading edge
    g.fillStyle = 'rgba(14, 16, 20, 0.95)';
    g.fillRect(w * 0.44, 6, 14, 26);
    g.fillStyle = 'rgba(28, 18, 12, 0.96)';
    g.fillRect(w * 0.79, 8, w * 0.11, 22);
  });

  const eye = makeTex(256, 256, (g, w, h) => {
    const grad = g.createRadialGradient(w * 0.35, h * 0.32, 10, w * 0.5, h * 0.5, w * 0.68);
    grad.addColorStop(0.0, '#1e3a5f');
    grad.addColorStop(0.5, '#0f233c');
    grad.addColorStop(1.0, '#070d16');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    g.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    g.lineWidth = 1.0;
    for (let y = 0; y < h; y += 6) {
      const off = ((y / 6) % 2) * 3;
      for (let x = 0; x < w; x += 6) g.strokeRect(x + off, y, 5, 5);
    }
  });

  const thorax = makeTex(256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0.0, '#047857');
    grad.addColorStop(0.45, '#10b981');
    grad.addColorStop(0.80, '#0284c7');
    grad.addColorStop(1.0, '#064e3b');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    g.strokeStyle = 'rgba(8, 15, 22, 0.85)';
    g.lineWidth = 5;
    for (let i = -1; i <= 3; i++) {
      g.beginPath();
      g.moveTo(i * 66, 0);
      g.lineTo(i * 66 + 82, h);
      g.stroke();
    }
  });

  const abdomen = makeTex(256, 256, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, w, 0);
    base.addColorStop(0.0, '#0369a1');
    base.addColorStop(0.5, '#0284c7');
    base.addColorStop(1.0, '#1d4ed8');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);

    // Crisp black segmental inter-ring joints along metallic cobalt abdomen
    g.fillStyle = '#090d16';
    for (let y = 0; y < h; y += 26) {
      g.fillRect(0, y, w, 5);
    }
  });

  return { wing, eye, thorax, abdomen };
}
