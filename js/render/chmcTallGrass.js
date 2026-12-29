import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { BLADE_COUNT, ZONE, createGrassBladeTexture, buildCurvedBladeGeometry } from './chmcGrassAssets.js';
import { ChmcGrassClippings } from './chmcGrassClippings.js';
import { ChmcHorizon } from './chmcHorizon.js';

export class ChmcTallGrass {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.uTime = { value: 0 };
    this.uWind = { value: 12 };
    this.uHeliPos = { value: new THREE.Vector3(0, 50, 0) };
    this.uWashPower = { value: 0 };
    this.dummy = new THREE.Object3D();

    this.initTallGrass();
    this.clippings = new ChmcGrassClippings(this.group);
    this.horizon = new ChmcHorizon(this.group);
    this.seededHeights = false;
    this.cutScanAccum = 0;
  }

  initTallGrass() {
    const geo = buildCurvedBladeGeometry();
    const cutAttr = new Float32Array(BLADE_COUNT);
    const phaseAttr = new Float32Array(BLADE_COUNT);
    const colors = new Float32Array(BLADE_COUNT * 3);
    const col = new THREE.Color();

    this.blades = [];
    this.cutArray = cutAttr;

    // Cluster blades into ~2,200 organic root tufts so stalks fan out naturally instead of standing like grid stakes
    const tuftCount = 2200;
    const tufts = Array.from({ length: tuftCount }, () => {
      let tx = 0;
      let tz = 0;
      let density = 0.5;
      for (let attempt = 0; attempt < 5; attempt++) {
        tx = ZONE.minX + Math.random() * (ZONE.maxX - ZONE.minX);
        tz = ZONE.minZ + Math.random() * (ZONE.maxZ - ZONE.minZ);
        density = 0.5 + 0.34 * Math.sin(tx * 0.085 + Math.cos(tz * 0.07) * 1.6) + 0.24 * Math.cos(tx * 0.16 - tz * 0.14);
        if (Math.random() < density) break;
      }
      return { x: tx, z: tz, density, radius: 0.22 + Math.random() * 0.38, scaleH: 0.78 + Math.random() * 0.36 };
    });

    for (let i = 0; i < BLADE_COUNT; i++) {
      // Mix ~75% clustered tufts with ~25% sparse scattered field stalks
      const isSparse = i % 4 === 0;
      let x = 0;
      let z = 0;
      let baseHeight = 1.0;
      let lean = 0.14;
      let yaw = Math.random() * Math.PI * 2;
      let dryMix = Math.random() * 0.38;

      if (isSparse) {
        x = ZONE.minX + Math.random() * (ZONE.maxX - ZONE.minX);
        z = ZONE.minZ + Math.random() * (ZONE.maxZ - ZONE.minZ);
        const density = 0.5 + 0.34 * Math.sin(x * 0.085 + Math.cos(z * 0.07) * 1.6) + 0.24 * Math.cos(x * 0.16 - z * 0.14);
        baseHeight = (0.48 + Math.min(1, Math.max(0, density)) * 0.34 + Math.random() * 0.24) * 2.1;
        lean = 0.08 + Math.random() * 0.22;
        dryMix += (1 - density) * 0.28;
      } else {
        const tuft = tufts[i % tuftCount];
        const ang = Math.random() * Math.PI * 2;
        const radFrac = Math.pow(Math.random(), 0.75);
        x = tuft.x + Math.cos(ang) * tuft.radius * radFrac;
        z = tuft.z + Math.sin(ang) * tuft.radius * radFrac;
        const edgeTaper = 1.0 - radFrac * 0.28;
        baseHeight = (0.52 + Math.min(1, Math.max(0, tuft.density)) * 0.36 + Math.random() * 0.22) * 2.25 * tuft.scaleH * edgeTaper;
        lean = 0.10 + radFrac * 0.36 + Math.random() * 0.12;
        yaw = ang + (Math.random() - 0.5) * 0.7;
        dryMix += (1 - tuft.density) * 0.28;
      }

      cutAttr[i] = 1.0;
      phaseAttr[i] = Math.random() * Math.PI * 2;

      const isFrontMarshEdge = z > -42.5;
      if (isFrontMarshEdge) {
        // Lush deep-green ditch grass strip along the front border between the tan cut-grass mounds
        col.setRGB(0.46 + Math.random() * 0.14, 0.74 + Math.random() * 0.16, 0.36 + Math.random() * 0.10);
      } else {
        // Warm golden-tan & wheat-amber field grass across the main northern rough
        const tintBoost = isSparse ? 1.05 : 1.24;
        col.setRGB(
          (0.96 + dryMix * 0.24) * tintBoost,
          (0.86 + (Math.random() - 0.5) * 0.14) * tintBoost,
          (0.56 - dryMix * 0.12) * tintBoost
        );
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      this.blades.push({ x, y: 12, z, baseHeight, yaw, lean, cut: 1.0 });
    }

    geo.setAttribute('aCut', new THREE.InstancedBufferAttribute(cutAttr, 1));
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phaseAttr, 1));

    const mat = new THREE.MeshStandardMaterial({
      map: createGrassBladeTexture(),
      alphaTest: 0.12,
      alphaToCoverage: true,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uTime;
      shader.uniforms.uWind = this.uWind;
      shader.uniforms.uHeliPos = this.uHeliPos;
      shader.uniforms.uWashPower = this.uWashPower;

      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vBladeH;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat rootAo = mix(0.36, 1.0, smoothstep(0.0, 0.42, vBladeH));\nfloat tipGlow = pow(clamp(vBladeH, 0.0, 1.0), 2.0) * 0.22;\ndiffuseColor.rgb = diffuseColor.rgb * rootAo + vec3(0.18, 0.15, 0.06) * tipGlow;');
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float aCut;\nattribute float aPhase;
varying float vBladeH;\nuniform float uTime;\nuniform float uWind;\nuniform vec3 uHeliPos;\nuniform float uWashPower;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
           float hFrac = position.y < 0.025 ? 0.0 : clamp(position.y, 0.0, 1.0);
           vBladeH = hFrac;
           transformed.y *= aCut;
           float bend = hFrac * hFrac;
           vec4 instOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
           float windStrength = clamp(uWind / 18.0, 0.15, 1.5);
           float gust = sin(uTime * 2.2 + aPhase + instOrigin.x * 0.14 + instOrigin.z * 0.11);
           transformed.x += bend * (-0.16 * windStrength + gust * 0.09 * windStrength);
           transformed.z += bend * cos(uTime * 1.7 + aPhase * 1.3) * 0.06 * windStrength;
           vec2 diff = instOrigin.xz - uHeliPos.xz;
           float dist = length(diff);
           float vertGap = max(0.0, uHeliPos.y - instOrigin.y);
           float washRadius = 3.2 + vertGap * 0.38;
           if (uWashPower > 0.02 && dist < washRadius && vertGap < 9.5) {
             float radialFall = 1.0 - (dist / washRadius);
             float altFall = 1.0 - (vertGap / 9.5);
             float push = clamp(uWashPower * radialFall * radialFall * altFall * 1.35, 0.0, 1.0);
             vec2 dir = dist > 0.05 ? (diff / dist) : vec2(cos(aPhase), sin(aPhase));
             float swirl = sin(uTime * 16.0 + aPhase * 3.0) * 0.25;
             vec2 pushDir = normalize(dir + vec2(-dir.y, dir.x) * swirl);
             transformed.xz += pushDir * bend * push * 0.72 * aCut;
             transformed.y *= (1.0 - bend * push * 0.42);
           }`);
    };

    this.bladeMesh = new THREE.InstancedMesh(geo, mat, BLADE_COUNT);
    this.bladeMesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    this.bladeMesh.frustumCulled = false;
    this.group.add(this.bladeMesh);
  }

  reseedHeights() {
    for (let i = 0; i < BLADE_COUNT; i++) {
      const b = this.blades[i];
      b.y = terrainHeight(b.x, b.z);
      this.dummy.position.set(b.x, b.y - 0.02, b.z);
      this.dummy.rotation.set(b.lean, b.yaw, 0);
      this.dummy.scale.set(1.0, b.baseHeight, 1.0);
      this.dummy.updateMatrix();
      this.bladeMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.bladeMesh.instanceMatrix.needsUpdate = true;
    this.clippings.seedHeights();
    this.horizon.seedHeights();
    this.seededHeights = true;
  }

  setVisible(v) {
    const next = Boolean(v);
    if (!next && this.lastHeli) this.lastHeli.grassCutIntensity = 0;
    if (next && !this.seededHeights) this.reseedHeights();
    this.group.visible = next;
  }

  update(windMph, dt, heli = null) {
    if (!this.group.visible) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.uTime.value += safeDt;
    this.uWind.value = Number(windMph) || 0;
    if (!heli) return;
    this.lastHeli = heli;
    let cutHits = 0;

    const rpmNorm = Math.max(0, Math.min(1.25, (heli.rpm || 0) / 2150));
    const colDeg = heli.collectiveDeg || 0;
    const thrustSign = Math.abs(colDeg) < 0.35 ? 0 : Math.sign(colDeg);
    const washPower = !heli.crashed ? (rpmNorm * rpmNorm) * (0.35 + Math.min(1.0, Math.abs(colDeg) / 9.5) * 1.55) : 0;

    this.uHeliPos.value.set(heli.x, heli.y, heli.z);
    this.uWashPower.value = washPower;

    const mast = heli.mastWorld || Array.of(0, 1, 0);
    const dirSign = thrustSign === 0 ? 1 : thrustSign;
    const wx = -mast[0] * dirSign;
    const wy = -mast[1] * dirSign;
    const wz = -mast[2] * dirSign;

    this.cutScanAccum += safeDt;
    const inZone = heli.x >= ZONE.minX - 2 && heli.x <= ZONE.maxX + 2 && heli.z >= ZONE.minZ - 2 && heli.z <= ZONE.maxZ + 2;
    if (inZone && !heli.crashed && heli.rpm > 850 && this.cutScanAccum >= 0.033) {
      this.cutScanAccum = 0;
      const localGround = terrainHeight(heli.x, heli.z);
      const diskH = heli.y - localGround;
      if (diskH > 0.05 && diskH < 4.5) {
        const discReachH = diskH - 0.22;
        let cutDirty = false;
        let freshSpawned = 0;
        for (let i = 0; i < BLADE_COUNT; i++) {
          const b = this.blades[i];
          const dx = b.x - heli.x;
          const dz = b.z - heli.z;
          if (dx * dx + dz * dz < 1.15) {
            const tipH = b.baseHeight * b.cut;
            if (discReachH < tipH + 0.35) cutHits++;
            if (b.cut <= 0.24) continue;
            if (diskH < tipH) {
              const targetCut = Math.max(0.22, diskH / b.baseHeight);
              const nextCut = b.cut - Math.min(b.cut - targetCut, 0.28);
              if (nextCut < b.cut - 0.01) {
                b.cut = nextCut;
                this.cutArray[i] = nextCut;
                cutDirty = true;
                if (freshSpawned < 22 && Math.random() < 0.80) {
                  this.clippings.spawnCuttings(b.x, heli.y + 0.05, b.z, heli.vx || 0, heli.vz || 0, 2);
                  freshSpawned += 2;
                }
              }
            }
          }
        }
        if (cutDirty) this.bladeMesh.geometry.attributes.aCut.needsUpdate = true;
      }
    }

    if (this.cutScanAccum === 0) this.lastCutSound = Math.min(1, cutHits / 3) * Math.min(1.2, rpmNorm);
    const targetCutSound = (inZone && !heli.crashed && heli.rpm > 850) ? (this.lastCutSound || 0) : 0;
    heli.grassCutIntensity = (heli.grassCutIntensity || 0) + (targetCutSound - (heli.grassCutIntensity || 0)) * (1 - Math.exp(-safeDt * (targetCutSound > (heli.grassCutIntensity || 0) ? 28.0 : 8.5)));
    if (heli.z < -28 || this.clippings.hasActiveAirborne) this.clippings.update(safeDt, heli, washPower, wx, wy, wz);
  }
}
