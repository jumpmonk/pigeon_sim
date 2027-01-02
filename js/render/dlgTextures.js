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

function cleanWhiteTextInBox(g, x0, y0, w, h) {
  const img = g.getImageData(x0, y0, w, h);
  const d = img.data;
  const isTextPx = (idx) => {
    const r = d[idx], gr = d[idx + 1], b = d[idx + 2];
    // Text/logo pixels on the bottom Nerve sheet are neutral light-grey/white (high B channel relative to R)
    return b > 85 && gr > 85 && (r - b) < 45;
  };
  const copy = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (!isTextPx(idx)) continue;
      // Search outward in a small ring for the nearest clean carbon-black or red-vein pixel
      let found = false;
      for (let rad = 1; rad <= 14 && !found; rad++) {
        for (let dy = -rad; dy <= rad && !found; dy++) {
          for (let dx = -rad; dx <= rad && !found; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
            const nIdx = (ny * w + nx) * 4;
            if (!isTextPx(nIdx)) {
              d[idx] = copy[nIdx];
              d[idx + 1] = copy[nIdx + 1];
              d[idx + 2] = copy[nIdx + 2];
              found = true;
            }
          }
        }
      }
    }
  }
  g.putImageData(img, x0, y0);
}

export function createFuryBottomTexture() {
  return loadCleanSheetTexture('./assets/dlg/fury_nerve_bot.png?v=4', (g) => {
    // Only erase white/grey logo pixels on the right wing while preserving the asymmetrical black & red Nerve veins
    cleanWhiteTextInBox(g, 520, 8, 240, 210);
  });
}

export function createRoseMandalaTopTexture() {
  return loadCleanSheetTexture('./assets/dlg/fury_rose_top.png?v=4', (g) => {
    // Mirror the clean left-wing MRI slices (x=15..498) onto the right wing (x=526..1009)
    // to remove both the inner logo patch and the outboard text strip with full crispness
    const off = document.createElement("canvas");
    off.width = 512;
    off.height = 256;
    const og = off.getContext("2d");
    og.translate(512, 0);
    og.scale(-1, 1);
    og.drawImage(g.canvas, 0, 0, 512, 256, 0, 0, 512, 256);

    // Restore crisp inner slice (eliminating the vertical blur & logo cutout)
    g.drawImage(off, 18, 25, 165, 210, 530, 25, 165, 210);
    // Restore crisp middle & outer right-wing slices (eliminating the faint text across the slices)
    g.drawImage(off, 195, 30, 295, 200, 707, 30, 295, 200);
  });
}

export function createRoseMandalaBottomTexture() {
  return loadCleanSheetTexture('./assets/dlg/fury_rose_bot.png?v=4', (g) => {
    const off = document.createElement("canvas");
    off.width = 512;
    off.height = 256;
    const og = off.getContext("2d");
    og.translate(512, 0);
    og.scale(-1, 1);
    og.drawImage(g.canvas, 0, 0, 512, 256, 0, 0, 512, 256);

    g.drawImage(off, 10, 8, 250, 240, 522, 8, 250, 240);
  });
}


export function createBgreenTopTexture() {
  return loadCleanSheetTexture('./assets/dlg/fury_bgreen_top.png?v=2', (g) => {
    // Erase both FURY (above hinge) and armsoar composite gliders (below hinge on inner right flaperon)
    eraseWithLocalBg(g, 505, 80, 505, 65, 205, 180);
    // Restore crisp thin white flaperon hinge line across the cleaned center section
    g.fillStyle = 'rgba(241, 245, 249, 0.72)';
    g.fillRect(495, 181, 220, 2);
  });
}

export function createBgreenBottomTexture() {
  return loadCleanSheetTexture('./assets/dlg/fury_bgreen_bot.png?v=1', (g) => {
    eraseWithLocalBg(g, 515, 128, 520, 48, 82, 165);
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
