import * as THREE from 'three';
import { createJellyfishTextures } from './jellyfishTextures.js';
import { createJellyfishMesh } from './jellyfishMesh.js';

const PALETTES = [
  { bell: 'rgba(34,211,238,0.44)', mid: 'rgba(14,116,144,0.22)', apex: 'rgba(56,189,248,0.34)', rim: 'rgba(165,243,252,0.72)', core: '#a5f3fc', tentacle: 'rgba(56,189,248,0.58)' },
  { bell: 'rgba(129,140,248,0.44)', mid: 'rgba(67,56,202,0.22)', apex: 'rgba(167,139,250,0.34)', rim: 'rgba(224,231,255,0.72)', core: '#e0e7ff', tentacle: 'rgba(167,139,250,0.58)' },
  { bell: 'rgba(45,212,191,0.44)', mid: 'rgba(15,118,110,0.22)', apex: 'rgba(94,234,212,0.34)', rim: 'rgba(204,251,241,0.72)', core: '#ccfbf1', tentacle: 'rgba(94,234,212,0.58)' },
  { bell: 'rgba(244,114,182,0.42)', mid: 'rgba(157,23,77,0.20)', apex: 'rgba(232,121,249,0.32)', rim: 'rgba(252,231,243,0.70)', core: '#fce7f3', tentacle: 'rgba(232,121,249,0.55)' }
];

export class JellyfishField {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    const texSets = PALETTES.map((p) => createJellyfishTextures(p));

    this.jellies = Array.from({ length: 28 }, (_, i) => {
      const pIdx = i % PALETTES.length;
      const jf = createJellyfishMesh(PALETTES[pIdx], texSets[pIdx]);
      const spread = i < 10 ? 95 : 320;
      const ox = (Math.random() - 0.5) * spread, oy = (i < 10 ? 12 : 14) + Math.random() * (i < 10 ? 28 : 65), oz = (Math.random() - 0.5) * spread;
      jf.root.scale.setScalar(1.5 + Math.random() * 2.2);
      jf.root.position.set(ox, oy, oz);
      this.group.add(jf.root);
      return {
        ...jf, offsetX: ox, baseY: oy, offsetZ: oz, washX: 0, washY: 0, washZ: 0, velX: 0, velY: 0, velZ: 0,
        agitation: 0, phase: Math.random() * Math.PI * 2, swimPhase: Math.random() * Math.PI * 2,
        pulseFreq: 1.35 + Math.random() * 0.85, driftFactor: 0.35 + Math.random() * 0.45
      };
    });
  }

  setVisible(v) { this.group.visible = Boolean(v); }

  update(pilotX, pilotZ, windMph, elapsed, dt, heli = null) {
    if (!this.group.visible) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const drift = Math.max(0.6, windMph * 0.14);
    const rpmNorm = heli ? Math.max(0, Math.min(1.25, (heli.rpm || 0) / 2150)) : 0;
    const colDeg = heli ? (heli.collectiveDeg || 0) : 0;
    const thrustSign = Math.abs(colDeg) < 0.4 ? 0 : Math.sign(colDeg);
    const washPower = heli && !heli.crashed ? (rpmNorm * rpmNorm) * (0.25 + Math.min(1.0, Math.abs(colDeg) / 12.0) * 1.15) : 0;

    const mast = heli?.mastWorld || Array.of(0, 1, 0);
    const dirSign = thrustSign === 0 ? 1 : thrustSign;
    const wx = -mast[0] * dirSign, wy = -mast[1] * dirSign, wz = -mast[2] * dirSign;
    const damp = Math.exp(-safeDt * 2.2), springReturn = 1 - Math.exp(-safeDt * 0.55);

    for (let i = 0; i < this.jellies.length; i++) {
      const j = this.jellies[i];
      j.offsetX -= drift * j.driftFactor * safeDt;
      if (j.offsetX < -160) j.offsetX += 320;
      if (j.offsetX > 160) j.offsetX -= 320;

      const curX = pilotX + j.offsetX + j.washX, curY = j.baseY + j.washY, curZ = pilotZ + j.offsetZ + j.washZ;
      let localWash = 0;
      if (heli && washPower > 0.02) {
        const dx = curX - heli.x, dy = curY - heli.y, dz = curZ - heli.z;
        const axial = dx * wx + dy * wy + dz * wz;
        const px = dx - wx * axial, py = dy - wy * axial, pz = dz - wz * axial;
        const radial = Math.hypot(px, py, pz), coneRadius = 4.2 + Math.max(0, axial) * 0.34;
        if (axial > -3.5 && axial < 24.0 && radial < coneRadius) {
          const aFall = axial < 0 ? Math.max(0, 1 + axial / 3.5) : Math.max(0, 1 - axial / 24.0);
          const rFall = 1 - (radial / coneRadius);
          localWash = washPower * aFall * (rFall * rFall);
          const invRad = radial > 0.05 ? 1 / radial : 0;
          j.velX += (wx * localWash * 11.5 + px * invRad * localWash * 4.5) * safeDt;
          j.velY += (wy * localWash * 11.5 + py * invRad * localWash * 4.5) * safeDt;
          j.velZ += (wz * localWash * 11.5 + pz * invRad * localWash * 4.5) * safeDt;
        }
      }

      j.velX *= damp; j.velY *= damp; j.velZ *= damp;
      j.washX = (j.washX + j.velX * safeDt) * (1 - springReturn);
      j.washY = (j.washY + j.velY * safeDt) * (1 - springReturn);
      j.washZ = (j.washZ + j.velZ * safeDt) * (1 - springReturn);
      j.agitation += (Math.min(1.0, localWash * 1.1) - j.agitation) * (1 - Math.exp(-safeDt * 2.2));

      j.swimPhase += safeDt * (j.pulseFreq + j.agitation * 1.15);
      const c = j.swimPhase, p = Math.sin(c), dp = Math.sin(c - 0.85), sway = Math.sin(c * 0.65 + j.phase) * j.agitation;
      j.bell.scale.set(1 + p * (0.14 + j.agitation * 0.07), 1 - p * (0.13 + j.agitation * 0.08), 1 + p * (0.14 + j.agitation * 0.07));
      j.gonads.scale.setScalar(1 + p * 0.08);
      j.tentacles.scale.set(1 + dp * 0.12 + sway * 0.14, 1 + Math.cos(c - 0.5) * 0.09 + j.agitation * 0.14, 1 + dp * 0.12 - sway * 0.14);
      j.tentacles.rotation.y = Math.sin(c * 0.35 + j.phase) * 0.22;
      j.root.rotation.set(Math.max(-0.55, Math.min(0.55, j.velZ * 0.14 + sway * 0.08)), 0, Math.max(-0.55, Math.min(0.55, -j.velX * 0.14 + sway * 0.08)));
      j.root.position.set(pilotX + j.offsetX + j.washX, Math.max(4.0, j.baseY + j.washY + Math.sin(c * 0.5) * 1.5), pilotZ + j.offsetZ + j.washZ);
    }
  }
}
