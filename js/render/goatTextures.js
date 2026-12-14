import * as THREE from 'three';

export function createFurTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');

  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#f4f6f8');
  grad.addColorStop(0.55, '#e8ecf0');
  grad.addColorStop(1.0, '#cbd5e1');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    g.strokeStyle = i % 3 === 0 ? 'rgba(148, 163, 184, 0.25)' : 'rgba(255, 255, 255, 0.45)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - 6, y + 10);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHornTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');

  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1e2229');
  grad.addColorStop(0.75, '#111318');
  grad.addColorStop(1.0, '#333942');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 256);

  for (let y = 10; y < 235; y += 11) {
    g.fillStyle = 'rgba(203, 213, 225, 0.22)';
    g.fillRect(0, y, 64, 3);
    g.fillStyle = 'rgba(5, 7, 10, 0.55)';
    g.fillRect(0, y + 3, 64, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
