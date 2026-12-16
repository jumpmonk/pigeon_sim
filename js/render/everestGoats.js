import * as THREE from 'three';
import { terrainHeight, terrainNormal } from '../core/math.js';
import { getLaunchPadState } from '../core/launchPad.js';
import { buildGoatMesh } from './goatMesh.js';

const GOAT_COUNT = 6;
const MIN_RADIUS = 14;
const MAX_RADIUS = 135;

export { buildGoatMesh };

export class EverestGoats {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.elapsed = 0;
    this.upVec = new THREE.Vector3(0, 1, 0);
    this.normVec = new THREE.Vector3();
    this.slopeQuat = new THREE.Quaternion();
    this.yawQuat = new THREE.Quaternion();

    this.goats = Array.from({ length: GOAT_COUNT }, (_, i) => {
      const built = buildGoatMesh();
      const sc = 0.92 + (i % 3) * 0.08;
      built.root.scale.setScalar(sc);
      this.group.add(built.root);
      return {
        ...built,
        scale: sc,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        falling: false,
        scamperTimer: 0,
        heading: (i * 1.1) % (Math.PI * 2),
        speed: 1.05 + (i % 3) * 0.45,
        gaitPhase: i * 1.4,
        turnTimer: 2.0 + i * 1.1,
        grazing: false
      };
    });

    const pad = getLaunchPadState();
    this.spawnAround(pad.x, pad.z);
  }

  dropGoat(g, x, y, z, vx = 0, vy = 0, vz = 0) {
    if (!g) return;
    g.x = x;
    g.y = y;
    g.z = z;
    g.vx = vx * 0.65;
    g.vy = Math.min(0, vy * 0.4);
    g.vz = vz * 0.65;
    g.falling = true;
    g.scamperTimer = 0;
    g.grazing = false;
    g.heading = Math.hypot(vx, vz) > 0.5 ? Math.atan2(vz, vx) : Math.random() * Math.PI * 2;
    g.root.visible = true;
    g.root.position.set(g.x, g.y, g.z);
  }

  spawnOneNear(cx, cz, index, isReset = false) {
    const angle = isReset
      ? (index / GOAT_COUNT) * Math.PI * 2 + 0.4
      : Math.random() * Math.PI * 2;
    const dist = isReset
      ? (index === 0 ? 14.0 : 24 + index * 18)
      : MIN_RADIUS + 20 + Math.random() * (MAX_RADIUS - MIN_RADIUS - 25);

    const g = this.goats[index];
    g.x = cx + Math.cos(angle) * dist;
    g.z = cz + Math.sin(angle) * dist;
    g.y = terrainHeight(g.x, g.z);
    g.vx = 0; g.vy = 0; g.vz = 0;
    g.falling = false;
    g.scamperTimer = 0;
    g.heading = Math.random() * Math.PI * 2;
    g.turnTimer = 2.0 + Math.random() * 4.5;
    g.grazing = Math.random() < 0.14;

    g.root.position.set(g.x, g.y, g.z);
    g.root.rotation.set(0, -g.heading, 0);
  }

  spawnAround(cx, cz) {
    for (let i = 0; i < GOAT_COUNT; i++) {
      this.spawnOneNear(cx, cz, i, true);
    }
  }

  setVisible(v) {
    const next = Boolean(v);
    if (next && !this.group.visible) {
      const pad = getLaunchPadState();
      this.spawnAround(pad.x, pad.z);
    }
    this.group.visible = next;
  }

  update(focusX, focusZ, dt) {
    if (!this.group.visible) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += safeDt;

    for (let i = 0; i < GOAT_COUNT; i++) {
      const g = this.goats[i];
      if (!g.root.visible) continue;

      if (g.falling) {
        g.vy -= 9.81 * safeDt;
        g.x += g.vx * safeDt;
        g.y += g.vy * safeDt;
        g.z += g.vz * safeDt;
        g.vx *= Math.exp(-safeDt * 0.6);
        g.vz *= Math.exp(-safeDt * 0.6);
        g.gaitPhase += safeDt * 18.0;

        const gy = terrainHeight(g.x, g.z);
        if (g.y <= gy) {
          g.y = gy;
          g.vy = 0;
          g.vx = 0;
          g.vz = 0;
          g.falling = false;
          g.scamperTimer = 4.2 + Math.random() * 1.8;
          g.grazing = false;
          g.heading += (Math.random() - 0.5) * 1.2;
        } else {
          const heightAboveSnow = Math.max(0, g.y - gy);
          const fallFade = Math.max(0.15, 1 - heightAboveSnow / 8.0);
          if (g.bodyShadow) {
            g.bodyShadow.position.set(0.06, -heightAboveSnow + 0.04, 0);
            g.bodyShadow.scale.setScalar(0.8 + 0.2 * fallFade);
            g.bodyShadow.material.opacity = 0.36 * fallFade;
          }
          g.root.position.set(g.x, g.y, g.z);
          g.root.rotation.set(Math.sin(g.gaitPhase * 0.4) * 0.25, -g.heading, Math.cos(g.gaitPhase * 0.35) * 0.22);
          for (let l = 0; l < g.legs.length; l++) {
            const leg = g.legs[l];
            const s = Math.sin(g.gaitPhase + leg.phase);
            leg.pivot.rotation.z = s * 0.68;
            if (leg.kneePivot) {
              const flex = Math.max(0, s) * 0.85;
              leg.kneePivot.rotation.z = leg.isFront ? -flex : flex * 0.75;
            }
          }
          continue;
        }
      }

      const distToFocus = Math.hypot(g.x - focusX, g.z - focusZ);
      if (distToFocus > MAX_RADIUS) {
        this.spawnOneNear(focusX, focusZ, i, false);
        continue;
      }

      if (g.scamperTimer > 0) {
        g.scamperTimer = Math.max(0, g.scamperTimer - safeDt);
        if (Math.random() < safeDt * 1.5) g.heading += (Math.random() - 0.5) * 0.7;
      } else {
        g.turnTimer -= safeDt;
        if (g.turnTimer <= 0) {
          g.grazing = Math.random() < 0.14;
          g.turnTimer = g.grazing ? (1.2 + Math.random() * 2.0) : (2.2 + Math.random() * 4.2);
          g.heading += (Math.random() - 0.5) * 2.1;
        }
      }

      const isScampering = g.scamperTimer > 0;
      const moveSpd = isScampering ? 4.4 : g.grazing ? 0.0 : g.speed;
      if (moveSpd > 0) {
        g.x += Math.cos(g.heading) * moveSpd * safeDt;
        g.z += Math.sin(g.heading) * moveSpd * safeDt;
        g.gaitPhase += safeDt * moveSpd * (isScampering ? 7.5 : 8.5);
      }

      const gy = terrainHeight(g.x, g.z);
      g.y = gy;
      const n = terrainNormal(g.x, g.z);
      this.normVec.set(n[0], n[1], n[2]);
      this.slopeQuat.setFromUnitVectors(this.upVec, this.normVec);
      this.yawQuat.setFromAxisAngle(this.upVec, -g.heading);

      const boundHop = isScampering ? Math.abs(Math.sin(g.gaitPhase * 0.5)) * 0.24 : 0;
      g.root.position.set(g.x, gy + boundHop, g.z);
      g.root.quaternion.copy(this.slopeQuat).multiply(this.yawQuat);

      if (g.bodyShadow) {
        g.bodyShadow.position.set(0.06, -boundHop + 0.03, 0);
        g.bodyShadow.scale.setScalar(1.0 - boundHop * 0.45);
        g.bodyShadow.material.opacity = 0.36;
      }
      if (g.hoofShadows) {
        for (let h = 0; h < g.hoofShadows.length; h++) {
          const hs = g.hoofShadows[h];
          const strideX = Math.sin(g.gaitPhase + hs.phase) * (moveSpd > 0 ? 0.14 : 0);
          hs.mesh.position.set(hs.baseX + strideX, -boundHop + 0.025, hs.baseZ);
        }
      }

      const swingAmp = isScampering ? 0.68 : moveSpd > 0 ? 0.48 : 0.0;
      for (let l = 0; l < g.legs.length; l++) {
        const leg = g.legs[l];
        const ph = g.gaitPhase + leg.phase;
        const swing = Math.sin(ph) * swingAmp;
        const lift = swingAmp > 0 ? Math.max(0, Math.cos(ph)) * (isScampering ? 0.92 : 0.62) : 0;
        leg.pivot.rotation.z = swing + (leg.isFront ? lift * 0.25 : -lift * 0.15);
        if (leg.kneePivot) {
          leg.kneePivot.rotation.z = leg.isFront ? -lift : lift * 0.78;
        }
      }
    }
  }
}
