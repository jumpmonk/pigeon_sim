import * as THREE from 'three';

export function createOceanWaveMaterial() {
  const uniforms = {
    uMap: { value: null },
    uTint: { value: new THREE.Color(0xebeef2) },
    uWaveTime: { value: 0 },
    uWaveActive: { value: 0 },
    uAuroraActive: { value: 0 },
    uNightMode: { value: 0 }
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
      uniform float uAuroraActive;
      uniform float uNightMode;
      varying vec2 vUv;
      varying vec3 vLocalPos;
      void main() {
        vec4 texel = texture2D(uMap, vUv);
        vec3 col = texel.rgb * uTint;
        vec3 dir = normalize(vLocalPos);
        float elev = dir.y;
        vec2 hDir = normalize(dir.xz + vec2(1e-5));

        // 1. Ocean wave shimmer on Ingwe Beach Sunny
        if (uWaveActive > 0.5 && elev < 0.008 && elev > -0.15) {
          float waterBlue = smoothstep(-0.06, 0.05, col.b - col.r * 0.82);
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

        // 2. Aurora Borealis ribbons in the sky on Alps Field (strongest in Night/Spotlight, subtle shimmer in Dusk/Day)
        if (uAuroraActive > 0.5 && elev > 0.04) {
          float rawLum = dot(texel.rgb, vec3(0.299, 0.587, 0.114));
          float blueSky = smoothstep(0.02, 0.16, texel.b - texel.r * 0.72) * smoothstep(0.18, 0.36, rawLum);
          float skyMask = smoothstep(0.03, 0.16, elev) * smoothstep(0.96, 0.55, elev) * blueSky;
          float az = atan(dir.z, dir.x);
          float ribbon1 = sin(az * 3.0 + uWaveTime * 0.22 + sin(az * 7.0 - uWaveTime * 0.35) * 0.85 + elev * 4.5);
          float ribbon2 = sin(az * 5.0 - uWaveTime * 0.18 + cos(az * 11.0 + uWaveTime * 0.28) * 0.65 + elev * 7.2);
          float curtain = pow(max(0.0, ribbon1 * 0.6 + ribbon2 * 0.4), 2.4);
          float verticalRays = 0.58 + 0.42 * sin(az * 54.0 + uWaveTime * 1.65 + ribbon1 * 3.0);
          float baseElev = 0.16 + 0.06 * sin(az * 2.0 + uWaveTime * 0.15) + 0.03 * cos(az * 5.0 - uWaveTime * 0.22);
          float bottomEdge = smoothstep(baseElev - 0.03, baseElev + 0.035, elev);
          float topTail = exp(-max(0.0, elev - baseElev) / 0.24);
          float bandHeight = bottomEdge * topTail * 1.35;
          float intensity = curtain * verticalRays * bandHeight * skyMask * (uNightMode > 0.5 ? 0.52 : 0.12);
          vec3 emerald = vec3(0.12, 0.95, 0.52);
          vec3 violet = vec3(0.58, 0.22, 0.92);
          float altMix = smoothstep(0.26, 0.56, elev);
          col += mix(emerald, violet, altMix) * intensity;
        }

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `
  });
  return { mat, uniforms };
}
