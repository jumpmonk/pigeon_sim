import * as THREE from 'three';
import { terrainHeight, getTerrainRegion } from '../core/math.js';

export class TerrainMesh {
  constructor(scene) {
    this.scene = scene;
    this.size = 360;
    this.segs = 110;
    this.lastRegion = null;
    this.lastCenterX = Infinity;

    this.geo = new THREE.PlaneGeometry(this.size, this.size, this.segs, this.segs);
    this.geo.rotateX(-Math.PI / 2);

    const count = this.geo.attributes.position.count;
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.08
    });

    this.mesh = new THREE.Mesh(this.geo, mat);
    this.scene.add(this.mesh);

    const wireMat = new THREE.MeshBasicMaterial({
      color: '#4e6a88',
      wireframe: true,
      transparent: true,
      opacity: 0.14
    });
    this.wireMesh = new THREE.Mesh(this.geo, wireMat);
    this.wireMesh.position.y = 0.03;
    this.scene.add(this.wireMesh);

    // Helipad ring at spawn (0, 12) for spatial Z-depth reference
    const padGeo = new THREE.RingGeometry(2.6, 2.85, 48).rotateX(-Math.PI / 2);
    const padMat = new THREE.MeshBasicMaterial({ color: '#d99b52', transparent: true, opacity: 0.55 });
    this.padRing = new THREE.Mesh(padGeo, padMat);
    this.scene.add(this.padRing);
  }

  update(centerX) {
    const region = getTerrainRegion();
    this.padRing.position.set(0, terrainHeight(0, 12) + 0.04, 12);

    const snapX = Math.round(centerX / 15) * 15;
    if (snapX === this.lastCenterX && region === this.lastRegion) return;

    this.lastCenterX = snapX;
    this.lastRegion = region;
    this.mesh.position.x = snapX;
    this.wireMesh.position.x = snapX;

    const isSahel = region === 'sahel';
    this.scene.background.set(isSahel ? '#16110d' : '#0d121a');
    this.scene.fog.color.set(isSahel ? '#16110d' : '#0d121a');
    this.wireMesh.material.color.set(isSahel ? '#9c6e46' : '#4e6a88');

    const pos = this.geo.attributes.position;
    const col = this.geo.attributes.color;
    const cLow = new THREE.Color(isSahel ? '#382619' : '#1b2633');
    const cMid = new THREE.Color(isSahel ? '#754b2d' : '#2f4254');
    const cHigh = new THREE.Color(isSahel ? '#cc8c54' : '#587894');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const localX = pos.getX(i);
      const localZ = pos.getZ(i);
      const wx = snapX + localX;
      const h = terrainHeight(wx, localZ);
      pos.setY(i, h);

      const t = Math.max(0, Math.min(1, (h - 4) / 22));
      if (t < 0.5) tmp.copy(cLow).lerp(cMid, t * 2);
      else tmp.copy(cMid).lerp(cHigh, (t - 0.5) * 2);
      col.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}
