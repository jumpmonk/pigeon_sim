import * as THREE from 'three';

function createCloudTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.min(1, Math.hypot(x - half, y - half) / half);
      const falloff = Math.pow(1 - r, 2.2);
      const idx = (y * size + x) * 4;
      data[idx] = 248;
      data[idx + 1] = 251;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(falloff * 235);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export class CloudLayer {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.clouds = [];
    this.puffs = [];
    const puffTex = createCloudTexture();

    for (let i = 0; i < 32; i++) {
      const cluster = new THREE.Group();
      const baseX = (Math.random() - 0.5) * 760;
      const baseZ = (Math.random() - 0.5) * 760;
      cluster.position.set(baseX, 55 + Math.random() * 60, baseZ);
      const count = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p < count; p++) {
        const mat = new THREE.SpriteMaterial({
          map: puffTex, transparent: true, opacity: 0.85, depthWrite: false, fog: false
        });
        const sp = new THREE.Sprite(mat);
        const w = 36 + Math.random() * 44;
        sp.scale.set(w, w * (0.45 + Math.random() * 0.18), 1);
        sp.position.set((p - count * 0.5) * 18 + (Math.random() - 0.5) * 10, (Math.random() - 0.3) * 6, (Math.random() - 0.5) * 12);
        cluster.add(sp);
        this.puffs.push({ sprite: sp, mat, radius: w * 0.5 });
      }
      this.group.add(cluster);
      this.clouds.push({ group: cluster, offsetX: baseX, offsetZ: baseZ, speedFactor: 0.7 + Math.random() * 0.6 });
    }
  }

  setVisible(v) { this.group.visible = Boolean(v); }

  update(pilotX, pilotZ, windMph, dt) {
    if (!this.group.visible) return;
    const windDrift = Math.max(2.5, windMph * 0.45);
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.offsetX -= windDrift * c.speedFactor * dt;
      if (c.offsetX < -380) c.offsetX += 760;
      if (c.offsetX > 380) c.offsetX -= 760;
      c.group.position.x = pilotX + c.offsetX;
      c.group.position.z = pilotZ + c.offsetZ;
    }
  }

  updateCameraFade(camPos) {
    if (!this.group.visible || !camPos) return;
    for (let i = 0; i < this.puffs.length; i++) {
      const { sprite, mat, radius } = this.puffs[i];
      const cx = sprite.parent.position.x + sprite.position.x;
      const cy = sprite.parent.position.y + sprite.position.y;
      const cz = sprite.parent.position.z + sprite.position.z;
      const dist = Math.hypot(cx - camPos.x, cy - camPos.y, cz - camPos.z);
      const near = Math.max(16, radius * 0.65);
      const far = near + 35;
      const t = Math.max(0, Math.min(1, (dist - near) / (far - near)));
      mat.opacity = 0.85 * t * t * (3 - 2 * t);
      sprite.visible = mat.opacity > 0.01;
    }
  }
}
