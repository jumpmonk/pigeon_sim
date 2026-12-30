import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { CLIPPING_COUNT, CORNER_PILES } from './chmcGrassAssets.js';

const PILE_STOCK_COUNT = 2100;

function createGrassFragmentTexture() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 32, 128);

  const grad = g.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0.0, '#7d6a42');
  grad.addColorStop(0.5, '#a8925e');
  grad.addColorStop(1.0, '#c7b27a');
  g.fillStyle = grad;

  // Slender tapered grass/hay blade fragment
  g.beginPath();
  g.moveTo(6, 128);
  g.quadraticCurveTo(5, 64, 11, 4);
  g.lineTo(21, 6);
  g.quadraticCurveTo(27, 64, 26, 128);
  g.closePath();
  g.fill();

  g.strokeStyle = 'rgba(235, 224, 180, 0.35)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(16, 126);
  g.lineTo(16, 8);
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ChmcGrassClippings {
  constructor(group) {
    this.dummy = new THREE.Object3D();
    this.elapsed = 0;
    this.hasActiveAirborne = false;

    // Slender individual grass/hay blade fragments (no round discs)
    const clipGeo = new THREE.PlaneGeometry(0.026, 0.19);
    const clipMat = new THREE.MeshStandardMaterial({
      map: createGrassFragmentTexture(),
      alphaTest: 0.25,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    this.clipMesh = new THREE.InstancedMesh(clipGeo, clipMat, CLIPPING_COUNT);

    const colors = new Float32Array(CLIPPING_COUNT * 3);
    const col = new THREE.Color();
    this.clippings = Array.from({ length: CLIPPING_COUNT }, (_, i) => {
      const pileIdx = i % CORNER_PILES.length;
      const pile = CORNER_PILES[pileIdx];
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.pow(Math.random(), 0.62) * (pile.r * 1.15);
      const normR = rad / (pile.r * 1.15);
      const moundH = Math.max(0, 1 - normR * normR) * pile.h * (0.45 + Math.random() * 0.65);
      const isFreshPool = i >= PILE_STOCK_COUNT;

      if (isFreshPool) {
        col.setRGB(0.38 + Math.random() * 0.16, 0.64 + Math.random() * 0.18, 0.24 + Math.random() * 0.09);
      } else {
        const shade = 0.72 + (moundH / Math.max(0.2, pile.h)) * 0.24 + (Math.random() - 0.5) * 0.18;
        col.setRGB(0.92 * shade, 0.85 * shade, 0.68 * shade);
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      return {
        isFreshPool,
        active: !isFreshPool,
        x: pile.x + Math.cos(ang) * rad,
        y: 12 + moundH,
        groundY: 12,
        z: pile.z + Math.sin(ang) * rad,
        moundH,
        vx: 0, vy: 0, vz: 0,
        rx: (Math.random() - 0.5) * 2.2,
        ry: Math.random() * Math.PI * 2,
        rz: (Math.random() - 0.5) * 2.2,
        vrx: 0, vry: 0, vrz: 0,
        flutterPhase: Math.random() * Math.PI * 2,
        flutterFreq: 1.8 + Math.random() * 2.4,
        scale: 0.75 + Math.random() * 0.85,
        life: 0
      };
    });

    this.clipMesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    this.clipMesh.frustumCulled = false;
    group.add(this.clipMesh);
    this.freshCursor = PILE_STOCK_COUNT;
  }

  seedHeights() {
    for (let i = 0; i < CLIPPING_COUNT; i++) {
      const c = this.clippings[i];
      c.groundY = terrainHeight(c.x, c.z);
      if (!c.isFreshPool) c.y = c.groundY + c.moundH + 0.02;
      this.syncMatrix(i);
    }
    this.clipMesh.instanceMatrix.needsUpdate = true;
  }

  syncMatrix(i) {
    const c = this.clippings[i];
    if (!c.active) {
      this.dummy.position.set(0, -500, 0);
      this.dummy.scale.setScalar(0.001);
    } else {
      this.dummy.position.set(c.x, c.y, c.z);
      this.dummy.rotation.set(c.rx, c.ry, c.rz);
      this.dummy.scale.setScalar(c.scale);
    }
    this.dummy.updateMatrix();
    this.clipMesh.setMatrixAt(i, this.dummy.matrix);
  }

  spawnCuttings(x, y, z, vx, vz, count = 6) {
    for (let n = 0; n < count; n++) {
      const idx = this.freshCursor;
      this.freshCursor = PILE_STOCK_COUNT + ((this.freshCursor - PILE_STOCK_COUNT + 1) % (CLIPPING_COUNT - PILE_STOCK_COUNT));
      const c = this.clippings[idx];
      const a = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 3.4;
      c.active = true;
      this.hasActiveAirborne = true;
      c.life = 5.0 + Math.random() * 2.5;
      c.scale = 0.75 + Math.random() * 0.65;
      c.x = x + Math.cos(a) * (0.25 + Math.random() * 0.65);
      c.y = y + 0.08 + Math.random() * 0.30;
      c.z = z + Math.sin(a) * (0.25 + Math.random() * 0.65);
      c.vx = vx * 0.25 + Math.cos(a) * spd;
      c.vy = 1.7 + Math.random() * 2.5;
      c.vz = vz * 0.25 + Math.sin(a) * spd;
      c.vrx = (Math.random() - 0.5) * 14;
      c.vry = (Math.random() - 0.5) * 14;
      c.vrz = (Math.random() - 0.5) * 14;
    }
  }

  update(safeDt, heli, washPower) {
    let dirty = false;
    let anyAirborne = false;
    this.elapsed += safeDt;
    const drag = Math.exp(-safeDt * 2.6);
    const rpmNorm = heli ? Math.max(0, Math.min(1.25, (heli.rpm || 0) / 2150)) : 0;
    const absCol = heli ? Math.abs(heli.collectiveDeg || 0) : 0;
    const rotorSpinning = heli && !heli.crashed && rpmNorm > 0.22;
    const effectiveWash = rotorSpinning
      ? Math.max(washPower, (rpmNorm * rpmNorm) * (0.45 + (absCol / 8.0) * 1.15))
      : 0;

    for (let i = 0; i < CLIPPING_COUNT; i++) {
      const c = this.clippings[i];
      if (!c.active) continue;

      if (c.isFreshPool) {
        c.life -= safeDt;
        if (c.life <= 0) {
          c.active = false;
          this.syncMatrix(i);
          dirty = true;
          continue;
        }
      }

      if (effectiveWash > 0.05) {
        const dx = c.x - heli.x;
        const dz = c.z - heli.z;
        const horizDist = Math.hypot(dx, dz);
        const vertDist = Math.abs(heli.y - c.y);

        if (horizDist < 5.8 && vertDist < 6.5) {
          const rFall = 1 - horizDist / 5.8;
          const vFall = 1 - vertDist / 6.5;
          const popBoost = absCol > 4.5 ? 1.15 : 0.65;
          const blast = effectiveWash * popBoost * rFall * vFall;

          // 40% fewer hay fragments picked up per pass while preserving full pile size
          if (blast > 0.03 && Math.random() < 0.228) {
            const invR = horizDist > 0.05 ? 1 / horizDist : 0;
            const randAng = (i * 1.618 + c.x + this.elapsed) % (Math.PI * 2);
            const rx = horizDist > 0.05 ? dx * invR : Math.cos(randAng);
            const rz = horizDist > 0.05 ? dz * invR : Math.sin(randAng);

            c.moundH = 0;
            c.y += 0.05 + Math.min(0.12, blast * 0.07);
            c.vx += (rx * blast * 11.0 - rz * blast * 5.0 + (Math.random() - 0.5) * 5.5 * blast) * safeDt;
            c.vy = Math.max(c.vy, 1.1 + Math.random() * 2.1 * Math.min(1.6, blast)) + blast * 8.5 * safeDt;
            c.vz += (rz * blast * 11.0 + rx * blast * 5.0 + (Math.random() - 0.5) * 5.5 * blast) * safeDt;
            c.vrx += (Math.random() - 0.5) * blast * 24 * safeDt;
            c.vry += (Math.random() - 0.5) * blast * 24 * safeDt;
            c.vrz += (Math.random() - 0.5) * blast * 24 * safeDt;
          }
        }
      }

      const isMoving = c.vy > 0.04 || Math.hypot(c.vx, c.vz) > 0.06 || c.y > (c.groundY + c.moundH + 0.03);
      if (isMoving) {
        anyAirborne = true;
        c.groundY = terrainHeight(c.x, c.z);
        const groundY = c.groundY + c.moundH + 0.02;
        const t = this.elapsed * c.flutterFreq + c.flutterPhase;
        const eddyX = Math.sin(t + c.z * 0.7) * 2.4 + Math.cos(t * 0.63) * 1.4;
        const eddyY = Math.sin(t * 1.35 + c.x * 0.8) * 1.6;
        const eddyZ = Math.cos(t * 0.92 + c.x * 0.7) * 2.4 + Math.sin(t * 0.57) * 1.4;

        c.vy += (-2.35 + eddyY) * safeDt;
        c.vx = c.vx * drag + eddyX * safeDt;
        c.vz = c.vz * drag + eddyZ * safeDt;
        c.vy *= Math.exp(-safeDt * 1.35);

        c.x += c.vx * safeDt;
        c.y += c.vy * safeDt;
        c.z += c.vz * safeDt;
        c.rx += (c.vrx + Math.sin(t) * 2.2) * safeDt;
        c.ry += (c.vry + Math.cos(t * 0.8) * 1.8) * safeDt;
        c.rz += (c.vrz + Math.sin(t * 1.1) * 2.2) * safeDt;
        c.vrx *= drag;
        c.vry *= drag;
        c.vrz *= drag;

        if (c.y <= groundY) {
          c.y = groundY;
          c.vy = 0;
          c.vx *= 0.28;
          c.vz *= 0.28;
          c.rx = (Math.random() - 0.5) * 0.45;
          c.rz = (Math.random() - 0.5) * 0.45;
        }
        this.syncMatrix(i);
        dirty = true;
      }
    }
    this.hasActiveAirborne = anyAirborne;
    if (dirty) this.clipMesh.instanceMatrix.needsUpdate = true;
  }
}
