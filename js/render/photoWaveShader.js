import * as THREE from 'three';

export function createOceanWaveMaterial() {
  const uniforms = {
    uMap: { value: null },
    uTint: { value: new THREE.Color(0xebeef2) },
    uWaveTime: { value: 0 },
    uWaveActive: { value: 0 }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      uniform float uWaveTime;
      uniform float uWaveActive;
      varying vec2 vUv;
      varying vec3 vLocalPos;
      void main() {
        vec4 texel = texture2D(uMap, vUv);
        vec3 col = texel.rgb * uTint;
        if (uWaveActive > 0.5) {
          vec3 dir = normalize(vLocalPos);
          float elev = dir.y;
          // Continuous 2D horizontal direction (eliminates any atan seam)
          vec2 hDir = normalize(dir.xz + vec2(1e-5));
          if (elev < 0.008 && elev > -0.15) {
            float waterBlue = smoothstep(-0.06, 0.05, col.b - col.r * 0.82);
            // Wide, soft Gaussian-like fade at both horizon and wet shoreline
            float hFade = smoothstep(0.008, -0.014, elev);
            float sFade = smoothstep(-0.15, -0.055, elev);
            float mask = waterBlue * hFade * hFade * sFade * sFade;
            if (mask > 0.005) {
              float depth = clamp(-elev / 0.15, 0.01, 1.0);
              float persp = 1.0 / (depth + 0.045);
              float lateral = dot(hDir, vec2(0.82, 0.57)) * 14.0 + dot(hDir, vec2(-0.57, 0.82)) * 9.0;
              float w1 = 0.5 + 0.5 * sin(persp * 1.9 + uWaveTime * 1.35 + sin(lateral + uWaveTime * 0.45) * 1.1);
              float w2 = 0.5 + 0.5 * sin(persp * 3.4 - uWaveTime * 0.95 + lateral * 1.7);
              float swell = w1 * 0.65 + w2 * 0.35;
              float softGlint = swell * swell * swell;
              float softFoam = smoothstep(0.45, 0.95, 0.5 + 0.5 * sin(persp * 1.15 + uWaveTime * 1.2 + sin(lateral * 0.7) * 1.2));
              col += (vec3(0.09, 0.13, 0.15) * softGlint + vec3(0.11, 0.13, 0.14) * softFoam * softFoam) * mask;
            }
          }
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `
  });
  return { mat, uniforms };
}
