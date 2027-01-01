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


export function makeQ580NerveCanopyTexture(accentHex = "#38bdf8") {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const g = c.getContext("2d");

  // Deep gloss carbon-black base
  g.fillStyle = "#0b0e14";
  g.fillRect(0, 0, 1024, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const drawOverlay = () => {
    // Lower belly trim stripe
    g.strokeStyle = accentHex;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(40, 395);
    g.quadraticCurveTo(480, 445, 960, 315);
    g.stroke();
  };

  drawOverlay();

  const img = new Image();
  img.onload = () => {
    // Tile & mirror the left-wing Nerve neural pattern (x=0..495) cleanly across the canopy flanks
    g.drawImage(img, 10, 8, 480, 240, 0, 0, 540, 512);
    g.save();
    g.translate(1024, 0);
    g.scale(-1, 1);
    g.drawImage(img, 10, 8, 480, 240, 0, 0, 520, 512);
    g.restore();

    // Tint white neural lines to each model's stock accent color (keep Q580 Electric #38bdf8 crisp white)
    if (accentHex && accentHex !== "#38bdf8") {
      const hex = accentHex.replace("#", "");
      const ar = parseInt(hex.slice(0, 2), 16) / 255;
      const ag = parseInt(hex.slice(2, 4), 16) / 255;
      const ab = parseInt(hex.slice(4, 6), 16) / 255;
      const imgData = g.getImageData(0, 0, 1024, 512);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = Math.max(d[i], d[i + 1], d[i + 2]);
        if (lum > 45) {
          d[i] = Math.round(lum * ar);
          d[i + 1] = Math.round(lum * ag);
          d[i + 2] = Math.round(lum * ab);
        }
      }
      g.putImageData(imgData, 0, 0);
    }

    // Subtle dark vignette so edges blend into carbon frame
    const vig = g.createLinearGradient(0, 0, 0, 512);
    vig.addColorStop(0, "rgba(9, 11, 15, 0.28)");
    vig.addColorStop(0.5, "rgba(9, 11, 15, 0.0)");
    vig.addColorStop(1, "rgba(9, 11, 15, 0.45)");
    g.fillStyle = vig;
    g.fillRect(0, 0, 1024, 512);

    drawOverlay();
    tex.needsUpdate = true;
  };
  img.src = "./assets/dlg/fury_nerve_top.png?v=4";
  return tex;
}
