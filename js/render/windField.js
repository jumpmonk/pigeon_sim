import * as THREE from 'three';
import { getWindVectorXZ } from '../core/math.js';

const COUNT = 110;

export class WindField {
  constructor(scene) {
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(COUNT * 6);
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    const mat = new THREE.LineBasicMaterial({
      color: '#a3c6e8',
      transparent: true,
      opacity: 0.22
    });
    this.lines = new THREE.LineSegments(geo, mat);
    this.lines.frustumCulled = false;
    scene.add(this.lines);

    this.seeds = Array.from({ length: COUNT }, () => ({
      x: (Math.random() - 0.5) * 90,
      y: 1.5 + Math.random() * 28,
      z: (Math.random() - 0.5) * 90,
      len: 1.4 + Math.random() * 2.4
    }));
  }

  update(heliX, heliZ, windMph, dt) {
    this.lines.visible = windMph > 0.5;
    if (!this.lines.visible) return;

    const speed = windMph * 0.44704 * 1.4;
    const dir = getWindVectorXZ(1.0);
    for (let i = 0; i < COUNT; i++) {
      const s = this.seeds[i];
      s.x += dir.vx * speed * dt;
      s.z += dir.vz * speed * dt;
      if (s.x < -45) s.x += 90;
      if (s.x > 45) s.x -= 90;
      if (s.z < -45) s.z += 90;
      if (s.z > 45) s.z -= 90;

      const wx = heliX + s.x;
      const wz = heliZ + s.z;
      const streak = Math.min(6.0, s.len + windMph * 0.08);
      const idx = i * 6;
      this.positions[idx] = wx;
      this.positions[idx + 1] = s.y;
      this.positions[idx + 2] = wz;
      this.positions[idx + 3] = wx - dir.vx * streak;
      this.positions[idx + 4] = s.y;
      this.positions[idx + 5] = wz - dir.vz * streak;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
