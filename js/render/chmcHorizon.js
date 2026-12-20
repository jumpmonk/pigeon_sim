import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';

export class ChmcHorizon {
  constructor(group) {
    this.container = new THREE.Group();
    group.add(this.container);

    // BPA / Snohomish Valley steel lattice transmission towers (~1.0–1.35 km NNW of CHMC flight line)
    const towerMat = new THREE.MeshBasicMaterial({
      color: '#6b757d',
      wireframe: true,
      transparent: true,
      opacity: 0.36
    });
    const towerGeo = new THREE.CylinderGeometry(1.4, 4.4, 44, 4, 5, true);
    towerGeo.translate(0, 22, 0);
    const armGeo = new THREE.BoxGeometry(14, 0.85, 0.85);

    this.towers = [
      { x: -880, z: -980 },
      { x: -660, z: -1060 },
      { x: -440, z: -1140 },
      { x: -220, z: -1220 }
    ].map((t) => {
      const holder = new THREE.Group();
      const body = new THREE.Mesh(towerGeo, towerMat);
      const arm1 = new THREE.Mesh(armGeo, towerMat);
      arm1.position.y = 33;
      const arm2 = new THREE.Mesh(armGeo, towerMat);
      arm2.position.y = 40;
      arm2.scale.x = 0.75;
      holder.add(body, arm1, arm2);
      holder.position.set(t.x, 12, t.z);
      this.container.add(holder);
      return { holder, cfg: t };
    });
  }

  seedHeights() {
    for (const tw of this.towers) {
      tw.holder.position.y = terrainHeight(tw.cfg.x, tw.cfg.z) - 1.5;
    }
  }
}
