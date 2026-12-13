import * as THREE from 'three';
import { getTerrainRegion } from '../core/math.js';
import { buildSockeyeSalmon, buildCarriedJellyfish, buildCarriedMartian } from './preyMeshes.js';

export class OspreyHunt {
  constructor(scene, ospreyRig) {
    this.scene = scene;
    this.rig = ospreyRig;
    this.catchType = null; // 'salmon' | 'jellyfish' | 'martian' | null
    this.catchAge = 0;
    this.grabbedObj = null;
    this.prevHold = false;

    this.holder = new THREE.Group();
    this.holder.position.set(-0.02, -0.35, 0);
    this.holder.visible = false;
    ospreyRig.group.add(this.holder);

    this.salmon = buildSockeyeSalmon();
    this.salmon.root.visible = false;
    this.holder.add(this.salmon.root);

    this.jelly = buildCarriedJellyfish();
    this.jelly.root.visible = false;
    this.holder.add(this.jelly.root);

    this.martian = buildCarriedMartian();
    this.martian.root.visible = false;
    this.holder.add(this.martian.root);

    // Larger water splash particle burst
    const splashGeo = new THREE.BufferGeometry();
    this.splashCount = 72;
    this.splashPos = new Float32Array(this.splashCount * 3);
    splashGeo.setAttribute('position', new THREE.BufferAttribute(this.splashPos, 3));
    this.splashPoints = new THREE.Points(
      splashGeo,
      new THREE.PointsMaterial({ color: '#f0f9ff', size: 0.52, transparent: true, opacity: 0.92, depthWrite: false })
    );
    this.splashPoints.visible = false;
    this.splashPoints.frustumCulled = false;
    scene.add(this.splashPoints);
    this.splashVels = Array.from({ length: this.splashCount }, () => ({ vx: 0, vy: 0, vz: 0 }));
    this.splashTimer = 0;
  }

  triggerSplash(x, y, z) {
    this.splashTimer = 1.15;
    this.splashPoints.visible = true;
    for (let i = 0; i < this.splashCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 5.8;
      this.splashPos[i * 3] = x + (Math.random() - 0.5) * 0.7;
      this.splashPos[i * 3 + 1] = y + 0.15;
      this.splashPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.7;
      this.splashVels[i] = { vx: Math.cos(a) * spd, vy: 4.2 + Math.random() * 5.2, vz: Math.sin(a) * spd };
    }
    this.splashPoints.geometry.attributes.position.needsUpdate = true;
  }

  restoreGrabbed() {
    if (!this.grabbedObj) return;
    if (this.grabbedObj.root) this.grabbedObj.root.visible = true;
    if (this.grabbedObj.sprite) this.grabbedObj.sprite.visible = true;
    if (this.grabbedObj.shadow) this.grabbedObj.shadow.visible = true;
    this.grabbedObj = null;
  }

  setCatch(type, worldObj = null) {
    if (this.grabbedObj && this.grabbedObj !== worldObj) this.restoreGrabbed();
    this.catchType = type;
    this.catchAge = 0;
    this.grabbedObj = worldObj;

    if (this.grabbedObj) {
      if (this.grabbedObj.root) this.grabbedObj.root.visible = false;
      if (this.grabbedObj.sprite) this.grabbedObj.sprite.visible = false;
      if (this.grabbedObj.shadow) this.grabbedObj.shadow.visible = false;
    }

    this.holder.visible = Boolean(type);
    this.salmon.root.visible = type === 'salmon';
    this.jelly.root.visible = type === 'jellyfish';
    this.martian.root.visible = type === 'martian';
  }

  clear() {
    this.setCatch(null, null);
  }

  dispose() {
    this.clear();
    this.scene.remove(this.splashPoints);
  }

  update(heli, groundY, dt, sticks = null, envCreatures = null) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    if (this.splashTimer > 0) {
      this.splashTimer -= safeDt;
      for (let i = 0; i < this.splashCount; i++) {
        const v = this.splashVels[i];
        v.vy -= 9.8 * safeDt;
        this.splashPos[i * 3] += v.vx * safeDt;
        this.splashPos[i * 3 + 1] += v.vy * safeDt;
        this.splashPos[i * 3 + 2] += v.vz * safeDt;
      }
      this.splashPoints.geometry.attributes.position.needsUpdate = true;
      this.splashPoints.material.opacity = Math.max(0, this.splashTimer / 1.15);
      if (this.splashTimer <= 0) this.splashPoints.visible = false;
    }

    const inAir = !heli.grounded && !heli.crashed;
    const region = getTerrainRegion();

    if (!inAir && this.catchType) {
      if (this.catchType === 'martian' && this.grabbedObj) {
        this.grabbedObj.x = heli.x;
        this.grabbedObj.z = heli.z;
      }
      this.clear();
    } else if (inAir && this.catchType && heli.hold && !this.prevHold) {
      if (region === 'gorge') this.triggerSplash(heli.x, groundY, heli.z);
      if (this.catchType === 'martian' && this.grabbedObj) {
        this.grabbedObj.x = heli.x;
        this.grabbedObj.z = heli.z;
      }
      this.clear();
    }
    this.prevHold = Boolean(heli.hold);

    if (inAir && !this.catchType) {
      if (region === 'gorge') {
        const agl = heli.y - groundY;
        if (groundY < 5.5 && agl > 0.25 && agl < 3.8 && (heli.airspeed || 0) > 3.0) {
          this.triggerSplash(heli.x, groundY, heli.z);
          this.setCatch('salmon');
        }
      } else if (region === 'mariana_trench' && Array.isArray(envCreatures?.jellies)) {
        for (let i = 0; i < envCreatures.jellies.length; i++) {
          const jf = envCreatures.jellies[i];
          if (!jf.root.visible) continue;
          const d = Math.hypot(jf.root.position.x - heli.x, jf.root.position.y - heli.y, jf.root.position.z - heli.z);
          if (d < 3.4) {
            this.setCatch('jellyfish', jf);
            break;
          }
        }
      } else if (region === 'mars_jezero' && Array.isArray(envCreatures?.martians)) {
        for (let i = 0; i < envCreatures.martians.length; i++) {
          const m = envCreatures.martians[i];
          if (!m.sprite.visible) continue;
          const d = Math.hypot(m.sprite.position.x - heli.x, m.sprite.position.y - heli.y, m.sprite.position.z - heli.z);
          if (d < 3.4) {
            this.setCatch('martian', m);
            break;
          }
        }
      }
    }

    if (!this.catchType) return;
    this.catchAge += safeDt;

    this.rig.legsGroup.rotation.z = -0.15;
    this.rig.legsGroup.position.set(0, -0.02, 0);

    const rollSway = -(sticks?.roll ?? 0) * 0.26;
    const pitchSway = (sticks?.pitch ?? 0) * 0.20;
    this.holder.rotation.set(rollSway, 0, pitchSway);

    if (this.catchType === 'salmon') {
      // Lively continuous body + tail fin wiggle
      const wiggle = Math.sin(this.catchAge * 14.0) * 0.36;
      const bodyTwist = Math.sin(this.catchAge * 7.0) * 0.14;
      this.salmon.root.rotation.set(bodyTwist, wiggle * 0.35, Math.cos(this.catchAge * 11.0) * 0.08);
      this.salmon.tailPivot.rotation.y = wiggle;
    } else if (this.catchType === 'jellyfish') {
      const pulse = Math.sin(this.catchAge * 3.2);
      this.jelly.bell.scale.set(1 + pulse * 0.16, 1 - pulse * 0.14, 1 + pulse * 0.16);
      this.jelly.tentacles.rotation.z = Math.min(0.85, (heli.airspeed || 0) * 0.045) + Math.sin(this.catchAge * 5) * 0.08;
    } else if (this.catchType === 'martian') {
      // Martian swings & flails in the airflow
      this.martian.sprite.material.rotation = Math.sin(this.catchAge * 9.5) * 0.32;
      this.martian.root.rotation.z = Math.min(0.65, (heli.airspeed || 0) * 0.03) + Math.sin(this.catchAge * 4.2) * 0.12;
    }
  }
}
