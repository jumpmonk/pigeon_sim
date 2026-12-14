import * as THREE from 'three';

function makeCanvasTex(w, h, drawFn, isData = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawFn(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  if (!isData) tex.colorSpace = THREE.SRGBColorSpace;
  const isMobile = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
  tex.anisotropy = isMobile ? 2 : 8;
  return tex;
}

export function createOspreyTextures() {
  const upperWing = makeCanvasTex(512, 512, (g) => {
    g.fillStyle = '#3b2b20';
    g.fillRect(0, 0, 512, 512);
    for (let y = 20; y < 350; y += 30) {
      for (let x = 0; x < 512; x += 38) {
        const ox = x + ((y / 30) % 2) * 19;
        g.fillStyle = '#2a1e16';
        g.beginPath();
        g.arc(ox, y, 18.5, 0, Math.PI);
        g.fill();
        g.strokeStyle = 'rgba(222, 206, 186, 0.28)';
        g.lineWidth = 2.4;
        g.beginPath();
        g.arc(ox, y, 19.5, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();
      }
    }
    const flightGrad = g.createLinearGradient(0, 310, 0, 512);
    flightGrad.addColorStop(0, '#36271d');
    flightGrad.addColorStop(0.65, '#241912');
    flightGrad.addColorStop(1, '#140e0a');
    g.fillStyle = flightGrad;
    g.fillRect(0, 310, 512, 202);
    for (let y = 326; y < 504; y += 28) {
      g.fillStyle = 'rgba(18, 12, 8, 0.42)';
      g.fillRect(0, y, 512, 8);
      g.fillStyle = 'rgba(195, 182, 166, 0.14)';
      g.fillRect(0, y + 12, 512, 3);
    }
  });

  const underWing = makeCanvasTex(512, 512, (g) => {
    // Rich shaded taupe/umber underwing coverts defining subtle forearm musculature
    const covertGrad = g.createLinearGradient(0, 0, 0, 310);
    covertGrad.addColorStop(0.0, "#463a31");
    covertGrad.addColorStop(0.35, "#685b50");
    covertGrad.addColorStop(0.75, "#8c7f73");
    covertGrad.addColorStop(1.0, "#a89c90");
    g.fillStyle = covertGrad;
    g.fillRect(0, 0, 512, 310);

    // Subtle muscle-ridge shading along the leading-edge patagium & forearm
    const ridgeGrad = g.createLinearGradient(0, 18, 0, 115);
    ridgeGrad.addColorStop(0.0, "rgba(28, 21, 16, 0.45)");
    ridgeGrad.addColorStop(0.5, "rgba(175, 162, 148, 0.22)");
    ridgeGrad.addColorStop(1.0, "rgba(38, 29, 23, 0.28)");
    g.fillStyle = ridgeGrad;
    g.fillRect(0, 18, 512, 97);

    // Soft scalloped covert feather rows
    g.strokeStyle = "rgba(42, 33, 26, 0.26)";
    g.lineWidth = 2.0;
    for (let y = 36; y < 292; y += 32) {
      for (let x = 0; x < 512; x += 40) {
        g.beginPath();
        g.arc(x + ((y / 32) % 2) * 20, y, 18, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();
      }
    }

    // Subtle, natural dark carpal wrist comma (not a giant oval)
    g.fillStyle = "rgba(28, 20, 15, 0.72)";
    g.beginPath();
    g.ellipse(248, 185, 42, 18, -0.18, 0, Math.PI * 2);
    g.fill();

    // Barred smoky-slate flight feathers
    for (let y = 296; y < 512; y += 26) {
      g.fillStyle = y % 52 === 0 ? "#473f39" : "#9c9288";
      g.fillRect(0, y, 512, 13);
    }
    const trailGrad = g.createLinearGradient(0, 410, 0, 512);
    trailGrad.addColorStop(0, "rgba(28, 21, 16, 0)");
    trailGrad.addColorStop(1, "rgba(20, 15, 11, 0.96)");
    g.fillStyle = trailGrad;
    g.fillRect(0, 410, 512, 102);
  });

  const featherBump = makeCanvasTex(256, 256, (g) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 256, 256);
    // Feather rachis (shaft) & diagonal barb ridges
    for (let y = 0; y < 256; y += 16) {
      g.fillStyle = '#b8b8b8';
      g.fillRect(0, y + 7, 256, 2);
      g.strokeStyle = 'rgba(220, 220, 220, 0.45)';
      g.lineWidth = 1.2;
      for (let x = 0; x < 256; x += 6) {
        g.beginPath();
        g.moveTo(x, y + 7);
        g.lineTo(x + 8, y + 1);
        g.moveTo(x, y + 9);
        g.lineTo(x + 8, y + 15);
        g.stroke();
      }
    }
  }, true);

  const primary = makeCanvasTex(128, 512, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#7d7269');
    grad.addColorStop(0.45, '#3b2d23');
    grad.addColorStop(1.0, '#140f0b');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 512);
    g.fillStyle = 'rgba(25, 18, 14, 0.34)';
    for (let y = 36; y < 390; y += 44) g.fillRect(0, y, 128, 15);
    g.fillStyle = 'rgba(224, 216, 206, 0.55)';
    g.fillRect(60, 0, 5, 490);
  });

  const body = makeCanvasTex(256, 256, (g) => {
    // Warm cream/buff underbody base instead of stark pure white
    const baseGrad = g.createLinearGradient(0, 0, 0, 256);
    baseGrad.addColorStop(0.0, "#dcd2c2");
    baseGrad.addColorStop(0.45, "#e6dfd2");
    baseGrad.addColorStop(1.0, "#d8cebe");
    g.fillStyle = baseGrad;
    g.fillRect(0, 0, 256, 256);

    // Brindled brown-umber feather mottling & breast necklace streaks across the chest and flanks
    for (let y = 24; y < 236; y += 11) {
      const chestBand = Math.exp(-Math.pow((y - 165) / 52, 2));
      for (let x = 0; x < 256; x += 13) {
        const ox = x + ((y / 11) % 2) * 6.5;
        const hash = Math.sin(ox * 12.9898 + y * 78.233) * 43758.5453;
        const rnd = hash - Math.floor(hash);
        if (rnd < 0.34 + chestBand * 0.42) {
          g.fillStyle = rnd < 0.22 ? "rgba(68, 51, 38, 0.38)" : "rgba(112, 92, 74, 0.28)";
          g.beginPath();
          g.ellipse(ox, y, 3.2, 6.2 + chestBand * 2.5, (rnd - 0.5) * 0.25, 0, Math.PI * 2);
          g.fill();
        }
      }
    }

    // Dark brown dorsal mantle (back)
    g.fillStyle = "#38291e";
    g.fillRect(140, 0, 104, 256);
    for (let y = 12; y < 245; y += 18) {
      for (let x = 144; x < 240; x += 20) {
        const ox = x + ((y / 18) % 2) * 10;
        g.strokeStyle = "rgba(214, 198, 178, 0.24)";
        g.lineWidth = 1.3;
        g.beginPath();
        g.arc(ox, y, 9, 0.18 * Math.PI, 0.82 * Math.PI);
        g.stroke();
      }
    }

    // Smooth feather blend into the nape
    const neckBlend = g.createLinearGradient(0, 185, 0, 256);
    neckBlend.addColorStop(0, "rgba(220, 210, 194, 0)");
    neckBlend.addColorStop(1, "rgba(220, 210, 194, 0.94)");
    g.fillStyle = neckBlend;
    g.fillRect(140, 185, 104, 71);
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

  return { upperWing, underWing, featherBump, primary, body, head, tail };
}
