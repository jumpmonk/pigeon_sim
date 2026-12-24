import * as THREE from 'three';

function makeTex(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createOwlTextures() {
  // Unified body + head texture:
  // u = 0.5 is ventral/anterior midline (chest & front face); u = 0.0 / 1.0 is dorsal midline (back & crown)
  const body = makeTex(512, 512, (g) => {
    // 1. Base golden-buff dorsal mantle (kept high on crown, nape & upper back)
    const backGrad = g.createLinearGradient(0, 0, 0, 512);
    backGrad.addColorStop(0.0, '#cfa672');
    backGrad.addColorStop(0.7, '#dbb787');
    backGrad.addColorStop(1.0, '#cfa36c');
    g.fillStyle = backGrad;
    g.fillRect(0, 0, 512, 512);

    // Dorsal ash-gray & pearl teardrop speckles strictly on upper back & crown (u < 0.21 or u > 0.79)
    for (let y = 24; y < 490; y += 24) {
      for (let x = 8; x < 504; x += 26) {
        const u = x / 512;
        if (u > 0.21 && u < 0.79) continue;
        const ox = x + ((y / 24) % 2) * 13;
        g.fillStyle = 'rgba(105, 110, 118, 0.24)';
        g.beginPath();
        g.arc(ox, y, 9.5, 0, Math.PI);
        g.fill();
        g.fillStyle = '#fcfaf6';
        g.beginPath();
        g.arc(ox, y + 5.5, 1.3, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 2. Broad snowy-white breast, belly, flanks & side of neck (u = 0.16..0.84)
    const chestGrad = g.createLinearGradient(74, 0, 438, 0);
    chestGrad.addColorStop(0.00, 'rgba(251, 249, 245, 0.0)');
    chestGrad.addColorStop(0.14, 'rgba(251, 249, 245, 0.97)');
    chestGrad.addColorStop(0.50, 'rgba(253, 251, 248, 1.0)');
    chestGrad.addColorStop(0.86, 'rgba(251, 249, 245, 0.97)');
    chestGrad.addColorStop(1.00, 'rgba(251, 249, 245, 0.0)');
    g.fillStyle = chestGrad;
    g.fillRect(74, 0, 364, 512);

    // Sparse delicate dark-brown flecks on lower chest/flanks
    for (let i = 0; i < 54; i++) {
      const x = 156 + ((i * 71) % 200);
      const y = 186 + ((i * 117) % 295);
      g.fillStyle = 'rgba(98, 70, 48, 0.26)';
      g.beginPath();
      g.ellipse(x, y, 1.4, 2.5, 0, 0, Math.PI * 2);
      g.fill();
    }

    // 3. Plump, softly feathered snowy-white heart-shaped facial disc on anterior head (centered at x=256, y=82)
    g.save();
    g.beginPath();
    g.moveTo(256, 162);
    g.bezierCurveTo(176, 134, 158, 76, 174, 42);
    g.arc(214, 46, 40, Math.PI * 1.04, -Math.PI * 0.04, false);
    g.lineTo(256, 56);
    g.arc(298, 46, 40, Math.PI * 1.04, -Math.PI * 0.04, false);
    g.bezierCurveTo(354, 76, 336, 134, 256, 162);
    g.closePath();

    g.fillStyle = '#fdfbf7';
    g.fill();

    // Soft feathered warm-buff rim
    g.shadowColor = 'rgba(182, 138, 96, 0.48)';
    g.shadowBlur = 11;
    g.lineWidth = 7;
    g.strokeStyle = 'rgba(188, 148, 108, 0.34)';
    g.stroke();
    g.restore();

    // Subtle Y-shaped nasal-ridge shadow & deep-set eye socket shading
    const ridgeGrad = g.createLinearGradient(244, 0, 268, 0);
    ridgeGrad.addColorStop(0.0, 'rgba(182, 148, 112, 0.0)');
    ridgeGrad.addColorStop(0.5, 'rgba(174, 138, 102, 0.34)');
    ridgeGrad.addColorStop(1.0, 'rgba(182, 148, 112, 0.0)');
    g.fillStyle = ridgeGrad;
    g.fillRect(244, 54, 24, 92);

    for (const ex of Array.of(220, 292)) {
      const eg = g.createRadialGradient(ex, 84, 3, ex, 84, 20);
      eg.addColorStop(0.0, 'rgba(66, 36, 20, 0.68)');
      eg.addColorStop(0.6, 'rgba(108, 66, 40, 0.24)');
      eg.addColorStop(1.0, 'rgba(108, 66, 40, 0.0)');
      g.fillStyle = eg;
      g.fillRect(ex - 22, 62, 44, 44);
    }
  });

  // Short, broad snowy-white / pale-cream tail feathers with faint buff bars
  const tail = makeTex(64, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#fbf9f4');
    grad.addColorStop(0.65, '#f5efe4');
    grad.addColorStop(1.0, '#ebe2d3');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);

    g.fillStyle = 'rgba(184, 158, 126, 0.22)';
    for (let y = 52; y < 220; y += 54) g.fillRect(0, y, 64, 12);
  });

  const upperWing = makeTex(512, 512, (g) => {
    const base = g.createLinearGradient(0, 0, 0, 512);
    base.addColorStop(0.00, '#f7f2e8');
    base.addColorStop(0.14, '#e3c79e');
    base.addColorStop(0.48, '#d4af7e');
    base.addColorStop(0.76, '#e5dccb');
    base.addColorStop(1.00, '#f3efe6');
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    // Highlight & crease along the leading-edge humerus/forearm muscle ridge
    const sparShade = g.createLinearGradient(0, 0, 0, 115);
    sparShade.addColorStop(0.00, "rgba(255, 250, 240, 0.32)");
    sparShade.addColorStop(0.38, "rgba(255, 248, 232, 0.16)");
    sparShade.addColorStop(0.72, "rgba(110, 78, 48, 0.28)");
    sparShade.addColorStop(1.00, "rgba(110, 78, 48, 0.0)");
    g.fillStyle = sparShade;
    g.fillRect(0, 0, 512, 115);

    for (let y = 55; y < 330; y += 28) {
      for (let x = 12; x < 500; x += 34) {
        const ox = x + ((y / 28) % 2) * 17;
        g.fillStyle = 'rgba(115, 118, 124, 0.24)';
        g.beginPath();
        g.arc(ox, y, 13, 0, Math.PI);
        g.fill();

        g.fillStyle = 'rgba(42, 44, 50, 0.55)';
        g.beginPath();
        g.ellipse(ox, y + 9, 1.8, 3.2, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#fcfaf6';
        g.beginPath();
        g.arc(ox, y + 8, 1.3, 0, Math.PI * 2);
        g.fill();
      }
    }

    for (let y = 330; y < 512; y += 36) {
      g.fillStyle = 'rgba(156, 134, 108, 0.20)';
      g.fillRect(0, y, 512, 13);
    }
  });

  const underWing = makeTex(512, 512, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.00, '#edd9bc');
    grad.addColorStop(0.22, '#fcfaf6');
    grad.addColorStop(1.00, '#f6f3ec');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);
    // Warm-buff underwing forearm muscle shadow crease
    const underSpar = g.createLinearGradient(0, 0, 0, 125);
    underSpar.addColorStop(0.00, "rgba(176, 138, 96, 0.42)");
    underSpar.addColorStop(0.45, "rgba(222, 194, 158, 0.22)");
    underSpar.addColorStop(0.80, "rgba(142, 110, 78, 0.24)");
    underSpar.addColorStop(1.00, "rgba(142, 110, 78, 0.0)");
    g.fillStyle = underSpar;
    g.fillRect(0, 0, 512, 125);

    g.strokeStyle = 'rgba(168, 152, 132, 0.24)';
    g.lineWidth = 1.6;
    for (let x = 18; x < 500; x += 24) {
      g.beginPath();
      g.moveTo(x, 120);
      g.lineTo(x + 8, 512);
      g.stroke();
    }
    g.fillStyle = 'rgba(148, 132, 114, 0.16)';
    for (let y = 260; y < 500; y += 34) g.fillRect(0, y, 512, 11);
  });

  const primary = makeTex(64, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#f5efe4');
    grad.addColorStop(0.55, '#e2cca8');
    grad.addColorStop(1.0, '#bfa37e');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);

    g.fillStyle = 'rgba(128, 108, 86, 0.24)';
    for (let y = 38; y < 230; y += 46) g.fillRect(0, y, 64, 12);
  });

  return { body, tail, upperWing, underWing, primary };
}
