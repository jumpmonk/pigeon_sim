import * as THREE from 'three';
import { terrainHeight, terrainNormal } from '../core/math.js';

const UP_VEC = new THREE.Vector3(0, 1, 0);
const NORM_VEC = new THREE.Vector3();

function isHierarchyVisible(obj, stopAt) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    if (cur === stopAt) break;
    cur = cur.parent;
  }
  return true;
}

export class AirframeShadow {
  constructor(scene) {
    this.rt = new THREE.WebGLRenderTarget(192, 192, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true
    });

    this.orthoCam = new THREE.OrthographicCamera(-2.4, 2.4, 2.4, -2.4, 0.1, 20);
    this.orthoCam.up.set(0, 0, -1);

    this.quadGeo = new THREE.PlaneGeometry(4.8, 4.8).rotateX(-Math.PI / 2);
    this.quadMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.rt.texture },
        uOpacity: { value: 0.42 },
        uDiscShadow: { value: 0.0 },
        uDiscOffset: { value: new THREE.Vector2(0.0, 0.0) },
        uBlurRadius: { value: 2.2 }
      },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      toneMapped: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uOpacity;
        uniform float uDiscShadow;
        uniform vec2 uDiscOffset;
        uniform float uBlurRadius;
        varying vec2 vUv;
        void main() {
          vec2 edge = smoothstep(vec2(0.0), vec2(0.08), vUv) * smoothstep(vec2(1.0), vec2(0.92), vUv);
          float borderMask = edge.x * edge.y;

          // 9-tap soft Gaussian blur for smooth shadow penumbra
          vec2 px = vec2(uBlurRadius / 192.0);
          float a = texture2D(uMap, vUv).a * 0.24;
          a += texture2D(uMap, vUv + vec2(px.x, 0.0)).a * 0.12;
          a += texture2D(uMap, vUv - vec2(px.x, 0.0)).a * 0.12;
          a += texture2D(uMap, vUv + vec2(0.0, px.y)).a * 0.12;
          a += texture2D(uMap, vUv - vec2(0.0, px.y)).a * 0.12;
          a += texture2D(uMap, vUv + vec2(px.x, px.y)).a * 0.07;
          a += texture2D(uMap, vUv + vec2(-px.x, px.y)).a * 0.07;
          a += texture2D(uMap, vUv + vec2(px.x, -px.y)).a * 0.07;
          a += texture2D(uMap, vUv + vec2(-px.x, -px.y)).a * 0.07;

          // Subtle rotor disc blur only when uDiscShadow > 0 (helicopters only)
          vec2 discUv = (vUv - 0.5) - uDiscOffset;
          float r = length(discUv) / 0.175;
          float discMask = (1.0 - smoothstep(0.62, 1.05, r)) * smoothstep(0.04, 0.18, r);
          float combined = max(a, discMask * uDiscShadow);

          gl_FragColor = vec4(0.03, 0.05, 0.09, combined * borderMask * uOpacity);
        }
      `
    });

    this.mesh = new THREE.Mesh(this.quadGeo, this.quadMat);
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }

  update(renderer, scene, targetRoot, heli, renderedGround, visualScale = 1.35) {
    if (!renderer || !targetRoot) return;

    const groundY = renderedGround ? renderedGround.y : terrainHeight(heli.x, heli.z);
    const meshAgl = Math.max(0, heli.y - groundY);
    const rn = renderedGround?.normal;
    const n = rn ? [rn.x, rn.y, rn.z] : terrainNormal(heli.x, heli.z);

    this._frameSkip = ((this._frameSkip || 0) + 1) % 2;
    if (this._frameSkip === 1 && this.mesh.visible) return;
    const panoSun = typeof window !== "undefined" ? window.__pigeonPanoSun : null;
    const maxAgl = panoSun?.isLowSun ? 16.0 : 6.5;
    if (meshAgl > maxAgl || n[1] < 0.85) {
      this.mesh.visible = false;
      return;
    }

    const extent = 2.4 * visualScale;
    this.orthoCam.left = -extent;
    this.orthoCam.right = extent;
    this.orthoCam.top = extent;
    this.orthoCam.bottom = -extent;
    this.orthoCam.updateProjectionMatrix();

    const sunShiftX = meshAgl * (panoSun ? panoSun.x : 0.25);
    const sunShiftZ = meshAgl * (panoSun ? panoSun.z : 0.32);
    this.orthoCam.position.set(
      targetRoot.position.x,
      targetRoot.position.y + 6.0,
      targetRoot.position.z
    );
    this.orthoCam.lookAt(targetRoot.position.x, targetRoot.position.y, targetRoot.position.z);

    const prevTarget = renderer.getRenderTarget();
    const prevBg = scene.background;
    const prevClearColor = renderer.getClearColor(new THREE.Color());
    const prevClearAlpha = renderer.getClearAlpha();

    let hasVisibleRotor = false;
    const hiddenObjs = [];
    scene.children.forEach((child) => {
      if (child !== targetRoot && child.visible) {
        child.visible = false;
        hiddenObjs.push(child);
      }
    });
    targetRoot.traverse((obj) => {
      if (obj.isMesh && isHierarchyVisible(obj, targetRoot) && obj.material && !Array.isArray(obj.material) && obj.material.transparent && obj.material.opacity < 0.25) {
        if (obj.geometry?.type === 'CylinderGeometry' && obj.geometry?.parameters?.radiusTop > 0.5) {
          hasVisibleRotor = true;
        }
        obj.visible = false;
        hiddenObjs.push(obj);
      }
    });

    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, this.orthoCam);

    scene.background = prevBg;
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    hiddenObjs.forEach((obj) => { obj.visible = true; });
    renderer.setRenderTarget(prevTarget);

    this.mesh.visible = true;
    NORM_VEC.set(n[0], n[1], n[2]);
    this.mesh.position.set(
      heli.x + sunShiftX + n[0] * 0.05,
      groundY + n[1] * 0.05,
      heli.z + sunShiftZ + n[2] * 0.05
    );
    this.mesh.quaternion.setFromUnitVectors(UP_VEC, NORM_VEC);


    const rpmBlur = hasVisibleRotor ? Math.max(0, Math.min(1, (heli.rpm - 350) / 1400)) : 0;
    const mastVert = Math.abs(heli.mastWorld ? heli.mastWorld[1] : 1.0);
    this.quadMat.uniforms.uDiscShadow.value = rpmBlur * mastVert * 0.20;
    // Soften penumbra slightly as altitude above ground increases
    this.quadMat.uniforms.uBlurRadius.value = 1.9 + Math.min(2.2, meshAgl * 0.35);

    const fade = Math.max(0, 1 - meshAgl / maxAgl) * Math.min(1, (n[1] - 0.85) / 0.12);
    const spread = 1.0 + meshAgl * 0.03;
    const elong = panoSun?.elongation || 1.0;
    const sxScale = 1.0 + Math.abs(panoSun?.x || 0) * 0.45;
    const szScale = 1.0 + Math.abs(panoSun?.z || 0) * 0.45;
    this.mesh.scale.set(visualScale * spread * sxScale, 1, visualScale * spread * szScale * Math.min(1.8, elong * 0.65));
    this.quadMat.uniforms.uOpacity.value = 0.42 * fade;
  }
}
