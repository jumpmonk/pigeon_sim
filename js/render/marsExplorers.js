import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';
import { getLaunchPadState } from '../core/launchPad.js';

const VISIBLE_COUNT = 5;
const MIN_RADIUS = 12;
const MAX_RADIUS = 115;

// Distinct Martian low-gravity locomotion gaits (including low-gravity cartwheels)
const GAITS = [
  { label: 'shuffle',   baseSpeed: 0.28, freq: 2.0, bobAmp: 0.04, turnMin: 6, turnSpan: 9, cartwheel: false },
  { label: 'cartwheel', baseSpeed: 1.55, freq: 2.4, bobAmp: 0.85, turnMin: 4, turnSpan: 6, cartwheel: true },
  { label: 'walk',      baseSpeed: 0.65, freq: 2.8, bobAmp: 0.06, turnMin: 5, turnSpan: 8, cartwheel: false },
  { label: 'lope',      baseSpeed: 1.75, freq: 4.3, bobAmp: 0.16, turnMin: 3, turnSpan: 6, cartwheel: false },
  { label: 'cartwheel', baseSpeed: 1.85, freq: 2.8, bobAmp: 0.95, turnMin: 4, turnSpan: 6, cartwheel: true }
];

export class MarsExplorers {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.elapsed = 0;
    this.explorers = [];

    const tex = new THREE.TextureLoader().load('./assets/martian_01.png');
    tex.colorSpace = THREE.SRGBColorSpace;

    const shadowGeo = new THREE.CircleGeometry(0.42, 18).rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#1a0d08',
      transparent: true,
      opacity: 0.44
    });

    for (let i = 0; i < VISIBLE_COUNT; i++) {
      // Separate SpriteMaterial per explorer so cartwheeling sprites rotate independently
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: '#e8c4a6',
        transparent: true,
        alphaTest: 0.08
      });
      const sprite = new THREE.Sprite(mat);
      const heightScale = 1.82 + (i % 3) * 0.06;
      sprite.scale.set(heightScale * 0.405, heightScale, 1);

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      this.group.add(sprite, shadow);

      const gait = GAITS[i % GAITS.length];
      this.explorers.push({
        sprite,
        shadow,
        gait,
        heightScale,
        x: 0,
        z: 0,
        heading: (i * 1.25) % (Math.PI * 2),
        gaitPhase: i * 1.3,
        spinDir: i % 2 === 0 ? 1 : -1,
        turnTimer: gait.turnMin + i * 1.5
      });
    }

    const pad = getLaunchPadState();
    this.spawnAround(pad.x, pad.z);
  }

  spawnOneNear(cx, cz, index, isReset = false) {
    const angle = isReset
      ? (index / VISIBLE_COUNT) * Math.PI * 2 + 0.35
      : Math.random() * Math.PI * 2;
    const dist = isReset
      ? (index === 0 ? 11.5 : 22 + index * 18)
      : MIN_RADIUS + 20 + Math.random() * (MAX_RADIUS - MIN_RADIUS - 25);

    const e = this.explorers[index];
    e.gait = isReset
      ? GAITS[index % GAITS.length]
      : GAITS[(index + Math.floor(Math.random() * GAITS.length)) % GAITS.length];
    e.x = cx + Math.cos(angle) * dist;
    e.z = cz + Math.sin(angle) * dist;
    e.heading = Math.random() * Math.PI * 2;
    e.spinDir = Math.random() < 0.5 ? 1 : -1;
    e.turnTimer = e.gait.turnMin + Math.random() * e.gait.turnSpan;

    const gy = terrainHeight(e.x, e.z);
    e.sprite.center.set(0.5, 0.5);
    e.sprite.material.rotation = 0;
    e.sprite.position.set(e.x, gy + e.heightScale * 0.5, e.z);
    e.shadow.position.set(e.x, gy + 0.03, e.z);
  }

  spawnAround(cx, cz) {
    for (let i = 0; i < VISIBLE_COUNT; i++) {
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
    this.elapsed += dt;

    for (let i = 0; i < VISIBLE_COUNT; i++) {
      const e = this.explorers[i];
      const g = e.gait;

      const distToFocus = Math.hypot(e.x - focusX, e.z - focusZ);
      if (distToFocus > MAX_RADIUS || distToFocus < 3.5) {
        this.spawnOneNear(focusX, focusZ, i, false);
        continue;
      }

      e.turnTimer -= dt;
      if (e.turnTimer <= 0) {
        if (Math.random() < 0.45) {
          e.gait = GAITS[Math.floor(Math.random() * GAITS.length)];
        }
        e.spinDir = Math.random() < 0.5 ? 1 : -1;
        e.turnTimer = e.gait.turnMin + Math.random() * e.gait.turnSpan;
        e.heading += (Math.random() - 0.5) * 1.8;
      }

      const cycle = this.elapsed * g.freq + e.gaitPhase;
      const stride = g.cartwheel ? 1.0 : (0.65 + 0.35 * Math.sin(cycle));
      const stepSpeed = g.baseSpeed * stride;
      e.x += Math.cos(e.heading) * stepSpeed * dt;
      e.z += Math.sin(e.heading) * stepSpeed * dt;

      const gy = terrainHeight(e.x, e.z);
      const halfH = e.heightScale * 0.5;

      if (g.cartwheel) {
        // Full 360° cartwheel rotation around center pivot with parabolic low-gravity bounce
        const arc = Math.abs(Math.sin(cycle * 0.5));
        const lift = arc * g.bobAmp;
        e.sprite.material.rotation = (cycle * e.spinDir) % (Math.PI * 2);
        e.sprite.position.set(e.x, gy + halfH + lift, e.z);
        e.shadow.position.set(e.x, gy + 0.03, e.z);
        e.shadow.scale.setScalar(Math.max(0.55, 1.0 - lift * 0.45));
      } else {
        const bob = Math.abs(Math.sin(cycle)) * g.bobAmp;
        e.sprite.material.rotation = Math.sin(cycle) * 0.05; // Subtle natural gait sway
        e.sprite.position.set(e.x, gy + halfH + bob, e.z);
        e.shadow.position.set(e.x, gy + 0.03, e.z);
        e.shadow.scale.setScalar(Math.max(0.75, 1.0 - bob * 0.9));
      }
    }
  }
}
