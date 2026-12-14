import * as THREE from 'three';

function makeTex(w, h, fn, isData = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  if (!isData) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createHarpyTextures() {
  const upperWing = makeTex(512, 512, (g) => {
    g.fillStyle = '#23272f';
    g.fillRect(0, 0, 512, 512);
    for (let y = 18; y < 340; y += 28) {
      for (let x = 0; x < 512; x += 36) {
        const ox = x + ((y / 28) % 2) * 18;
        g.fillStyle = '#181b21';
        g.beginPath();
        g.arc(ox, y, 17, 0, Math.PI);
        g.fill();
        g.strokeStyle = 'rgba(180, 192, 208, 0.28)';
        g.lineWidth = 2.0;
        g.beginPath();
        g.arc(ox, y, 18, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();
      }
    }
    const flightGrad = g.createLinearGradient(0, 310, 0, 512);
    flightGrad.addColorStop(0, '#20242c');
    flightGrad.addColorStop(1, '#101216');
    g.fillStyle = flightGrad;
    g.fillRect(0, 310, 512, 202);
  });

  // Matches photo: clean snowy-white underwing coverts, bold black axillary/wrist patches, single spot row, and evenly barred pale-gray remiges
  const underWing = makeTex(512, 512, (g) => {
    g.fillStyle = '#f8fafc';
    g.fillRect(0, 0, 512, 240);

    // Bold black axillary (inner shoulder) & carpal wrist blotches along leading coverts
    g.fillStyle = '#12141a';
    for (let x = 8; x < 245; x += 26) {
      const h = 38 + Math.sin(x * 0.08) * 18;
      g.beginPath();
      g.ellipse(x, 42 + (x % 3) * 10, 16, h, 0.25, 0, Math.PI * 2);
      g.fill();
    }
    // Carpal wrist dark comma blotches around mid-span (x = 220..310)
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.ellipse(225 + i * 16, 75 + (i % 2) * 22, 13, 24, -0.35, 0, Math.PI * 2);
      g.fill();
    }

    // Neat row of small black greater-covert spots above flight feathers
    for (let x = 18; x < 495; x += 24) {
      g.beginPath();
      g.ellipse(x, 195 + ((x / 24) % 2) * 10, 5.5, 8.5, -0.2, 0, Math.PI * 2);
      g.fill();
    }

    // Pale silver-gray secondaries & primaries with 5 crisp dark charcoal bars
    const remexGrad = g.createLinearGradient(0, 235, 0, 512);
    remexGrad.addColorStop(0.0, '#e2e8f0');
    remexGrad.addColorStop(0.6, '#cbd5e1');
    remexGrad.addColorStop(1.0, '#94a3b8');
    g.fillStyle = remexGrad;
    g.fillRect(0, 235, 512, 277);

    // Subtle feather shaft lines
    g.strokeStyle = 'rgba(71, 85, 105, 0.28)';
    g.lineWidth = 1.5;
    for (let x = 16; x < 512; x += 24) {
      g.beginPath();
      g.moveTo(x, 235);
      g.lineTo(x + 10, 512);
      g.stroke();
    }

    // Evenly spaced dark bands across the flight feathers
    g.fillStyle = 'rgba(20, 24, 32, 0.84)';
    [262, 314, 366, 418, 468].forEach((y, idx) => {
      g.fillRect(0, y, 512, idx === 4 ? 22 : 13);
    });
    g.fillStyle = '#e2e8f0';
    g.fillRect(0, 498, 512, 14);
  });

  // Barred pale-gray & charcoal primary finger texture (matches spread wingtip fingers in photo)
  const primary = makeTex(64, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#e2e8f0');
    grad.addColorStop(0.65, '#cbd5e1');
    grad.addColorStop(1.0, '#94a3b8');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);

    // Central dark feather rachis (shaft)
    g.fillStyle = 'rgba(30, 36, 46, 0.55)';
    g.fillRect(30, 0, 4, 245);

    // 5 bold charcoal-black bars + dark tip with narrow pale edge
    g.fillStyle = '#14171f';
    [28, 72, 116, 160, 206].forEach((y, idx) => {
      g.fillRect(0, y, 64, idx === 4 ? 32 : 16);
    });
    g.fillStyle = '#cbd5e1';
    g.fillRect(0, 246, 64, 10);
  });

  const body = makeTex(256, 256, (g) => {
    // Pure snowy-white breast & belly
    g.fillStyle = '#f8fafc';
    g.fillRect(0, 0, 256, 256);
    // Bold jet-black upper breast bib
    g.fillStyle = '#14171e';
    g.fillRect(0, 168, 256, 88);
    for (let x = 0; x < 256; x += 16) {
      g.beginPath();
      g.arc(x + 8, 168, 9, 0, Math.PI);
      g.fill();
    }
    // Dark charcoal-slate dorsal mantle
    g.fillStyle = '#22262e';
    g.fillRect(138, 0, 118, 256);
  });

  // Fine pale-gray horizontal barring on white feathered legs (matches photo)
  const leg = makeTex(128, 128, (g) => {
    g.fillStyle = '#f1f5f9';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#64748b';
    for (let y = 6; y < 128; y += 11) {
      g.fillRect(0, y, 128, 3.5);
    }
  });

  // Bold alternating black & pale-gray tail bands with crisp white terminal fringe
  const tail = makeTex(64, 256, (g) => {
    g.fillStyle = '#cbd5e1';
    g.fillRect(0, 0, 64, 256);
    g.fillStyle = '#12141a';
    [24, 82, 140, 198].forEach((y, idx) => {
      g.fillRect(0, y, 64, idx === 3 ? 38 : 24);
    });
    g.fillStyle = '#f8fafc';
    g.fillRect(0, 240, 64, 16);
  });

  const crest = makeTex(64, 128, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, '#cbd5e1');
    grad.addColorStop(0.55, '#475569');
    grad.addColorStop(1.0, '#12141a');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 128);
  });

  return { upperWing, underWing, primary, body, leg, tail, crest };
}
