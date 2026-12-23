import * as THREE from 'three';

export class VrHudOverlay {
  constructor(camera) {
    if (typeof document === "undefined") {
      this.mesh = null;
      return;
    }
    this.canvas = document.createElement("canvas");
    this.canvas.width = 512;
    this.canvas.height = 96;
    this.ctx = this.canvas.getContext('2d');

    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.minFilter = THREE.LinearFilter;

    const mat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      opacity: 0.90,
      depthTest: false,
      depthWrite: false,
      fog: false
    });

    // Positioned cleanly in lower peripheral VR view (1.25m out, 0.34m below eye center)
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.105), mat);
    this.mesh.position.set(0, -0.34, -1.25);
    this.mesh.rotation.x = -0.22;
    this.mesh.renderOrder = 999;
    this.mesh.visible = false;
    camera.add(this.mesh);

    this.lastDrawMs = 0;
  }

  update(isPresenting, heli) {
    if (!this.mesh) return;
    this.mesh.visible = Boolean(isPresenting && heli);
    if (!this.mesh.visible) return;

    const now = performance.now();
    if (now - this.lastDrawMs < 80) return;
    this.lastDrawMs = now;

    const g = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    g.clearRect(0, 0, w, h);

    // Translucent dark pill background
    g.fillStyle = 'rgba(12, 16, 24, 0.78)';
    g.strokeStyle = heli.crashed
      ? 'rgba(201, 106, 106, 0.9)'
      : heli.hold
        ? 'rgba(217, 155, 82, 0.85)'
        : 'rgba(107, 154, 196, 0.65)';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(4, 4, w - 8, h - 8, 16);
    g.fill();
    g.stroke();

    const rpm = `${Math.round(heli.rpm || 0)}`;
    const colSign = (heli.collectiveDeg || 0) >= 0 ? '+' : '';
    const col = `${colSign}${(heli.collectiveDeg || 0).toFixed(1)}°`;
    const alt = `${Math.max(0, Math.round((heli.agl || 0) * 3.28084))}ft`;
    const spd = `${Math.round((heli.airspeed || 0) * 2.23694)}mph`;

    const cols = [
      { lbl: 'RPM', val: rpm, x: 74 },
      { lbl: 'PITCH', val: col, x: 196 },
      { lbl: 'AGL', val: alt, x: 314 },
      { lbl: 'SPD', val: spd, x: 432 }
    ];

    g.textAlign = 'center';
    for (const c of cols) {
      g.fillStyle = '#8b919e';
      g.font = 'bold 14px sans-serif';
      g.fillText(c.lbl, c.x, 32);

      g.fillStyle = '#f1f5f9';
      g.font = 'bold 26px monospace';
      g.fillText(c.val, c.x, 66);
    }

    if (heli.crashed || heli.hold || heli.statusMsg) {
      const badgeText = heli.crashed
        ? 'CRASHED'
        : heli.hold
          ? (heli.bailout ? 'HOLD: AUTO' : 'HOLD: OFF')
          : String(heli.statusMsg).slice(0, 32);
      g.fillStyle = heli.crashed ? '#f87171' : '#fbbf24';
      g.font = 'bold 13px sans-serif';
      g.fillText(badgeText, w * 0.5, 86);
    }

    this.tex.needsUpdate = true;
  }
}
