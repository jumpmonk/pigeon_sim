import * as THREE from 'three';

function loadCleanSheetTexture(url, cleanFn) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#090b0f';
  g.fillRect(0, 0, 1024, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const img = new Image();
  img.onload = () => {
    g.drawImage(img, 0, 0, 1024, 256);
    if (cleanFn) cleanFn(g, c);
    tex.needsUpdate = true;
  };
  img.src = url;
  return tex;
}

function eraseWithLocalBg(g, sampleX, sampleY, rx, ry, rw, rh) {
  const px = g.getImageData(sampleX, sampleY, 1, 1).data;
  g.fillStyle = `rgb(${px[0]}, ${px[1]}, ${px[2]})`;
  g.fillRect(rx, ry, rw, rh);
}

export function createFuryTopTexture() {
  return loadCleanSheetTexture('./assets/dlg/fury_nerve_top.png?v=4', (g) => {
    // Erase "armsoar composite gliders" & "FURY" on right inner black panel (top-front leading edge y=0..175)
    eraseWithLocalBg(g, 520, 128, 545, 0, 155, 175);
    g.fillStyle = 'rgba(148, 163, 184, 0.25)';
    g.fillRect(0, 184, 1024, 2);
  });
}

export function createFuryBottomTexture() {
  return loadCleanSheetTexture('./assets/dlg/fury_nerve_bot.png?v=4', (g) => {
    eraseWithLocalBg(g, 505, 128, 525, 10, 65, 185);
    eraseWithLocalBg(g, 655, 128, 668, 10, 65, 185);
  });
}

export function createRoseMandalaTopTexture() {
  return loadCleanSheetTexture('./assets/dlg/fury_rose_top.png?v=4', (g) => {
    eraseWithLocalBg(g, 510, 128, 520, 75, 145, 120);
  });
}

export function createRoseMandalaBottomTexture() {
  return loadCleanSheetTexture('./assets/dlg/fury_rose_bot.png?v=4', (g) => {
    eraseWithLocalBg(g, 510, 128, 525, 10, 65, 185);
    eraseWithLocalBg(g, 655, 128, 668, 10, 75, 185);
  });
}
