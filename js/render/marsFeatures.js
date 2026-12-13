import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';

const DEVIL_COUNT = 3;

function createDustTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(218, 148, 102, 0.55)');
  grad.addColorStop(0.5, 'rgba(194, 122, 78, 0.25)');
  grad.addColorStop(1.0, 'rgba(180, 105, 65, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class MarsFeatures {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.elapsed = 0;

    const dustTex = createDustTexture();
    const dustMat = new THREE.SpriteMaterial({
      map: dustTex, transparent: true, opacity: 0.42, depthWrite: false, fog: true
    });
    this.devils = Array.from({ length: DEVIL_COUNT }, (_, d) => {
      const tiers = Array.from({ length: 14 }, (__, t) => {
        const sp = new THREE.Sprite(dustMat);
        this.group.add(sp);
        return { sp, frac: t / 13 };
      });
      return {
        x: (d - 1) * 140 + 65,
        z: (d % 2 === 0 ? -95 : 130),
        vx: -2.4 - d * 0.4,
        vz: (d - 1) * 0.9,
        height: 48 + d * 14,
        tiers
      };
    });
  }

  repositionTerrain() {}

  setVisible(v) {
    this.group.visible = Boolean(v);
  }

  update(pilotX, pilotZ, windMph, dt, sampleGround = null) {
    if (!this.group.visible) return;
    this.elapsed += dt;
    const windScale = Math.max(0.4, windMph / 12.0);

    for (let d = 0; d < DEVIL_COUNT; d++) {
      const dv = this.devils[d];
      dv.x += dv.vx * windScale * dt;
      dv.z += (dv.vz + Math.sin(this.elapsed * 0.35 + d) * 1.4) * dt;
      if (dv.x < pilotX - 420) dv.x += 840;
      if (dv.x > pilotX + 420) dv.x -= 840;

      const baseY = sampleGround ? sampleGround(dv.x, dv.z).y : terrainHeight(dv.x, dv.z);
      for (let t = 0; t < dv.tiers.length; t++) {
        const tier = dv.tiers[t];
        const f = tier.frac;
        const wobbleR = 1.2 + f * 4.5;
        const spin = this.elapsed * (4.5 - f * 1.8) + f * 6.0 + d * 2.1;
        tier.sp.position.set(
          dv.x + Math.cos(spin) * wobbleR,
          baseY + 1.5 + f * dv.height,
          dv.z + Math.sin(spin) * wobbleR
        );
        const w = 6.5 + Math.pow(f, 0.85) * 24.0;
        tier.sp.scale.set(w, w * 0.65, 1);
      }
    }
  }
}
