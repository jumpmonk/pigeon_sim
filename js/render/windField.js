import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';

export class WindField {
  constructor(scene) {
    this.count = 140;
    this.particles = Array.from({ length: this.count }, () => ({
      x: (Math.random() - 0.5) * 140,
      agl: 1.5 + Math.random() * 55,
      z: -20 + Math.random() * 90,
      len: 2.5 + Math.random() * 4.5
    }));

    const positions = new Float32Array(this.count * 2 * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.mat = new THREE.LineBasicMaterial({ color: '#6b9ac4', transparent: true, opacity: 0.24 });
    this.lines = new THREE.LineSegments(geo, this.mat);
    scene.add(this.lines);
  }

  update(heliX, windMph, dt) {
    this.lines.visible = windMph > 0.5;
    if (!this.lines.visible) return;

    this.mat.color.set(windMph > 20 ? '#d99b52' : windMph > 13 ? '#6b9ac4' : '#5ea88a');
    const pos = this.lines.geometry.attributes.position.array;
    const speed = windMph * 0.44704;

    for (let i = 0; i < this.count; i++) {
      const p = this.particles[i];
      p.x -= speed * dt;
      if (p.x < -70) p.x += 140;

      const wx = heliX + p.x;
      const wy = terrainHeight(wx) + p.agl;
      const idx = i * 6;
      pos[idx] = wx;
      pos[idx + 1] = wy;
      pos[idx + 2] = p.z;
      pos[idx + 3] = wx + p.len;
      pos[idx + 4] = wy;
      pos[idx + 5] = p.z;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
