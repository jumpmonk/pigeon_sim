import * as THREE from 'three';
import { terrainHeight, getTerrainRegion } from '../core/math.js';
import { getLaunchPadState } from '../core/launchPad.js';

export class TerrainMesh {
  constructor(scene) {
    this.geo = new THREE.PlaneGeometry(420, 420, 128, 128);
    this.geo.rotateX(-Math.PI / 2);

    const count = this.geo.attributes.position.count;
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04
    });

    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.position.set(0, 0, 12.0);
    scene.add(this.mesh);

    const initPad = getLaunchPadState();
    this.pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.85, 0.05, 32),
      new THREE.MeshStandardMaterial({ color: '#39424e', roughness: 0.85 })
    );
    this.pad.position.set(initPad.x, terrainHeight(initPad.x, initPad.z) + 0.02, initPad.z);
    scene.add(this.pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.25, 1.42, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#d4943a', side: THREE.DoubleSide })
    );
    ring.position.y = 0.03;
    this.pad.add(ring);

    this.lastSnapX = NaN;
    this.lastSnapZ = NaN;
    this.lastRegion = '';
    this.lastPadX = NaN;
    this.lastPadZ = NaN;
    this.update(initPad.x, initPad.z);
  }

  update(centerX, centerZ = 12.0) {
    const snapX = Math.round(centerX / 10) * 10;
    const snapZ = Math.round(centerZ / 10) * 10;
    const region = getTerrainRegion();
    const pad = getLaunchPadState();
    if (
      snapX === this.lastSnapX &&
      snapZ === this.lastSnapZ &&
      region === this.lastRegion &&
      pad.x === this.lastPadX &&
      pad.z === this.lastPadZ
    ) {
      return;
    }
    this.lastSnapX = snapX;
    this.lastSnapZ = snapZ;
    this.lastRegion = region;
    this.lastPadX = pad.x;
    this.lastPadZ = pad.z;

    this.mesh.position.set(snapX, 0, snapZ);
    this.pad.position.set(pad.x, terrainHeight(pad.x, pad.z) + 0.02, pad.z);
    const pos = this.geo.attributes.position;
    const col = this.geo.attributes.color;
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + snapX;
      const wz = pos.getZ(i) + snapZ;
      const h = terrainHeight(wx, wz);
      pos.setY(i, h);

      const grid = (Math.abs(wx % 12) < 0.35 || Math.abs(wz % 12) < 0.35) ? 0.035 : 0;
      if (region === 'sahel') {
        const tone = Math.min(1, Math.max(0, (h + 1) / 14));
        c.setRGB(0.42 + tone * 0.28 + grid, 0.29 + tone * 0.20 + grid, 0.17 + tone * 0.12 + grid);
      } else {
        const tone = Math.min(1, Math.max(0, (h + 2) / 18));
        c.setRGB(0.18 + tone * 0.22 + grid, 0.26 + tone * 0.24 + grid, 0.16 + tone * 0.15 + grid);
      }
      col.setXYZ(i, c.r, c.g, c.b);
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}
