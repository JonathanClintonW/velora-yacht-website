/**
 * Sky and ocean shaders.
 *
 * The sky is a photographic HDRI (see scripts/assets/skies.mjs) decoded in the
 * shader to linear radiance. One set of sky uniforms is shared by the sky dome,
 * the ocean (which reflects the same sky) and the terrain haze, so the horizon,
 * its reflection and the aerial perspective on the mountains always agree.
 *
 * The ocean combines Gerstner waves (waves.ts) with spectral ripple normals,
 * Schlick Fresnel, a GGX sun-glint lobe, upwelling body colour lit by the sky
 * and sun, crest subsurface scattering, shallow-water colour from satellite
 * imagery near coasts, crest/hull foam, a Kelvin wake and exponential haze.
 */
import * as THREE from 'three';
import { MAX_WAVES } from './waves';

export interface SkyUniforms {
  [name: string]: THREE.IUniform;
  uSky: THREE.IUniform<THREE.Texture | null>;
  uSkyReady: THREE.IUniform<number>;
  uSkyRotation: THREE.IUniform<number>;
  uSkyIntensity: THREE.IUniform<number>;
  uZenith: THREE.IUniform<THREE.Color>;
  uHorizon: THREE.IUniform<THREE.Color>;
  uGround: THREE.IUniform<THREE.Color>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uFogColor: THREE.IUniform<THREE.Color>;
  uFogDensity: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
}

export function createSkyUniforms(): SkyUniforms {
  return {
    uSky: { value: null },
    uSkyReady: { value: 0 },
    uSkyRotation: { value: 0 },
    uSkyIntensity: { value: 1 },
    uZenith: { value: new THREE.Color(0.2, 0.3, 0.5) },
    uHorizon: { value: new THREE.Color(0.6, 0.65, 0.7) },
    uGround: { value: new THREE.Color(0.02, 0.03, 0.04) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 1, 1) },
    uFogColor: { value: new THREE.Color(0.6, 0.65, 0.7) },
    uFogDensity: { value: 0.0001 },
    uTime: { value: 0 },
  };
}

const NOISE = /* glsl */ `
float vHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  float a = vHash(i), b = vHash(i + vec2(1.0, 0.0)), c = vHash(i + vec2(0.0, 1.0)), d = vHash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float vFbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vNoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}`;

/** Sky radiance for a world direction (fragment shaders only: uses derivatives). */
export const SKY_GLSL = /* glsl */ `
uniform sampler2D uSky;
uniform float uSkyReady;
uniform float uSkyRotation;
uniform float uSkyIntensity;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;
vec3 skyRadianceBlur(vec3 d, float blur) {
  float h = d.y;
  vec3 col;
  if (uSkyReady > 0.5) {
    float u = (atan(d.z, d.x) - uSkyRotation) / 6.2831853 + 0.5;
    u = fract(u);
    float v = asin(clamp(h, 0.0, 1.0)) / 1.5707963;
    // Pick the gradient without the azimuth wrap so the seam never shows a mip jump.
    vec2 uv = vec2(u, v);
    vec2 uvAlt = vec2(fract(u + 0.5), v);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    vec2 dxA = dFdx(uvAlt), dyA = dFdy(uvAlt);
    if (abs(dx.x) + abs(dy.x) > abs(dxA.x) + abs(dyA.x)) { dx = dxA; dy = dyA; }
    vec3 s = textureGrad(uSky, uv, dx * blur, dy * blur).rgb;
    vec3 e = pow(s, vec3(2.2));
    col = e / max(vec3(1.0) - e, vec3(0.009)) * uSkyIntensity;
  } else {
    col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5));
  }
  if (h < 0.0) col = mix(uHorizon, uGround, clamp(-h * 6.0, 0.0, 1.0));
  return col;
}
vec3 skyRadiance(vec3 d) { return skyRadianceBlur(d, 1.0); }
// Aerial perspective: exponential extinction, thinner with altitude (scale height ~1.2 km).
// The haze takes the colour of the sky just above the horizon in the same
// direction (heavily blurred), so distant land never outshines the sky behind it.
vec3 hazeColor(vec3 dir) {
  if (uSkyReady < 0.5) return uFogColor;
  float u = fract((atan(dir.z, dir.x) - uSkyRotation) / 6.2831853 + 0.5);
  vec3 e = pow(textureLod(uSky, vec2(u, 0.045), 5.0).rgb, vec3(2.2));
  vec3 directional = e / max(vec3(1.0) - e, vec3(0.009)) * uSkyIntensity;
  return mix(uFogColor, directional, 0.75);
}
vec3 applyHaze(vec3 col, float dist, float height, vec3 dir) {
  float h = max(height, 0.0) / 1200.0;
  float density = h > 0.01 ? (1.0 - exp(-h)) / h : 1.0;
  float f = 1.0 - exp(-uFogDensity * dist * density);
  return mix(col, hazeColor(dir), clamp(f, 0.0, 1.0));
}`;

export function createSkyMaterial(uniforms: SkyUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'velora-sky',
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        gl_FragColor = vec4(skyRadiance(d), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function createOceanMaterial(sky: SkyUniforms, normalMap: THREE.Texture): THREE.ShaderMaterial {
  const waves: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_WAVES; i++) waves.push(new THREE.Vector4(1, 0, 0, 10));
  return new THREE.ShaderMaterial({
    name: 'velora-ocean',
    uniforms: {
      ...sky,
      uWaves: { value: waves },
      uWaveCount: { value: 4 },
      uSunIntensity: { value: 3 },
      uSkyIrradiance: { value: new THREE.Color(0.4, 0.45, 0.5) },
      uDeep: { value: new THREE.Color('#06314a') },
      uScatter: { value: new THREE.Color('#1f7d8c') },
      uNormalMap: { value: normalMap },
      uNormalScale: { value: 0.35 },
      uWind: { value: 0.3 },
      uOffset: { value: new THREE.Vector2() },
      uHull: { value: new THREE.Vector4(0, 10, 3, 1) },
      uYacht: { value: new THREE.Vector3(0, 0, 0) },
      uWake: { value: 0 },
      uNightGlow: { value: 0 },
      uClarity: { value: 0.5 },
      uReflection: { value: null },
      uReflectionOn: { value: 0 },
      uTextureMatrix: { value: new THREE.Matrix4() },
      uMaxAmp: { value: 1 },
      uTerrainMap: { value: null },
      uTerrainOn: { value: 0 },
      uTerrainSize: { value: 20000 },
      uTerrainRot: { value: new THREE.Vector2(1, 0) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec4 uWaves[${MAX_WAVES}];
      uniform int uWaveCount;
      uniform vec2 uOffset;
      uniform mat4 uTextureMatrix;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec4 vReflect;
      varying float vCrest;
      varying float vFold;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec2 xz = world.xz + uOffset;
        float dist = length(world.xz - cameraPosition.xz);
        float atten = 1.0 - smoothstep(700.0, 3200.0, dist);
        vec3 disp = vec3(0.0);
        vec3 n = vec3(0.0, 1.0, 0.0);
        float crest = 0.0;
        float jac = 1.0;
        for (int i = 0; i < ${MAX_WAVES}; i++) {
          if (i >= uWaveCount) break;
          vec4 w = uWaves[i];
          float k = 6.28318 / w.w;
          float c = sqrt(9.81 / k);
          float a = w.z / k;
          float f = k * (dot(w.xy, xz) - c * uTime);
          float cf = cos(f);
          float sf = sin(f);
          disp += vec3(w.x * a * cf, a * sf, w.y * a * cf);
          n -= vec3(w.x * w.z * cf, w.z * sf, w.y * w.z * cf);
          crest += w.z * sf;
          // Horizontal compression: the Jacobian drops where crests sharpen (whitecaps).
          jac -= w.z * sf;
        }
        world.xyz += disp * atten;
        vWorld = world.xyz;
        vNormal = normalize(mix(vec3(0.0, 1.0, 0.0), n, atten));
        vCrest = crest * atten;
        vFold = mix(1.0, jac, atten);
        // Project the undisplaced surface point: the mirror camera reflects
        // about y = 0, and displaced crests near a low camera would otherwise
        // map outside the reflection texture. Waves distort it via normals.
        vReflect = uTextureMatrix * vec4(world.x, 0.0, world.z, 1.0);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      ${NOISE}
      uniform float uSunIntensity;
      uniform vec3 uSkyIrradiance;
      uniform vec3 uDeep;
      uniform vec3 uScatter;
      uniform sampler2D uNormalMap;
      uniform float uNormalScale;
      uniform float uWind;
      uniform vec2 uOffset;
      uniform vec4 uHull;
      uniform vec3 uYacht;
      uniform float uWake;
      uniform float uNightGlow;
      uniform float uClarity;
      uniform sampler2D uReflection;
      uniform float uReflectionOn;
      uniform float uMaxAmp;
      uniform sampler2D uTerrainMap;
      uniform float uTerrainOn;
      uniform float uTerrainSize;
      uniform vec2 uTerrainRot;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec4 vReflect;
      varying float vCrest;
      varying float vFold;

      float ggx(float nh, float a) {
        float a2 = a * a;
        float d = nh * nh * (a2 - 1.0) + 1.0;
        return a2 / (3.14159 * d * d);
      }

      void main() {
        float dist = length(vWorld - cameraPosition);
        vec2 p = vWorld.xz + uOffset;

        // Three ripple layers at unrelated scales, rotations and drift speeds hide tiling.
        float detail = 1.0 - smoothstep(80.0, 1400.0, dist);
        mat2 r1 = mat2(0.866, 0.5, -0.5, 0.866);
        mat2 r2 = mat2(0.342, -0.94, 0.94, 0.342);
        vec3 n1 = texture2D(uNormalMap, p * 0.019 + uTime * vec2(0.008, 0.004)).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(uNormalMap, r1 * p * 0.061 - uTime * vec2(0.012, 0.007)).xyz * 2.0 - 1.0;
        vec3 n3 = texture2D(uNormalMap, r2 * p * 0.17 + uTime * vec2(-0.02, 0.015)).xyz * 2.0 - 1.0;
        vec2 slope = n1.xy + n2.xy * 0.7 + n3.xy * 0.45 * detail;
        slope *= uNormalScale * (0.4 + 0.6 * detail);
        vec3 n = normalize(vNormal + vec3(slope.x, 0.0, slope.y));

        vec3 V = normalize(cameraPosition - vWorld);
        vec3 R = reflect(-V, n);
        R.y = abs(R.y) + 0.002;
        float ndv = max(dot(n, V), 0.0);
        float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);

        // Ripples smaller than a pixel blur the reflected sky (wider with distance).
        vec3 refl = skyRadianceBlur(normalize(R), 6.0 + dist * 0.01);
        if (uReflectionOn > 0.5) {
          // Wave and ripple slopes break the mirror image up, as on a real sea:
          // a strong normal offset plus a small four-tap spread along the slope.
          vec2 ruv = vReflect.xy / vReflect.w + n.xz * 0.085;
          vec2 spread = vec2(n.z, -n.x) * 0.012 + n.xz * 0.012;
          vec4 planar = (texture2D(uReflection, clamp(ruv + spread, 0.001, 0.999))
            + texture2D(uReflection, clamp(ruv - spread, 0.001, 0.999))
            + texture2D(uReflection, clamp(ruv + spread.yx * 1.7, 0.001, 0.999))
            + texture2D(uReflection, clamp(ruv - spread.yx * 1.7, 0.001, 0.999))) * 0.25;
          // Fade out near the texture edges instead of smearing clamped texels.
          vec2 edge = smoothstep(vec2(0.0), vec2(0.04), ruv) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - ruv);
          refl = mix(refl, planar.rgb, planar.a * 0.78 * edge.x * edge.y);
        }

        // Sun glint: GGX lobe whose roughness grows with distance (unresolved ripples).
        vec3 H = normalize(uSunDir + V);
        float nh = max(dot(n, H), 0.0);
        float rough = mix(0.035, 0.12, smoothstep(30.0, 2500.0, dist)) + uWind * 0.03;
        float sunUp = smoothstep(-0.03, 0.06, uSunDir.y);
        float FH = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
        vec3 glint = uSunColor * uSunIntensity * ggx(nh, rough) * FH * 0.25 * sunUp;

        // Upwelling light from the water body: sky and sun light scattered back up.
        float sunLit = max(uSunDir.y, 0.0) * uSunIntensity;
        vec3 ambient = uSkyIrradiance + uSunColor * sunLit * 0.35;
        float height = clamp(vWorld.y / max(uMaxAmp, 0.05) * 0.5 + 0.5, 0.0, 1.0);
        vec3 body = uDeep * ambient;
        // Thin crests glow when backlit by the sun (subsurface scattering).
        float sss = pow(max(dot(V, -uSunDir), 0.0), 4.0) * pow(height, 2.0) * sunUp;
        body += uScatter * (ambient * (0.25 + uClarity * 0.35) * pow(height, 1.5) + uSunColor * uSunIntensity * sss * 0.35);

        // Shallows: satellite colour near coasts (lagoons, sandy bays).
        if (uTerrainOn > 0.5) {
          vec2 tp = vec2(p.x * uTerrainRot.x + p.y * uTerrainRot.y, -p.x * uTerrainRot.y + p.y * uTerrainRot.x);
          vec2 tuv = tp / uTerrainSize + 0.5;
          if (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) {
            vec3 sat = texture2D(uTerrainMap, vec2(tuv.x, 1.0 - tuv.y)).rgb;
            float lum = dot(sat, vec3(0.2126, 0.7152, 0.0722));
            // Deep sea in the imagery is dark navy (lum ~0.02); lagoons and sandy shallows are far brighter.
            float shallow = smoothstep(0.045, 0.16, lum) * smoothstep(0.7, 0.45, lum);
            body = mix(body, sat * ambient * 0.55, shallow * 0.85);
          }
        }

        vec3 col = mix(body, refl, F) + glint;

        // Whitecaps where the surface folds, broken up by noise.
        float foamNoise = vFbm(p * 0.9 + uTime * 0.15);
        float fold = smoothstep(0.62, 0.18, vFold);
        float crestFoam = clamp(fold * (0.4 + foamNoise) - 0.15, 0.0, 1.0) * smoothstep(0.1, 0.5, uMaxAmp);

        // Hull-relative coordinates for foam, wake and underwater lights.
        float cy = cos(uYacht.z), sy = sin(uYacht.z);
        vec2 rel = vWorld.xz - uYacht.xy;
        vec2 lp = vec2(rel.x * cy + rel.y * sy, -rel.x * sy + rel.y * cy);
        vec2 e = vec2((lp.x - uHull.x) / uHull.y, lp.y / uHull.z);
        float ed = length(e);
        float hullFoam = (1.0 - smoothstep(1.0, 1.08 + uWake * 0.25, ed)) * step(0.985, ed) * (0.25 + 0.75 * foamNoise) * uHull.w * (0.35 + uWake);
        float stern = uHull.x - uHull.y;
        float behind = max(stern - lp.x, 0.0);
        float spread = behind * 0.36 + uHull.z;
        float edge = abs(abs(lp.y) - spread);
        float kelvin = (1.0 - smoothstep(0.0, 1.2 + behind * 0.04, edge)) * step(0.0, behind) * exp(-behind / (uHull.y * 12.0));
        float wash = exp(-abs(lp.y) / (uHull.z * (0.8 + behind * 0.02))) * step(0.0, behind) * exp(-behind / (uHull.y * 5.0));
        float bowSpray = (1.0 - smoothstep(0.0, 0.25, abs(ed - 1.02))) * smoothstep(0.3, 0.9, (lp.x - uHull.x) / uHull.y);
        float wake = (kelvin * 0.85 + wash * (0.7 + 0.3 * foamNoise) + bowSpray * 0.8) * uWake;
        float foam = clamp(max(crestFoam, hullFoam) + wake * smoothstep(0.2, 0.7, foamNoise + 0.3), 0.0, 1.0);
        vec3 foamColor = vec3(0.82, 0.86, 0.88) * (uSkyIrradiance * 1.4 + uSunColor * sunLit * 0.6);
        col = mix(col, foamColor, foam * 0.9);

        // Underwater hull lights at night.
        float glow = exp(-max(ed - 1.0, 0.0) * 5.0) * smoothstep(0.92, 1.0, ed) * uNightGlow;
        col += vec3(0.1, 0.75, 0.95) * glow * 1.4;

        col = applyHaze(col, dist, 0.0, -V);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Builds a dense-at-centre ocean grid of the given radius. */
export function createOceanGeometry(radius: number, segments: number): THREE.BufferGeometry {
  const n = Math.max(16, segments);
  const positions: number[] = [];
  const index: number[] = [];
  // Cells grow quadratically away from the yacht, but a linear term keeps the
  // centre cells from collapsing: rows of sub-centimetre cells along the axes
  // sample the waves far more densely than their neighbours and show up as
  // seams running to the horizon.
  const minCell = 0.5;
  const linear = Math.min(0.5, (minCell * (n / 2)) / radius);
  const map = (t: number) => Math.sign(t) * (linear * Math.abs(t) + (1 - linear) * Math.pow(Math.abs(t), 2.4)) * radius;
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      positions.push(map((i / n) * 2 - 1), 0, map((j / n) * 2 - 1));
    }
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i;
      const b = a + 1;
      const c = a + (n + 1);
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}
