import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { getActiveThermals } from '../physics/thermals.js';

const MOTES_PER_THERMAL = 22;

function createThermalWispTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 232, 198, 0.55)');
  grad.addColorStop(0.5, 'rgba(242, 200, 155, 0.20)');
  grad.addColorStop(1.0, 'rgba(242, 200, 155, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class DesertThermals {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.elapsed = 0;
    this.regionEnabled = false;
    this.visibilityScale = 1.0;
    this.mat = new THREE.SpriteMaterial({
      map: createThermalWispTexture(),
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      fog: true
    });

    this.columns = Array.from({ length: 8 }, (_, cIdx) => {
      const motes = Array.from({ length: MOTES_PER_THERMAL }, (__, mIdx) => {
        const sp = new THREE.Sprite(this.mat);
        this.group.add(sp);
        return {
          sp,
          frac: mIdx / MOTES_PER_THERMAL,
          radFrac: 0.25 + ((mIdx * 37 + cIdx * 13) % 100) * 0.0068,
          angle0: (mIdx * 2.39996) + cIdx,
          size: 7.5 + (mIdx % 5) * 2.4
        };
      });
      return { motes };
    });
  }

  setVisibilityScale(pct) {
    this.visibilityScale = Math.max(0, Math.min(1, (Number(pct) ?? 100) / 100));
    this.group.visible = this.regionEnabled && this.visibilityScale > 0.005;
  }

  setVisible(v) {
    this.regionEnabled = Boolean(v);
    this.group.visible = this.regionEnabled && this.visibilityScale > 0.005;
  }

  update(pilotX, pilotZ, dt) {
    if (!this.group.visible) return;
    this.elapsed += Math.min(0.05, Math.max(0, dt));

    const active = getActiveThermals(pilotX, pilotZ);
    const avgStrength = active.reduce((s, t) => s + t.strength, 0) / Math.max(1, active.length);
    this.mat.opacity = Math.min(0.28, Math.max(0.03, avgStrength * 0.042)) * this.visibilityScale;
    const heightSpan = 165;

    for (let c = 0; c < this.columns.length; c++) {
      const th = active[c];
      const col = this.columns[c];
      if (!th) continue;

      const groundY = terrainHeight(th.x, th.z);
      for (let m = 0; m < col.motes.length; m++) {
        const mote = col.motes[m];
        const rise = (mote.frac + this.elapsed * 0.055) % 1.0;
        const spin = mote.angle0 + this.elapsed * 0.55 + rise * 4.2;
        const r = th.radius * mote.radFrac * (0.75 + rise * 0.45);
        mote.sp.position.set(
          th.x + Math.cos(spin) * r,
          groundY + 3.0 + rise * heightSpan,
          th.z + Math.sin(spin) * r
        );
        // Feather size at bottom and top of column so wisps fade gently in and out
        const env = Math.sin(rise * Math.PI);
        const sz = mote.size * (0.4 + env * 0.85);
        mote.sp.scale.set(sz, sz * 1.35, 1);
      }
    }
  }
}
