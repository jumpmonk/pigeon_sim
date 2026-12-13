import * as THREE from 'three';

function makeCanvasTex(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawFn(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createOspreyTextures() {
  const upperWing = makeCanvasTex(256, 256, (g) => {
    g.fillStyle = '#3b2b20';
    g.fillRect(0, 0, 256, 256);
    for (let y = 10; y < 175; y += 16) {
      for (let x = 0; x < 256; x += 20) {
        const ox = x + ((y / 16) % 2) * 10;
        g.fillStyle = '#2d2018';
        g.beginPath();
        g.arc(ox, y, 9.5, 0, Math.PI);
        g.fill();
        g.strokeStyle = 'rgba(214, 198, 178, 0.24)';
        g.lineWidth = 1.4;
        g.beginPath();
        g.arc(ox, y, 10, 0.16 * Math.PI, 0.84 * Math.PI);
        g.stroke();
      }
    }
    const flightGrad = g.createLinearGradient(0, 155, 0, 256);
    flightGrad.addColorStop(0, '#36271d');
    flightGrad.addColorStop(0.65, '#261b14');
    flightGrad.addColorStop(1, '#18110c');
    g.fillStyle = flightGrad;
    g.fillRect(0, 155, 256, 101);
    g.fillStyle = 'rgba(20, 14, 10, 0.35)';
    for (let y = 165; y < 250; y += 16) g.fillRect(0, y, 256, 5);
  });

  const underWing = makeCanvasTex(256, 256, (g) => {
    g.fillStyle = '#f3efe6';
    g.fillRect(0, 0, 256, 150);
    g.strokeStyle = 'rgba(130, 116, 104, 0.20)';
    g.lineWidth = 1.4;
    for (let y = 16; y < 142; y += 18) {
      for (let x = 0; x < 256; x += 22) {
        g.beginPath();
        g.arc(x + ((y / 18) % 2) * 11, y, 10, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();
      }
    }
    g.fillStyle = '#261a13';
    g.beginPath();
    g.ellipse(128, 106, 40, 20, -0.12, 0, Math.PI * 2);
    g.fill();
    for (let y = 144; y < 256; y += 13) {
      g.fillStyle = y % 26 === 0 ? '#5c534c' : '#dad5cc';
      g.fillRect(0, y, 256, 6.5);
    }
    const trailGrad = g.createLinearGradient(0, 214, 0, 256);
    trailGrad.addColorStop(0, 'rgba(38, 28, 22, 0)');
    trailGrad.addColorStop(1, 'rgba(28, 20, 15, 0.94)');
    g.fillStyle = trailGrad;
    g.fillRect(0, 214, 256, 42);
  });

  const primary = makeCanvasTex(64, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#786e66');
    grad.addColorStop(0.45, '#3b2d23');
    grad.addColorStop(1.0, '#17110d');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);
    g.fillStyle = 'rgba(25, 18, 14, 0.32)';
    for (let y = 20; y < 190; y += 24) g.fillRect(0, y, 64, 8);
    g.fillStyle = 'rgba(215, 208, 198, 0.45)';
    g.fillRect(30, 0, 3, 245);
  });

  const body = makeCanvasTex(256, 256, (g) => {
    // White breast & belly across bottom circumference (u = 0.0..0.55 and 0.95..1.0)
    g.fillStyle = '#f4f0e7';
    g.fillRect(0, 0, 256, 256);
    // Rich brown dorsal mantle centered at u = 0.75 (top +Y after LatheGeometry rotateZ(-PI/2))
    g.fillStyle = '#38291e';
    g.fillRect(140, 0, 104, 256);
    for (let y = 12; y < 245; y += 18) {
      for (let x = 144; x < 240; x += 20) {
        const ox = x + ((y / 18) % 2) * 10;
        g.strokeStyle = 'rgba(214, 198, 178, 0.22)';
        g.lineWidth = 1.3;
        g.beginPath();
        g.arc(ox, y, 9, 0.18 * Math.PI, 0.82 * Math.PI);
        g.stroke();
      }
    }
    const neckBlend = g.createLinearGradient(0, 195, 0, 256);
    neckBlend.addColorStop(0, 'rgba(244, 240, 231, 0)');
    neckBlend.addColorStop(1, 'rgba(244, 240, 231, 0.92)');
    g.fillStyle = neckBlend;
    g.fillRect(140, 195, 104, 61);
  });

  const head = makeCanvasTex(128, 128, (g) => {
    g.fillStyle = '#f4f0e7';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#281c14';
    g.fillRect(0, 52, 128, 22);
    g.fillStyle = 'rgba(58, 42, 31, 0.28)';
    for (let i = 0; i < 16; i++) g.fillRect((i * 17) % 118, 12 + (i % 3) * 8, 6, 2.5);
  });

  const tail = makeCanvasTex(64, 256, (g) => {
    g.fillStyle = '#75665b';
    g.fillRect(0, 0, 64, 256);
    for (let y = 22; y < 215; y += 28) {
      g.fillStyle = 'rgba(46, 34, 26, 0.65)';
      g.fillRect(0, y, 64, 10);
    }
    g.fillStyle = '#241a13';
    g.fillRect(0, 218, 64, 26);
    g.fillStyle = '#e6dfd4';
    g.fillRect(0, 244, 64, 12);
  });

  return { upperWing, underWing, primary, body, head, tail };
}
