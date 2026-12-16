import * as THREE from 'three';
import { getTerrainRegion, terrainHeight } from '../core/math.js';
import { buildGoatMesh } from './everestGoats.js';

const GOAT_PAYLOAD_KG = 2.4;

const LEG_CHAOS = [
  { f1: 11.4, f2: 17.9, burstF: 2.3, p1: 0.2, p2: 1.7, splaySign: -1 },
  { f1: 13.7, f2: 8.3,  burstF: 2.9, p1: 2.5, p2: 0.4, splaySign:  1 },
  { f1: 9.8,  f2: 15.6, burstF: 2.1, p1: 4.1, p2: 2.9, splaySign: -1 },
  { f1: 14.9, f2: 10.7, burstF: 3.3, p1: 1.3, p2: 5.1, splaySign:  1 }
];

export class HarpyHunt {
  constructor(scene, harpyRig) {
    this.scene = scene;
    this.rig = harpyRig;
    this.grabbedGoat = null;
    this.goatField = null;
    this.carryAge = 0;
    this.prevHold = false;
    this.lastHeli = null;

    this.holder = new THREE.Group();
    this.holder.position.set(0.03, -0.36, 0);
    this.holder.visible = false;
    harpyRig.group.add(this.holder);

    this.carriedGoat = buildGoatMesh();
    if (this.carriedGoat.bodyShadow) this.carriedGoat.bodyShadow.visible = false;
    this.carriedGoat.hoofShadows?.forEach((hs) => { hs.mesh.visible = false; });
    this.carriedGoat.root.scale.setScalar(0.72);
    this.carriedGoat.root.position.set(0, -0.46, 0);
    this.holder.add(this.carriedGoat.root);
  }

  grab(worldGoat, heli = null) {
    if (this.grabbedGoat && this.grabbedGoat !== worldGoat) {
      this.grabbedGoat.root.visible = true;
    }
    this.grabbedGoat = worldGoat;
    this.carryAge = 0;
    if (this.grabbedGoat) this.grabbedGoat.root.visible = false;
    this.holder.visible = true;
    if (heli) {
      this.lastHeli = heli;
      heli.payloadMass = GOAT_PAYLOAD_KG;
      heli.statusMsg = 'Mountain Goat Caught! (+2.4 kg payload • [Space] to drop)';
    }
  }

  release(heli = null) {
    const targetHeli = heli || this.lastHeli;
    if (targetHeli) targetHeli.payloadMass = 0;

    if (this.grabbedGoat) {
      if (heli) {
        const gy = terrainHeight(heli.x, heli.z);
        const dropY = Math.max(gy, heli.y - 0.85);
        if (this.goatField?.dropGoat) {
          this.grabbedGoat.root.visible = true;
          this.goatField.dropGoat(this.grabbedGoat, heli.x, dropY, heli.z, heli.vx || 0, heli.vy || 0, heli.vz || 0);
        } else {
          this.grabbedGoat.x = heli.x;
          this.grabbedGoat.z = heli.z;
          this.grabbedGoat.root.visible = true;
        }
      } else {
        this.grabbedGoat.root.visible = true;
      }
      this.grabbedGoat = null;
    }
    this.holder.visible = false;
  }

  dispose() {
    this.release();
  }

  update(heli, dt, sticks = null, envCreatures = null) {
    this.lastHeli = heli;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const inAir = !heli.grounded && !heli.crashed;
    const region = getTerrainRegion();
    if (envCreatures?.goatField) this.goatField = envCreatures.goatField;

    if (!inAir && this.grabbedGoat) {
      this.release(heli);
    } else if (inAir && this.grabbedGoat && heli.hold && !this.prevHold) {
      this.release(heli);
    }
    this.prevHold = Boolean(heli.hold);

    if (inAir && !this.grabbedGoat && region === 'everest' && Array.isArray(envCreatures?.goats)) {
      for (let i = 0; i < envCreatures.goats.length; i++) {
        const g = envCreatures.goats[i];
        if (!g.root.visible || g.falling) continue;
        const d = Math.hypot(g.root.position.x - heli.x, (g.root.position.y + 0.45) - heli.y, g.root.position.z - heli.z);
        if (d < 3.6) {
          this.grab(g, heli);
          break;
        }
      }
    }

    if (!this.grabbedGoat) {
      heli.payloadMass = 0;
      return;
    }

    heli.payloadMass = GOAT_PAYLOAD_KG;
    this.carryAge += safeDt;
    const t = this.carryAge;

    this.rig.legsGroup.rotation.z = -0.10;
    this.rig.legsGroup.position.set(0, -0.02, 0);
    this.rig.legsGroup.userData?.toes?.forEach((toe) => {
      toe.pivot.rotation.z = toe.isRear ? -0.22 : 0.22;
    });

    const squirm = Math.sin(t * 6.3) * 0.11 + Math.sin(t * 11.7) * 0.05;
    const rollSway = -(sticks?.roll ?? 0) * 0.28 + squirm;
    const pitchSway = Math.min(0.55, (heli.airspeed || 0) * 0.028) + (sticks?.pitch ?? 0) * 0.20 + Math.cos(t * 5.1) * 0.07;
    this.holder.rotation.set(rollSway, Math.sin(t * 3.4) * 0.18 + Math.sin(t * 8.9) * 0.06, pitchSway);

    if (this.carriedGoat.headGroup) {
      this.carriedGoat.headGroup.rotation.set(
        Math.sin(t * 7.4) * 0.22,
        Math.sin(t * 4.8) * 0.36,
        -0.22 + Math.cos(t * 6.1) * 0.18
      );
    }

    for (let l = 0; l < this.carriedGoat.legs.length; l++) {
      const leg = this.carriedGoat.legs[l];
      const c = LEG_CHAOS[l % LEG_CHAOS.length];

      const burst = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * c.burstF + c.p1), 1.6);
      const rawWave = Math.sin(t * c.f1 + c.p1) * 0.65 + Math.sin(t * c.f2 + c.p2) * 0.35;
      const kick = rawWave * burst;
      const splay = c.splaySign * (0.08 + Math.max(0, rawWave) * 0.34 * burst);

      leg.pivot.rotation.set(splay, 0, kick * 0.78);
      if (leg.kneePivot) {
        const snapBend = Math.max(0, Math.sin(t * c.f2 + c.p1 + 0.9)) * burst * 1.15;
        leg.kneePivot.rotation.z = leg.isFront ? -snapBend : snapBend * 0.85;
      }
    }
  }
}
