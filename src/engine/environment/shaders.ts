/**
 * Sky and ocean shaders.
 *
 * The sky is a photographic HDRI (see scripts/assets/skies.mjs) decoded in the
 * shader to linear radiance. One set of sky uniforms is shared by the sky dome,
 * the ocean (which reflects the same sky) and the terrain haze, so the horizon,
 * its reflection and the aerial perspective on the mountains always agree.
 *
 * The ocean combines Gerstner waves (waves.ts) shaded per pixel with
 * footprint filtering (unresolved slopes become roughness), small-scale ripple
 * normals, Schlick Fresnel, a GGX sun glint, upwelling body colour lit by the
 * sky and sun, crest forward scattering, shallow-water colour from satellite
 * imagery near coasts, whitecaps, hull-contact foam, a Kelvin wake and
 * exponential haze. A hull mask (hullMask.ts) keeps the sea out of the yacht.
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


/** Uniforms of the hull water-exclusion mask (see hullMask.ts). */
export interface HullMaskUniforms {
  [name: string]: THREE.IUniform;
  uHullMask: THREE.IUniform<THREE.Texture | null>;
  /** World → hull-local transform (inverse of the yacht's world matrix). */
  uHullMatrix: THREE.IUniform<THREE.Matrix4>;
  /** x0, 1 / (x1 − x0), y0, 1 / (y1 − y0) of the mask texture. */
  uHullRange: THREE.IUniform<THREE.Vector4>;
  /** Tolerance for the faceted hull mesh lying inside the true hull curve (m). */
  uHullMargin: THREE.IUniform<number>;
  uHullMaskOn: THREE.IUniform<number>;
}

export function createHullMaskUniforms(): HullMaskUniforms {
  return {
    uHullMask: { value: null },
    uHullMatrix: { value: new THREE.Matrix4() },
    uHullRange: { value: new THREE.Vector4(0, 1, 0, 1) },
    uHullMargin: { value: 0.04 },
    uHullMaskOn: { value: 0 },
  };
}

/**
 * Water appearance shared by the ocean and by views into the sea from inside
 * the yacht (underwater windows), so both always agree with the time of day.
 */
export const WATER_UNIFORMS = {
  uWaterDeep: { value: new THREE.Color('#06314a') },
  uWaterScatter: { value: new THREE.Color('#1f7d8c') },
  uWaterIrradiance: { value: new THREE.Color(0.4, 0.45, 0.5) },
  uWaterSunColor: { value: new THREE.Color(1, 1, 1) },
  uWaterSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uWaterSunIntensity: { value: 3 },
  uWaterClarity: { value: 0.5 },
};

export function createOceanMaterial(sky: SkyUniforms, normalMap: THREE.Texture, mask: HullMaskUniforms): THREE.ShaderMaterial {
  const waves: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_WAVES; i++) waves.push(new THREE.Vector4(1, 0, 0, 10));
  return new THREE.ShaderMaterial({
    name: 'velora-ocean',
    // Double-sided: a crest rising over a hull window is seen from below.
    side: THREE.DoubleSide,
    uniforms: {
      ...sky,
      ...mask,
      uWaves: { value: waves },
      uPhase: { value: new Array<number>(MAX_WAVES).fill(0) },
      uWaveCount: { value: 4 },
      uSunIntensity: { value: 3 },
      uSkyIrradiance: { value: new THREE.Color(0.4, 0.45, 0.5) },
      uDeep: { value: new THREE.Color('#06314a') },
      uScatter: { value: new THREE.Color('#1f7d8c') },
      uNormalMap: { value: normalMap },
      uNormalScale: { value: 0.35 },
      uWind: { value: 0.3 },
      uOffset: { value: new THREE.Vector2() },
      uHull: { value: new THREE.Vector4(0, 10, 3, 0) },
      uYacht: { value: new THREE.Vector3(0, 0, 0) },
      uWake: { value: 0 },
      uNightGlow: { value: 0 },
      uClarity: { value: 0.5 },
      uReflection: { value: null },
      uReflectionOn: { value: 0 },
      uTextureMatrix: { value: new THREE.Matrix4() },
      uMaxAmp: { value: 1 },
      uDetailDistance: { value: 5000 },
      uTerrainMap: { value: null },
      uTerrainOn: { value: 0 },
      uTerrainSize: { value: 20000 },
      uTerrainRot: { value: new THREE.Vector2(1, 0) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec4 uWaves[${MAX_WAVES}];
      uniform float uPhase[${MAX_WAVES}];
      uniform int uWaveCount;
      uniform vec2 uOffset;
      uniform mat4 uTextureMatrix;
      uniform float uDetailDistance;
      attribute float cell;
      varying vec3 vWorld;
      varying vec2 vFlat;
      varying vec4 vReflect;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec2 xz = world.xz + uOffset;
        vec3 disp = vec3(0.0);
        for (int i = 0; i < ${MAX_WAVES}; i++) {
          if (i >= uWaveCount) break;
          vec4 w = uWaves[i];
          // The grid only carries waves spanning several of its cells; shorter
          // waves are shaded per pixel instead of being undersampled (which
          // would alias into false long waves far from the yacht).
          float keep = smoothstep(2.5, 5.0, w.w / cell);
          if (keep <= 0.0) continue;
          float k = 6.2831853 / w.w;
          float c = sqrt(9.81 / k);
          float a = w.z / k;
          float f = k * (dot(w.xy, xz) - c * uTime) + uPhase[i];
          float cf = cos(f);
          disp += vec3(w.x * a * cf, a * sin(f), w.y * a * cf) * keep;
        }
        float dist = length(world.xz - cameraPosition.xz);
        world.xyz += disp * (1.0 - smoothstep(uDetailDistance * 0.5, uDetailDistance, dist));
        vWorld = world.xyz;
        vFlat = xz;
        // Project the undisplaced surface point: the mirror camera reflects
        // about y = 0, and displaced crests near a low camera would otherwise
        // map outside the reflection texture. Waves distort it via normals.
        vReflect = uTextureMatrix * vec4(world.x, 0.0, world.z, 1.0);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      ${NOISE}
      uniform vec4 uWaves[${MAX_WAVES}];
      uniform float uPhase[${MAX_WAVES}];
      uniform int uWaveCount;
      uniform float uSunIntensity;
      uniform vec3 uSkyIrradiance;
      uniform vec3 uDeep;
      uniform vec3 uScatter;
      uniform sampler2D uNormalMap;
      uniform float uNormalScale;
      uniform float uWind;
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
      uniform sampler2D uHullMask;
      uniform mat4 uHullMatrix;
      uniform vec4 uHullRange;
      uniform float uHullMargin;
      uniform float uHullMaskOn;
      varying vec3 vWorld;
      varying vec2 vFlat;
      varying vec4 vReflect;

      float D_GGX(float nh, float a) {
        float a2 = a * a;
        float d = nh * nh * (a2 - 1.0) + 1.0;
        return a2 / (3.14159265 * d * d);
      }
      float G_Smith(float nl, float nv, float a) {
        float k = a * 0.5;
        return (nl / (nl * (1.0 - k) + k)) * (nv / (nv * (1.0 - k) + k));
      }
      // One octave of tileable ripple normals: slope (xy) and its filtered weight.
      vec2 ripple(vec2 p, float period, mat2 rot, vec2 drift, float fp, inout float lost) {
        float w = smoothstep(0.45, 0.08, fp / period);
        lost += (1.0 - w * w) * 0.5;
        vec2 s = texture2D(uNormalMap, rot * p / period + drift * uTime).xy * 2.0 - 1.0;
        return s * w;
      }

      void main() {
        // ---- Hull exclusion: the sea never appears inside the yacht. ----------
        float hullDist = 1000.0;
        if (uHullMaskOn > 0.5) {
          vec3 hl = (uHullMatrix * vec4(vWorld, 1.0)).xyz;
          vec2 muv = vec2((hl.x - uHullRange.x) * uHullRange.y, (hl.y - uHullRange.z) * uHullRange.w);
          if (muv.x > 0.0 && muv.x < 1.0 && muv.y > 0.0 && muv.y < 1.0) {
            hullDist = abs(hl.z) - texture2D(uHullMask, muv).r;
            if (hullDist < -uHullMargin) discard;
          }
        }

        float dist = length(vWorld - cameraPosition);
        float sunLit = max(uSunDir.y, 0.0) * uSunIntensity;
        vec3 Ed = uSkyIrradiance + uSunColor * sunLit * 0.45;

        if (!gl_FrontFacing) {
          // The surface seen from below: through a hull window when a crest
          // rises above it. Snell's window shows the sky; outside it the surface
          // mirrors the water. Both are veiled by the water in between.
          vec3 ray = normalize(vWorld - cameraPosition);
          float window = smoothstep(0.62, 0.72, ray.y);
          vec3 water = (uScatter * 1.2 + uDeep * 0.8) * Ed;
          vec3 surf = mix(water * 0.7, uSkyIrradiance * 1.3 + uSunColor * sunLit * 0.12, window);
          vec3 sig = vec3(0.42, 0.075, 0.05) * mix(1.7, 0.75, uClarity);
          vec3 tr = exp(-sig * min(dist, 40.0));
          gl_FragColor = vec4(surf * tr + water * (1.0 - tr), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }

        vec2 p = vFlat;
        // World size of one pixel: waves shorter than a few pixels cannot be
        // resolved, so their slopes move into the roughness instead (the broad,
        // soft glitter of a distant sea rather than aliasing sparkle).
        float fp = max(length(fwidth(vWorld.xz)), 1e-3);

        // ---- Analytic Gerstner normal and surface compression (all waves). -----
        vec3 gn = vec3(0.0, 1.0, 0.0);
        float jac = 1.0;
        float lost = 0.0;
        for (int i = 0; i < ${MAX_WAVES}; i++) {
          if (i >= uWaveCount) break;
          vec4 w = uWaves[i];
          float k = 6.2831853 / w.w;
          float c = sqrt(9.81 / k);
          float f = k * (dot(w.xy, p) - c * uTime) + uPhase[i];
          float filt = smoothstep(0.5, 0.1, fp / w.w);
          float q = w.z * filt;
          float cf = cos(f);
          float sf = sin(f);
          gn.x -= w.x * q * cf;
          gn.z -= w.y * q * cf;
          gn.y -= q * sf;
          jac -= q * sf;
          lost += 0.5 * w.z * w.z * (1.0 - filt * filt);
        }

        // ---- Capillary ripples: small scales only, domain-warped against tiling. --
        vec2 warp = vec2(vNoise(p * 0.011), vNoise(p * 0.011 + 7.31)) * 9.0;
        vec2 rp = p + warp;
        float rLost = 0.0;
        vec2 rs = ripple(rp, 7.3, mat2(0.866, 0.5, -0.5, 0.866), vec2(0.0045, 0.0027), fp, rLost) * 0.9;
        rs += ripple(rp, 2.9, mat2(0.342, -0.94, 0.94, 0.342), vec2(-0.011, 0.007), fp, rLost) * 0.65;
        rs += ripple(rp, 1.13, mat2(-0.643, 0.766, -0.766, -0.643), vec2(0.017, -0.012), fp, rLost) * 0.45;
        rs *= uNormalScale;
        lost += rLost * uNormalScale * uNormalScale * 0.35;
        vec3 N = normalize(gn + vec3(rs.x, 0.0, rs.y));

        vec3 V = normalize(cameraPosition - vWorld);
        // Micro-facets turned away from a grazing view would read as black specks.
        float nvRaw = dot(N, V);
        if (nvRaw < 0.03) N = normalize(N + V * (0.03 - nvRaw));
        float ndv = clamp(dot(N, V), 1e-3, 1.0);
        // Roughness: wind-driven capillaries plus the slope variance filtered out above.
        float alpha = clamp(sqrt(pow(0.03 + uWind * 0.045, 2.0) + 2.0 * lost), 0.025, 0.55);

        // ---- Reflection of the sky (and the yacht on Ultra). --------------------
        float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
        vec3 R = reflect(-V, N);
        R.y = max(R.y, 0.004);
        vec3 refl = skyRadianceBlur(normalize(R), 1.5 + alpha * 70.0);
        if (uReflectionOn > 0.5) {
          vec2 ruv = vReflect.xy / vReflect.w + N.xz * 0.06;
          // Unresolved ripples (rougher in the distance) blur the mirror image.
          vec2 spread = (vec2(N.z, -N.x) * 0.01 + N.xz * 0.01) * (1.0 + alpha * 14.0) + vec2(0.0, alpha * 0.02);
          vec4 planar = (texture2D(uReflection, clamp(ruv + spread, 0.001, 0.999))
            + texture2D(uReflection, clamp(ruv - spread, 0.001, 0.999))
            + texture2D(uReflection, clamp(ruv + spread.yx * 1.7, 0.001, 0.999))
            + texture2D(uReflection, clamp(ruv - spread.yx * 1.7, 0.001, 0.999))) * 0.25;
          vec2 edge = smoothstep(vec2(0.0), vec2(0.04), ruv) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - ruv);
          refl = mix(refl, planar.rgb, planar.a * 0.85 * edge.x * edge.y * (1.0 - smoothstep(0.06, 0.3, alpha) * 0.6));
        }

        // ---- Sun glint: microfacet specular with the filtered roughness. -------
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);
        float nl = max(dot(N, L), 0.0);
        float nh = max(dot(N, H), 0.0);
        float FH = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
        float sunUp = smoothstep(-0.03, 0.05, L.y);
        vec3 glint = uSunColor * uSunIntensity * D_GGX(nh, alpha) * FH * G_Smith(nl, ndv, alpha) / (4.0 * ndv) * sunUp;

        // ---- Light leaving the water body (absorption and scattering). --------
        float height = clamp(vWorld.y / max(uMaxAmp, 0.05) * 0.5 + 0.5, 0.0, 1.0);
        vec3 body = uDeep * Ed;
        body += uScatter * Ed * (0.06 + uClarity * 0.12) * pow(height, 2.0);
        // Thin crests glow when backlit by a low sun (forward scattering).
        float sss = pow(max(dot(V, -L), 0.0), 5.0) * smoothstep(0.5, 1.0, height) * sunUp;
        body += uScatter * uSunColor * uSunIntensity * sss * (0.08 + 0.12 * uClarity);

        // Shallows: satellite colour near coasts (lagoons, sandy bays).
        if (uTerrainOn > 0.5) {
          vec2 tp = vec2(p.x * uTerrainRot.x + p.y * uTerrainRot.y, -p.x * uTerrainRot.y + p.y * uTerrainRot.x);
          vec2 tuv = tp / uTerrainSize + 0.5;
          if (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) {
            vec3 sat = texture2D(uTerrainMap, vec2(tuv.x, 1.0 - tuv.y)).rgb;
            float lum = dot(sat, vec3(0.2126, 0.7152, 0.0722));
            // Deep sea in the imagery is dark navy (lum ~0.02); lagoons and sandy shallows are far brighter.
            float shallow = smoothstep(0.045, 0.16, lum) * smoothstep(0.7, 0.45, lum);
            body = mix(body, sat * Ed * 0.45, shallow * 0.8);
          }
        }

        vec3 col = body * (1.0 - F) + refl * F + glint;

        // ---- Foam. --------------------------------------------------------------
        float foamNoise = vFbm(p * 0.55 + uTime * vec2(0.05, 0.03));
        float foamFine = vFbm(p * 2.3 - uTime * vec2(0.08, 0.02));
        // Whitecaps where the surface folds, broken into streaks by noise.
        float fold = smoothstep(0.6, 0.12, jac);
        float crestFoam = clamp(fold * (0.25 + foamNoise * 1.1) - 0.3, 0.0, 1.0) * smoothstep(0.18, 0.6, uMaxAmp);

        // Hull contact: where the sea laps the hull it is broken into small,
        // patchy foam (more in a seaway or underway, barely any at anchor).
        float contact = 0.0;
        if (hullDist < 4.0) {
          float band = 0.08 + uMaxAmp * 0.18 + uWake * 1.4;
          float edge = 1.0 - smoothstep(0.0, band, max(hullDist, 0.0));
          contact = edge * edge * smoothstep(0.55, 0.9, foamFine * 0.8 + foamNoise * 0.5);
          contact *= clamp(uMaxAmp * 0.45 + uWake * 1.5, 0.0, 0.85);
        }

        // Wake (sailing): Kelvin arms and turbulent wash behind the stern.
        float cy = cos(uYacht.z), sy = sin(uYacht.z);
        vec2 rel = vWorld.xz - uYacht.xy;
        vec2 lp = vec2(rel.x * cy + rel.y * sy, -rel.x * sy + rel.y * cy);
        float stern = uHull.x - uHull.y;
        float behind = max(stern - lp.x, 0.0);
        float armSpread = behind * 0.36 + uHull.z;
        float arm = abs(abs(lp.y) - armSpread);
        float kelvin = (1.0 - smoothstep(0.0, 1.2 + behind * 0.04, arm)) * step(0.0, behind) * exp(-behind / (uHull.y * 12.0));
        float wash = exp(-abs(lp.y) / (uHull.z * (0.8 + behind * 0.02))) * step(0.0, behind) * exp(-behind / (uHull.y * 5.0));
        float bowWave = (1.0 - smoothstep(0.0, 1.5, max(hullDist, 0.0))) * smoothstep(0.2, 0.9, (lp.x - uHull.x) / uHull.y);
        float wake = (kelvin * 0.8 + wash * (0.7 + 0.3 * foamNoise) + bowWave * 0.9) * uWake * uHull.w;

        float foam = clamp(max(crestFoam, contact) + wake * smoothstep(0.25, 0.75, foamNoise + 0.25), 0.0, 1.0);
        // Foam is a rough white scatterer lit by the sky and sun.
        vec3 foamColor = vec3(0.86, 0.9, 0.92) * (uSkyIrradiance * 1.25 + uSunColor * sunLit * 0.55);
        col = mix(col, foamColor, foam * 0.85);

        // Underwater hull lights at night glow through the water around the hull.
        float glow = exp(-max(hullDist, 0.0) * 0.45) * uNightGlow * step(hullDist, 30.0);
        col += vec3(0.06, 0.45, 0.6) * glow * 0.4;

        col = applyHaze(col, dist, 0.0, -V);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * Builds a dense-at-centre ocean grid of the given radius. Each vertex carries
 * its local cell size, so the vertex shader only displaces waves the grid can
 * represent there.
 */
export function createOceanGeometry(radius: number, segments: number): THREE.BufferGeometry {
  const n = Math.max(16, segments);
  const positions: number[] = [];
  const cells: number[] = [];
  const index: number[] = [];
  // Cells grow quadratically away from the yacht, but a linear term keeps the
  // centre cells from collapsing: rows of sub-centimetre cells along the axes
  // sample the waves far more densely than their neighbours and show up as
  // seams running to the horizon.
  const minCell = 0.5;
  const power = 2.4;
  const linear = Math.min(0.5, (minCell * (n / 2)) / radius);
  const map = (t: number) => Math.sign(t) * (linear * Math.abs(t) + (1 - linear) * Math.pow(Math.abs(t), power)) * radius;
  const spacing = (t: number) => (linear + (1 - linear) * power * Math.pow(Math.abs(t), power - 1)) * radius * (2 / n);
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1;
      const v = (j / n) * 2 - 1;
      positions.push(map(u), 0, map(v));
      cells.push(Math.max(spacing(u), spacing(v)));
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
  geo.setAttribute('cell', new THREE.Float32BufferAttribute(cells, 1));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}
