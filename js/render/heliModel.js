import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { NOMINAL_RPM } from '../physics/aero.js';
import { buildClassicBody, buildPro700Body } from './heliGeometries.js';
import { buildMainBlade } from './bladeGeometry.js';
import { buildPigeon2Rig } from './pigeon2Model.js';
import { updatePigeon2Rig } from './pigeon2Update.js';
import { PigeonWingman } from './pigeonWingman.js';
import { PigeonFlock } from './pigeonFlock.js';
import { buildOspreyRig, updateOspreyRig } from './ospreyModel.js';
import { buildHarpyRig } from './harpyModel.js';
import { updateHarpyRig } from './harpyUpdate.js';
import { buildOwlRig } from './owlModel.js';
import { updateOwlRig } from './owlUpdate.js';
import { HarpyHunt } from './harpyHunt.js';
import { OspreyHunt } from './ospreyHunt.js';
import { buildDragonflyRig } from './dragonflyModel.js';
import { updateDragonflyRig } from './dragonflyUpdate.js';
import { buildDolphinRig } from './dolphinModel.js';
import { buildDlgRig, updateDlgRig } from './dlgModel.js';
import { updateDolphinRig } from './dolphinUpdate.js';
import { AirframeShadow } from './airframeShadow.js';
import { FlockShadows } from './flockShadows.js';
import { NitroSmokeTrail } from './nitroSmoke.js';

const CREATURE_STYLES = new Set(['pigeon', 'pigeon_pair', 'pigeon_flock', 'osprey', 'osprey_swifts', 'harpy', 'barn_owl', 'dragonfly', 'dolphin', 'dlg_10m', 'dlg_15m', 'dlg_15m_pink']);

export class HeliModel {
  constructor(scene) {
    this.root = new THREE.Group();
    this.scene = scene;
    scene.add(this.root);
    this.bladePhase = 0;
    this.currentStyle = null;
    this.visualScale = 1.35;

    this.bodyGroup = new THREE.Group();
    this.bodyGroup.position.y = (this.currentStyle === 'osprey' || this.currentStyle === 'osprey_swifts') ? -0.03 : -0.08;
    this.root.add(this.bodyGroup);

    this.mainRotor = new THREE.Group();
    this.mainRotor.position.set(0, 0.20, 0);
    this.root.add(this.mainRotor);

    const discCanvas = document.createElement('canvas');
    discCanvas.width = 256;
    discCanvas.height = 256;
    const dg = discCanvas.getContext('2d');
    const dGrad = dg.createRadialGradient(128, 128, 14, 128, 128, 126);
    dGrad.addColorStop(0.00, 'rgba(220, 230, 245, 0.15)');
    dGrad.addColorStop(0.76, 'rgba(225, 235, 248, 0.24)');
    dGrad.addColorStop(0.88, 'rgba(255, 255, 255, 0.92)');
    dGrad.addColorStop(0.98, 'rgba(255, 255, 255, 1.00)');
    dGrad.addColorStop(1.00, 'rgba(255, 255, 255, 0.00)');
    dg.fillStyle = dGrad;
    dg.fillRect(0, 0, 256, 256);
    const discTex = new THREE.CanvasTexture(discCanvas);
    discTex.colorSpace = THREE.SRGBColorSpace;

    this.discMat = new THREE.MeshStandardMaterial({
      map: discTex,
      color: '#cbd5e1',
      roughness: 0.18,
      metalness: 0.12,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const discPlane = new THREE.Mesh(new THREE.CircleGeometry(0.83, 56).rotateX(-Math.PI / 2), this.discMat);
    this.mainRotor.add(discPlane);

    this.bladesGroup = new THREE.Group();
    this.mainRotor.add(this.bladesGroup);

    this.tailRotor = new THREE.Group();
    this.tailRotor.position.set(-0.94, -0.036, -0.042);
    this.root.add(this.tailRotor);

    this.tailDiscMat = new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.04, depthWrite: false });
    const tailDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.003, 32).rotateX(Math.PI / 2), this.tailDiscMat);
    this.tailBladeMat = new THREE.MeshBasicMaterial({ color: '#ff4f14', transparent: true, opacity: 0.22, depthWrite: false });
    const tailBlade = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.25, 0.003), this.tailBladeMat);
    this.tailRotor.add(tailDisc, tailBlade);

    this.airframeShadow = new AirframeShadow(scene);
    this.flockShadows = new FlockShadows(scene);
    this.wingman = new PigeonWingman(scene);
    this.flock = new PigeonFlock(scene);
    this.nitroSmoke = new NitroSmokeTrail(scene);
    this.lightingMode = 'day';
    this.canopyStyle = 'default';
    this.windMph = 0;
    this.setModelStyle('pro700');
  }

  rebuildBlades(style) {
    this.bladesGroup.clear();
    Array.of(0, Math.PI).forEach((ang) => {
      const pivot = new THREE.Group();
      pivot.rotation.y = ang;
      pivot.add(buildMainBlade(style));
      this.bladesGroup.add(pivot);
    });
  }

  setVisualScale(scale) {
    this.visualScale = Math.max(0.8, Math.min(2.2, Number(scale) || 1.35));
    const modelScale = this.currentStyle === "qs1" ? 0.36 : (this.currentStyle === "pro580" || this.currentStyle === "pro580_nitro") ? 0.84 : 1.0;
    this.root.scale.setScalar(this.visualScale * modelScale);
  }

  setCanopyStyle(canopyStyle) {
    const next = (canopyStyle === "nerve" || canopyStyle === "stock" || canopyStyle === "q580") ? canopyStyle : "default";
    if (this.canopyStyle === next) return;
    this.canopyStyle = next;
    const prev = this.currentStyle;
    this.currentStyle = null;
    this.setModelStyle(prev);
  }

  setModelStyle(style) {
    const mapped = style === 'pigeon_2' ? 'pigeon' : style;
    const HELI_STYLES = new Set(['pro700', 'pro700_nitro', 'pro580', 'pro580_nitro', 'qs1']);
    const next = (CREATURE_STYLES.has(mapped) || HELI_STYLES.has(mapped)) ? mapped : 'pro700';
    if (this.currentStyle === next) return;
    this.currentStyle = next;

    this.bodyGroup.clear();
    this.pigeonRig = null;
    this.dragonflyRig = null;
    this.dolphinRig = null;
    this.dlgRig = null;
    this.ospreyHunt?.dispose();
    this.harpyHunt?.dispose();
    this.harpyHunt = null;
    this.ospreyHunt = null;
    this.ospreyRig = null;
    this.harpyRig = null;
    this.owlRig = null;

    this.wingman?.setVisible(next === 'pigeon_pair');
    this.flock?.setVisible(next === 'pigeon_flock');
    this.nitroSmoke?.setVisible(next === 'pro700_nitro' || next === 'pro580_nitro');
    if (CREATURE_STYLES.has(next)) {
      this.mainRotor.visible = false;
      this.tailRotor.visible = false;
      this.bodyGroup.position.y = (next === 'osprey' || next === 'osprey_swifts') ? 0.102 : (next === 'harpy' || next === 'barn_owl') ? 0.108 : (next === 'pigeon' || next === 'pigeon_pair' || next === 'pigeon_flock') ? 0.090 : 0;
      if (next === 'pigeon' || next === 'pigeon_pair' || next === 'pigeon_flock') {
        this.pigeonRig = buildPigeon2Rig();
        this.bodyGroup.add(this.pigeonRig.group);
      } else if (next === 'dragonfly') {
        this.dragonflyRig = buildDragonflyRig();
        this.bodyGroup.add(this.dragonflyRig.group);
      } else if (next === 'dolphin') {
        this.dolphinRig = buildDolphinRig();
        this.bodyGroup.add(this.dolphinRig.group);
      } else if (next === 'dlg_10m' || next === 'dlg_15m' || next === 'dlg_15m_pink') {
        this.dlgRig = buildDlgRig(next);
        this.bodyGroup.add(this.dlgRig.group);
      } else if (next === 'harpy') {
        this.harpyRig = buildHarpyRig();
        this.bodyGroup.add(this.harpyRig.group);
        this.harpyHunt = new HarpyHunt(this.scene, this.harpyRig);
      } else if (next === 'barn_owl') {
        this.owlRig = buildOwlRig();
        this.bodyGroup.add(this.owlRig.group);
      } else {
        this.ospreyRig = buildOspreyRig();
        this.bodyGroup.add(this.ospreyRig.group);
        this.ospreyHunt = new OspreyHunt(this.scene, this.ospreyRig);
      }
      return;
    }

    this.mainRotor.visible = true;
    this.tailRotor.visible = true;
    this.bodyGroup.position.y = (this.currentStyle === 'osprey' || this.currentStyle === 'osprey_swifts') ? -0.03 : -0.08;
    this.rebuildBlades(next);

    this.setVisualScale(this.visualScale);
    if (next === 'pro700' || next === 'pro700_nitro' || next === 'pro580' || next === 'pro580_nitro' || next === 'qs1') {
      buildPro700Body(this.bodyGroup, next, this.canopyStyle);
      this.tailBladeMat.color.set('#cbd5e1');
      this.mainRotor.position.set(0, 0.115, 0);
      this.tailRotor.position.set(-0.94, -0.036, -0.042);
    } else {
      buildClassicBody(this.bodyGroup);
      this.tailBladeMat.color.set('#f59e0b');
      this.mainRotor.position.set(0, 0.16, 0);
      this.tailRotor.position.set(-0.94, -0.04, -0.04);
    }
  }

  update(heli, renderedGround = null, dt = 0.016, sticks = null, jellyList = null, glRenderer = null) {
    const groundLift = (this.visualScale - 1.0) * 0.25;
    this.root.position.set(heli.x, heli.y + groundLift, heli.z);
    this.root.quaternion.set(heli.q[1], heli.q[2], heli.q[3], heli.q[0]);

    const rpmNorm = heli.rpm / NOMINAL_RPM;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const visualOmega = heli.rpm > 650 ? (19.5 + rpmNorm * 14.37) : ((heli.rpm * Math.PI * 2) / 60);
    this.bladePhase = (this.bladePhase + visualOmega * safeDt) % (Math.PI * 200);
    heli.wingBeat = null;
    heli.companionBeats = null;
    if (this.pigeonRig) {
      const leadLanded = heli.grounded || (!heli.crashed && (heli.agl ?? 1) <= 0.12);
      this.leadPeckPhase = ((this.leadPeckPhase || 0) + safeDt * 1.35) % 5.5;
      const peckWave = leadLanded && this.leadPeckPhase < 0.28 ? Math.pow(Math.sin((this.leadPeckPhase / 0.28) * Math.PI), 0.7) : 0;
      const leadProxy = leadLanded ? { ...heli, grounded: true, groundPeck: peckWave, groundLookYaw: Math.sin(this.bladePhase * 0.08) * 0.35 } : heli;
      updatePigeon2Rig(this.pigeonRig, leadProxy, dt, sticks);
      this.wingman?.update(heli, dt, sticks, this.visualScale);
      this.flock?.update(heli, dt, sticks, this.visualScale);
    } else if (this.dragonflyRig) {
      updateDragonflyRig(this.dragonflyRig, heli, dt, sticks);
    } else if (this.dolphinRig) {
      updateDolphinRig(this.dolphinRig, heli, dt, sticks);
    } else if (this.dlgRig) {
      updateDlgRig(this.dlgRig, heli, sticks);
    } else if (this.harpyRig) {
      updateHarpyRig(this.harpyRig, heli, dt, sticks);
      this.harpyHunt?.update(heli, dt, sticks, jellyList);
    } else if (this.owlRig) {
      updateOwlRig(this.owlRig, heli, dt, sticks, jellyList);
    } else if (this.ospreyRig) {
      updateOspreyRig(this.ospreyRig, heli, dt, sticks);
      this.ospreyHunt?.update(heli, renderedGround ? renderedGround.y : terrainHeight(heli.x, heli.z), dt, sticks, jellyList);
    }
    this.mainRotor.rotation.y = -this.bladePhase;
    this.tailRotor.visible = !CREATURE_STYLES.has(this.currentStyle) && !heli.tailStrike;
    this.tailRotor.rotation.z = this.bladePhase * 4.65;

    const baseDisc = this.currentStyle === 'qs1' ? '#fde047' : '#94a3b8';
    this.discMat.color.set(heli.crashed ? '#c96a6a' : heli.hold ? '#d99b52' : baseDisc);
    const blurBlend = Math.max(0, Math.min(1, (heli.rpm - 320) / 580));
    const spotHit = Math.max(0, Math.min(1, Number(heli.spotlightHit) || 0));
    if (spotHit > 0.01) {
      this.discMat.color.set('#ffffff');
      this.discMat.emissive.set('#f8fafc');
      this.discMat.emissiveIntensity = spotHit * blurBlend * 1.35;
      this.discMat.opacity = 0.04 + blurBlend * (0.14 + spotHit * 0.56);
    } else {
      this.discMat.emissive.set('#000000');
      this.discMat.emissiveIntensity = 0;
      this.discMat.opacity = 0.012 + blurBlend * (0.068 + rpmNorm * 0.028);
    }

    this.tailDiscMat.opacity = heli.rpm > 250 ? Math.min(0.05, 0.015 + rpmNorm * 0.025) : 0.01;
    this.tailBladeMat.opacity = 0.18 + (1 - blurBlend) * 0.62;
    const bladeAlpha = Math.max(0.11, 1.0 - blurBlend * 0.89);
    this.bladesGroup.traverse((obj) => { if (obj.isMesh && obj.material) obj.material.opacity = bladeAlpha; });

    const fuelMesh = this.bodyGroup.userData?.nitroFuelMesh;
    if (fuelMesh) {
      const f = Math.max(0.001, Math.min(1.0, heli.nitroFuel ?? 1.0));
      fuelMesh.visible = (heli.nitroFuel ?? 1.0) > 0.005;
      fuelMesh.scale.y = f;
      fuelMesh.position.y = -0.022 - (1.0 - f) * 0.025;
    }
    this.nitroSmoke?.update(heli, safeDt, this.windMph, this.visualScale, this.lightingMode);
    this.airframeShadow.update(glRenderer, this.scene, this.root, heli, renderedGround, this.visualScale);
    const companionRoot = this.currentStyle === 'pigeon_pair' ? this.wingman?.root : this.currentStyle === 'pigeon_flock' ? this.flock?.root : null;
    if (companionRoot) this.flockShadows.update(glRenderer, this.scene, companionRoot, heli, renderedGround, this.visualScale);
    else this.flockShadows.hide();
  }
}
