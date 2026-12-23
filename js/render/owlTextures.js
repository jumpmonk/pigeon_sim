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
  const upperWing = makeTex(512, 512, (g) => {
    const base = g.createLinearGradient(0, 0, 0, 512);
    base.addColorStop(0.00, '#f5efe4');
    base.addColorStop(0.14, '#e3c79e');
    base.addColorStop(0.48, '#d4af7e');
    base.addColorStop(0.76, '#dfd3be');
    base.addColorStop(1.00, '#ede7da');
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);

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
      g.fillStyle = 'rgba(156, 134, 108, 0.22)';
      g.fillRect(0, y, 512, 13);
    }
  });

  const underWing = makeTex(512, 512, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.00, '#edd9bc');
    grad.addColorStop(0.22, '#fbf9f4');
    grad.addColorStop(1.00, '#f4f0e8');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);

    g.strokeStyle = 'rgba(168, 152, 132, 0.28)';
    g.lineWidth = 1.6;
    for (let x = 18; x < 500; x += 24) {
      g.beginPath();
      g.moveTo(x, 120);
      g.lineTo(x + 8, 512);
      g.stroke();
    }
    g.fillStyle = 'rgba(148, 132, 114, 0.18)';
    for (let y = 260; y < 500; y += 34) g.fillRect(0, y, 512, 11);
  });

  const faceDisc = makeTex(256, 256, (g) => {
    g.fillStyle = "#e2c6a0";
    g.fillRect(0, 0, 256, 256);

    g.save();
    g.beginPath();
    g.moveTo(128, 234);
    g.bezierCurveTo(38, 178, 18, 118, 36, 74);
    g.arc(82, 76, 46, Math.PI * 1.02, -Math.PI * 0.04, false);
    g.lineTo(128, 86);
    g.arc(174, 76, 46, Math.PI * 1.04, -Math.PI * 0.02, false);
    g.bezierCurveTo(238, 118, 218, 178, 128, 234);
    g.closePath();
    g.fillStyle = "#fbf9f5";
    g.fill();
    g.save();
    g.shadowColor = "rgba(186, 144, 102, 0.55)";
    g.shadowBlur = 14;
    g.lineWidth = 12;
    g.strokeStyle = "rgba(196, 158, 118, 0.34)";
    g.stroke();
    g.shadowBlur = 6;
    g.lineWidth = 5;
    g.strokeStyle = "rgba(176, 134, 92, 0.28)";
    g.stroke();
    g.restore();
    g.restore();

    // Soft central V-shaped feather ridge ("nose bridge")
    const ridge = g.createLinearGradient(112, 0, 144, 0);
    ridge.addColorStop(0.0, "rgba(186, 154, 120, 0.0)");
    ridge.addColorStop(0.5, "rgba(176, 142, 108, 0.42)");
    ridge.addColorStop(1.0, "rgba(186, 154, 120, 0.0)");
    g.fillStyle = ridge;
    g.fillRect(112, 54, 32, 150);

    // Deep-set smoky chestnut shading around the eye sockets
    for (const ex of Array.of(82, 174)) {
      const eg = g.createRadialGradient(ex, 114, 4, ex, 114, 26);
      eg.addColorStop(0.0, "rgba(68, 38, 22, 0.72)");
      eg.addColorStop(0.55, "rgba(110, 68, 42, 0.32)");
      eg.addColorStop(1.0, "rgba(110, 68, 42, 0.0)");
      g.fillStyle = eg;
      g.fillRect(ex - 28, 86, 56, 56);
    }
  });

  const body = makeTex(256, 256, (g) => {
    g.fillStyle = '#fbf9f4';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 70; i++) {
      const x = (i * 59) % 135;
      const y = 30 + ((i * 97) % 200);
      g.fillStyle = 'rgba(110, 82, 58, 0.28)';
      g.beginPath();
      g.ellipse(x, y, 1.4, 2.6, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#d4af7e';
    g.fillRect(142, 0, 114, 256);
    for (let y = 16; y < 245; y += 22) {
      for (let x = 148; x < 246; x += 24) {
        const ox = x + ((y / 22) % 2) * 12;
        g.fillStyle = 'rgba(115, 118, 124, 0.24)';
        g.beginPath();
        g.arc(ox, y, 9, 0, Math.PI);
        g.fill();
        g.fillStyle = '#fcfaf6';
        g.beginPath();
        g.arc(ox, y + 6, 1.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  });

  const primary = makeTex(64, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#efe7d8');
    grad.addColorStop(0.55, '#dcc39e');
    grad.addColorStop(1.0, '#b59872');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);
    g.fillStyle = 'rgba(128, 108, 86, 0.28)';
    for (let y = 38; y < 230; y += 46) g.fillRect(0, y, 64, 13);
  });

  // Cranial hood texture: golden-buff crown on top, fading smoothly to snowy-white throat below (no ball seam)
  const headHood = makeTex(256, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.00, "#cca06b");
    grad.addColorStop(0.46, "#dec096");
    grad.addColorStop(0.66, "#f4eee4");
    grad.addColorStop(1.00, "#fbf9f4");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);

    for (let y = 18; y < 120; y += 20) {
      for (let x = 14; x < 244; x += 24) {
        g.fillStyle = "rgba(110, 88, 66, 0.22)";
        g.beginPath();
        g.arc(x + ((y / 20) % 2) * 12, y, 4.5, 0, Math.PI);
        g.fill();
      }
    }
  });

  return { upperWing, underWing, faceDisc, headHood, body, primary };
}
