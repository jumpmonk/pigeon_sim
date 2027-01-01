import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { getPadForward, getPilotStandPos } from '../core/launchPad.js';
import { STATIC_SPOTTERS, buildLedArray, buildSpotterRig } from './spotlightFixtures.js';

export class SpotlightNightRig {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.elapsed = 0;
    const led = buildLedArray(this.group);
    this.ledRig = led.ledRig;
    this.ledTarget = led.ledTarget;
    this.spotters = STATIC_SPOTTERS.map((cfg) => buildSpotterRig(this.group, cfg));
    this.positioned = false;
  }

  repositionFromPad() {
    const isPano = Boolean(this.isPanoScene);
    const stand = getPilotStandPos(isPano ? 6.0 : 10.0);
    const { fx, fz } = getPadForward();

    const ledX = stand.x - fx * 2.2;
    const ledZ = stand.z - fz * 2.2;
    const ledBaseY = terrainHeight(ledX, ledZ);
    this.ledRig.position.set(ledX, ledBaseY, ledZ);
    this.ledRig.rotation.y = Math.atan2(fx, fz);

    // Aim 10 degrees higher than before (+4.27m over 24.2m throw)
    const aimX = stand.x + fx * 22.0;
    const aimZ = stand.z + fz * 22.0;
    this.ledTarget.position.set(aimX, ledBaseY + 2.45 + 4.27, aimZ);

    const rx = fz;
    const rz = -fx;
    for (const sp of this.spotters) {
      const sx = isPano ? (stand.x + rx * sp.cfg.side * 7.5 - fx * 1.2) : sp.cfg.x;
      const sz = isPano ? (stand.z + rz * sp.cfg.side * 7.5 - fz * 1.2) : sp.cfg.z;
      const sy = terrainHeight(sx, sz) + 1.65;
      sp.light.position.set(sx, sy, sz);
      sp.beamMesh.position.set(sx, sy, sz);
      sp.light.intensity = isPano ? 2400 : 1450;
      if (sp.beamMesh.material?.uniforms?.uAlphaScale) {
        sp.beamMesh.material.uniforms.uAlphaScale.value = isPano ? 2.1 : 1.0;
      }
      sp.seeded = false;
    }
    this.positioned = true;
  }

  setVisible(v) {
    const next = Boolean(v);
    if (!next && this.lastHeli) this.lastHeli.spotlightHit = 0;
    if (next) this.repositionFromPad();
    this.group.visible = next;
  }

  update(heli = null, dt = 0.016) {
    if (!this.group.visible) {
      if (heli) heli.spotlightHit = 0;
      return;
    }
    this.lastHeli = heli;
    let totalBeamHit = 0;
    if (!this.positioned) this.repositionFromPad();

    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += safeDt;

    const isPano = Boolean(this.isPanoScene);
    const stand = getPilotStandPos(isPano ? 6.0 : 10.0);
    const { fx, fz } = getPadForward();
    const hx = heli ? heli.x : stand.x + fx * 12.0;
    const hy = heli ? heli.y : terrainHeight(stand.x + fx * 12.0, stand.z + fz * 12.0) + 2.5;
    const hz = heli ? heli.z : stand.z + fz * 12.0;
    const hvx = heli?.vx || 0;
    const hvy = heli?.vy || 0;
    const hvz = heli?.vz || 0;

    for (const sp of this.spotters) {
      const c = sp.cfg;
      if (!sp.seeded) {
        sp.aimPos.set(hx, hy, hz);
        sp.estVel.set(hvx, hvy, hvz);
        sp.seeded = true;
      } else {
        const vAlpha = 1 - Math.exp(-safeDt * c.velFilterRate);
        sp.estVel.x += (hvx - sp.estVel.x) * vAlpha;
        sp.estVel.y += (hvy - sp.estVel.y) * vAlpha;
        sp.estVel.z += (hvz - sp.estVel.z) * vAlpha;

        // Sharp direction changes temporarily reduce tracking stiffness so spotters lag behind reversals
        const velDelta = Math.hypot(hvx - sp.estVel.x, hvy - sp.estVel.y, hvz - sp.estVel.z);
        const lagFactor = Math.max(0.28, 1.0 - Math.min(0.72, velDelta / 16.0));

        const microX = Math.sin(this.elapsed * 1.1 + c.phase) * c.jitterAmp;
        const microY = Math.cos(this.elapsed * 0.9 + c.phase) * (c.jitterAmp * 0.7);
        const microZ = Math.sin(this.elapsed * 1.3 + c.phase * 1.4) * c.jitterAmp;

        const predX = hx + sp.estVel.x * c.predLeadSec + microX;
        const predY = hy + sp.estVel.y * c.predLeadSec + microY;
        const predZ = hz + sp.estVel.z * c.predLeadSec + microZ;

        const aAlpha = 1 - Math.exp(-safeDt * c.trackRate * lagFactor);
        sp.aimPos.x += (predX - sp.aimPos.x) * aAlpha;
        sp.aimPos.y += (predY - sp.aimPos.y) * aAlpha;
        sp.aimPos.z += (predZ - sp.aimPos.z) * aAlpha;
      }

      sp.target.position.copy(sp.aimPos);
      const dist = Math.max(2.0, sp.light.position.distanceTo(sp.aimPos));
      sp.beamMesh.lookAt(sp.aimPos);
      sp.beamMesh.scale.set(1, 1, Math.min(36, dist));

      if (heli) {
        const missDist = Math.hypot(hx - sp.aimPos.x, hy - sp.aimPos.y, hz - sp.aimPos.z);
        const coneRadiusAtHeli = Math.max(3.2, dist * Math.tan(Math.PI * 0.145));
        const inCone = Math.max(0, 1.0 - missDist / coneRadiusAtHeli);
        const distFall = Math.max(0.25, 1.0 / (1.0 + Math.pow(dist / 55.0, 1.6)));
        totalBeamHit += inCone * inCone * distFall * 0.65;
      }
    }
    if (heli) {
      heli.spotlightHit = Math.min(1.0, totalBeamHit);
    }
  }
}
