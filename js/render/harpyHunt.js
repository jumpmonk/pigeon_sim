import * as THREE from 'three';
import { getTerrainRegion, terrainHeight } from '../core/math.js';
import { buildGoatMesh } from './everestGoats.js';

export class HarpyHunt {
  constructor(scene, harpyRig) {
    this.scene = scene;
    this.rig = harpyRig;
    this.grabbedGoat = null;
    this.goatField = null;
    this.carryAge = 0;
    this.prevHold = false;

    this.holder = new THREE.Group();
    this.holder.position.set(0.03, -0.36, 0);
    this.holder.visible = false;
    harpyRig.group.add(this.holder);

    this.carriedGoat = buildGoatMesh();
    this.carriedGoat.root.scale.setScalar(0.72);
    this.carriedGoat.root.position.set(0, -0.46, 0);
    this.holder.add(this.carriedGoat.root);
  }

  grab(worldGoat) {
    if (this.grabbedGoat && this.grabbedGoat !== worldGoat) {
      this.grabbedGoat.root.visible = true;
    }
    this.grabbedGoat = worldGoat;
    this.carryAge = 0;
    if (this.grabbedGoat) this.grabbedGoat.root.visible = false;
    this.holder.visible = true;
  }

  release(heli = null) {
    if (this.grabbedGoat) {
      if (heli) {
        const gy = terrainHeight(heli.x, heli.z);
        const dropY = Math.max(gy, heli.y - 0.85);
        if (this.goatField?.dropGoat) {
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
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const inAir = !heli.grounded && !heli.crashed;
    const region = getTerrainRegion();
    if (envCreatures?.goatField) this.goatField = envCreatures.goatField;

    // Release goat on landing or when toggling Throttle Hold [Space] in mid-air
    if (!inAir && this.grabbedGoat) {
      this.release(heli);
    } else if (inAir && this.grabbedGoat && heli.hold && !this.prevHold) {
      this.release(heli);
    }
    this.prevHold = Boolean(heli.hold);

    // Swoop capture check on Everest (skip goats currently mid-fall)
    if (inAir && !this.grabbedGoat && region === 'everest' && Array.isArray(envCreatures?.goats)) {
      for (let i = 0; i < envCreatures.goats.length; i++) {
        const g = envCreatures.goats[i];
        if (!g.root.visible || g.falling) continue;
        const d = Math.hypot(g.root.position.x - heli.x, (g.root.position.y + 0.45) - heli.y, g.root.position.z - heli.z);
        if (d < 3.6) {
          this.grab(g);
          break;
        }
      }
    }

    if (!this.grabbedGoat) return;
    this.carryAge += safeDt;

    this.rig.legsGroup.rotation.z = -0.10;
    this.rig.legsGroup.position.set(0, -0.02, 0);
    this.rig.legsGroup.userData?.toes?.forEach((t) => {
      t.pivot.rotation.z = t.isRear ? -0.22 : 0.22;
    });

    const rollSway = -(sticks?.roll ?? 0) * 0.28 + Math.sin(this.carryAge * 3.8) * 0.08;
    const pitchSway = Math.min(0.55, (heli.airspeed || 0) * 0.028) + (sticks?.pitch ?? 0) * 0.20;
    this.holder.rotation.set(rollSway, Math.sin(this.carryAge * 2.4) * 0.14, pitchSway);

    for (let l = 0; l < this.carriedGoat.legs.length; l++) {
      const leg = this.carriedGoat.legs[l];
      const kick = Math.sin(this.carryAge * 9.5 + leg.phase);
      leg.pivot.rotation.z = kick * 0.52;
      if (leg.kneePivot) {
        const bend = Math.max(0, kick) * 0.78;
        leg.kneePivot.rotation.z = leg.isFront ? -bend : bend * 0.72;
      }
    }
  }
}
