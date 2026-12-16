import * as THREE from 'three';
import { terrainHeight, terrainNormal } from '../core/math.js';

const UP_VEC = new THREE.Vector3(0, 1, 0);
const NORM_VEC = new THREE.Vector3();

export class FlockShadows {
  constructor(scene) {
    this.rt = new THREE.WebGLRenderTarget(256, 256, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true
    });

    this.orthoCam = new THREE.OrthographicCamera(-12, 12, 12, -12, 0.1, 40);
    this.orthoCam.up.set(0, 0, -1);

    this.quadGeo = new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2);
    this.quadMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.rt.texture },
        uOpacity: { value: 0.42 },
        uBlurRadius: { value: 1.6 }
      },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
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
        uniform float uBlurRadius;
        varying vec2 vUv;
        void main() {
          vec2 edge = smoothstep(vec2(0.0), vec2(0.06), vUv) * smoothstep(vec2(1.0), vec2(0.94), vUv);
          float borderMask = edge.x * edge.y;

          vec2 px = vec2(uBlurRadius / 256.0);
          float a = texture2D(uMap, vUv).a * 0.28;
          a += texture2D(uMap, vUv + vec2(px.x, 0.0)).a * 0.12;
          a += texture2D(uMap, vUv - vec2(px.x, 0.0)).a * 0.12;
          a += texture2D(uMap, vUv + vec2(0.0, px.y)).a * 0.12;
          a += texture2D(uMap, vUv - vec2(0.0, px.y)).a * 0.12;
          a += texture2D(uMap, vUv + vec2(px.x, px.y)).a * 0.06;
          a += texture2D(uMap, vUv + vec2(-px.x, px.y)).a * 0.06;
          a += texture2D(uMap, vUv + vec2(px.x, -px.y)).a * 0.06;
          a += texture2D(uMap, vUv + vec2(-px.x, -px.y)).a * 0.06;

          gl_FragColor = vec4(0.03, 0.05, 0.09, a * borderMask * uOpacity);
        }
      `
    });

    this.mesh = new THREE.Mesh(this.quadGeo, this.quadMat);
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  hide() {
    this.mesh.visible = false;
  }

  update(renderer, scene, companionRoot, heli, renderedGround, visualScale = 1.35) {
    if (!renderer || !companionRoot || !companionRoot.visible) {
      this.mesh.visible = false;
      return;
    }

    const groundY = renderedGround ? renderedGround.y : terrainHeight(heli.x, heli.z);
    const meshAgl = Math.max(0, heli.y - groundY);
    const rn = renderedGround?.normal;
    const n = rn ? [rn.x, rn.y, rn.z] : terrainNormal(heli.x, heli.z);

    if (meshAgl > 8.5 || n[1] < 0.82) {
      this.mesh.visible = false;
      return;
    }

    const halfSpan = 10.5 * Math.max(1.0, visualScale * 0.82);
    this.orthoCam.left = -halfSpan;
    this.orthoCam.right = halfSpan;
    this.orthoCam.top = halfSpan;
    this.orthoCam.bottom = -halfSpan;
    this.orthoCam.updateProjectionMatrix();

    const sunShiftX = meshAgl * 0.25;
    const sunShiftZ = meshAgl * 0.32;
    this.orthoCam.position.set(heli.x, heli.y + 14.0, heli.z);
    this.orthoCam.lookAt(heli.x, heli.y, heli.z);

    const prevTarget = renderer.getRenderTarget();
    const prevBg = scene.background;
    const prevFog = scene.fog;
    const prevClearColor = renderer.getClearColor(new THREE.Color());
    const prevClearAlpha = renderer.getClearAlpha();

    const hiddenSiblings = [];
    scene.children.forEach((child) => {
      if (child !== companionRoot && child.visible) {
        child.visible = false;
        hiddenSiblings.push(child);
      }
    });

    scene.background = null;
    scene.fog = null;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, this.orthoCam);

    scene.background = prevBg;
    scene.fog = prevFog;
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    hiddenSiblings.forEach((child) => { child.visible = true; });
    renderer.setRenderTarget(prevTarget);

    this.mesh.visible = true;
    NORM_VEC.set(n[0], n[1], n[2]);
    this.mesh.position.set(
      heli.x + sunShiftX + n[0] * 0.045,
      groundY + n[1] * 0.045,
      heli.z + sunShiftZ + n[2] * 0.045
    );
    this.mesh.quaternion.setFromUnitVectors(UP_VEC, NORM_VEC);

    const scaleRatio = halfSpan / 12.0;
    this.mesh.scale.set(scaleRatio, 1, scaleRatio);
    this.quadMat.uniforms.uBlurRadius.value = 1.4 + Math.min(2.0, meshAgl * 0.30);

    const fade = Math.max(0, 1 - meshAgl / 8.5) * Math.min(1, (n[1] - 0.82) / 0.14);
    this.quadMat.uniforms.uOpacity.value = 0.40 * fade;
  }
}
