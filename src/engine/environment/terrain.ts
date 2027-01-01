/**
 * Real-world terrain for the maritime locations.
 *
 * Heights (AWS Terrain Tiles) and colour (Sentinel-2 cloudless 2016) are
 * prepared by scripts/assets/terrain.mjs in two layers centred on the
 * anchorage: a far field covering the whole square and a near field (±4.5 km)
 * at about 23 m per height sample and 4–5 m per pixel of imagery.
 *
 * Geometry is two meshes sharing exact seams: an inner patch over the near
 * field at 25–62 m spacing (by tier) and an outer ring over the far field at
 * 125–250 m. The inner spacing divides the outer one and the inner boundary is
 * snapped onto the outer edges, so there are no cracks. Heights are sampled
 * bicubically, which keeps ridgelines smooth instead of faceted.
 *
 * Shading does not depend on the mesh density: per-pixel normals come from
 * normal maps computed from the elevation data, refined by erosion-like
 * detail that grows with slope. On High and Ultra the sun is ray-marched
 * through the height field, so ridges cast long shadows into the valleys at
 * golden hour. Steep faces get rock (strata, streaks, gullies) instead of
 * stretched top-down imagery, fully submerged cells are skipped, shorelines
 * are steepened below sea level, the square fades into the sea at its edges
 * and towns light up at night. Haze uses the same aerial-perspective model as
 * the ocean and the sky.
 */
import * as THREE from 'three';
import { assetUrl, terrainAsset } from '@/data/assets';
import type { QualityTier } from '../optimization/quality';
import type { SkyUniforms } from './shaders';

export interface TerrainBuild {
  mesh: THREE.Mesh;
  map: THREE.Texture;
  size: number;
  setNight: (on: boolean) => void;
  /** Rotation of the terrain about the vertical axis (radians), for lighting in local space. */
  setHeading: (radians: number) => void;
  dispose: () => void;
}

/** Mesh spacing and shading features per quality tier. */
export interface TerrainDetail {
  /** Outer ring spacing (m); divides both the near-field half size and the square's half size. */
  outer: number;
  /** Inner patch spacing (m); divides `outer`. */
  inner: number;
  shadows: boolean;
  detail: boolean;
  /** Half-resolution satellite imagery. */
  small: boolean;
}

export const TERRAIN_DETAIL: Record<QualityTier, TerrainDetail> = {
  low: { outer: 250, inner: 62.5, shadows: false, detail: false, small: true },
  medium: { outer: 125, inner: 62.5, shadows: false, detail: true, small: true },
  high: { outer: 125, inner: 31.25, shadows: true, detail: true, small: false },
  ultra: { outer: 125, inner: 25, shadows: true, detail: true, small: false },
};

const loader = new THREE.TextureLoader();

async function fetchHeights(path: string): Promise<Int16Array> {
  const res = await fetch(assetUrl(path));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return new Int16Array(await res.arrayBuffer());
}

async function loadMap(path: string): Promise<THREE.Texture> {
  const map = await loader.loadAsync(assetUrl(path));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Catmull-Rom weights. */
function cr(t: number): [number, number, number, number] {
  const t2 = t * t;
  const t3 = t2 * t;
  return [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2];
}

/** Bicubic height lookup in a square grid covering [-half, half]² (x east, z south), or null outside it. */
function sampler(heights: Int16Array, grid: number, half: number) {
  const at = (a: number, b: number) => heights[Math.min(grid - 1, Math.max(0, b)) * grid + Math.min(grid - 1, Math.max(0, a))]!;
  return (x: number, z: number): number | null => {
    const u = ((x + half) / (2 * half)) * (grid - 1);
    const v = ((z + half) / (2 * half)) * (grid - 1);
    if (u < 0 || v < 0 || u > grid - 1 || v > grid - 1) return null;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const wu = cr(u - i);
    const wv = cr(v - j);
    let h = 0;
    for (let b = 0; b < 4; b++) {
      let row = 0;
      for (let a = 0; a < 4; a++) row += at(i - 1 + a, j - 1 + b) * wu[a]!;
      h += row * wv[b]!;
    }
    return h;
  };
}

/** Tangent-space-free normal map (xz encoded, north at row 0) from a height grid. */
function normalTexture(heights: Int16Array, grid: number, size: number): THREE.DataTexture {
  const cell = size / (grid - 1);
  const data = new Uint8Array(grid * grid * 4);
  const h = (i: number, j: number) => heights[Math.min(grid - 1, Math.max(0, j)) * grid + Math.min(grid - 1, Math.max(0, i))]!;
  for (let j = 0; j < grid; j++) {
    for (let i = 0; i < grid; i++) {
      const dx = (h(i + 1, j) - h(i - 1, j)) / (2 * cell);
      const dz = (h(i, j + 1) - h(i, j - 1)) / (2 * cell);
      const inv = 1 / Math.hypot(dx, 1, dz);
      const o = (j * grid + i) * 4;
      data[o] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round((-dz * inv * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round(inv * 255);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, grid, grid, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Heights as a half-float texture for ray-marched sun shadows. */
function heightTexture(heights: Int16Array, grid: number): THREE.DataTexture {
  const data = new Uint16Array(grid * grid);
  for (let k = 0; k < data.length; k++) data[k] = THREE.DataUtils.toHalfFloat(heights[k]!);
  const tex = new THREE.DataTexture(data, grid, grid, THREE.RedFormat, THREE.HalfFloatType);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export async function loadTerrain(id: string, tier: QualityTier, sky: SkyUniforms, detailDistance = 5000): Promise<TerrainBuild | null> {
  const meta = terrainAsset(id);
  if (!meta) return null;
  const detail = TERRAIN_DETAIL[tier];
  const sm = detail.small ? '-sm' : '';
  const [far, near, map, nearMap] = await Promise.all([
    fetchHeights(`terrain/${id}.bin`),
    fetchHeights(`terrain/${id}-near.bin`),
    loadMap(`terrain/${id}${sm}.webp`),
    loadMap(`terrain/${id}-near${sm}.webp`),
  ]);
  const half = meta.size / 2;
  const nearHalf = meta.nearSize / 2;
  const farAt = sampler(far, meta.grid, half);
  const nearAt = sampler(near, meta.grid, nearHalf);

  /** Raw elevation: near field inside ±nearHalf (blended over its outer 15 %), far field beyond. */
  const rawAt = (x: number, z: number): number => {
    const fh = farAt(x, z) ?? -50;
    const nh = nearAt(x, z);
    if (nh === null) return fh;
    const edge = Math.max(Math.abs(x), Math.abs(z)) / nearHalf;
    const w = Math.min(1, Math.max(0, (1 - edge) / 0.15));
    return nh * w + fh * (1 - w);
  };
  /** Display height: fades into the sea at the square's edges, steepened below sea level. */
  const shape = (x: number, z: number, h: number): number => {
    const outer = 1 - Math.max(Math.abs(x), Math.abs(z)) / half;
    const keep = Math.min(1, outer / 0.14);
    let y = h > 0 ? h * keep * keep * (3 - 2 * keep) : h;
    if (y <= 0) y = y * 3 - 6;
    return y;
  };

  const positions: number[] = [];
  const index: number[] = [];
  const addGrid = (n: number, step: number, extent: number, height: (i: number, j: number, x: number, z: number) => [number, number], skipCell: (i: number, j: number) => boolean) => {
    const base = positions.length / 3;
    const raw = new Float32Array(n * n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -extent + i * step;
        const z = -extent + j * step;
        const [r, y] = height(i, j, x, z);
        raw[j * n + i] = r;
        positions.push(x, y, z);
      }
    }
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        if (skipCell(i, j)) continue;
        const p = j * n + i;
        if (Math.max(raw[p]!, raw[p + 1]!, raw[p + n]!, raw[p + n + 1]!) < -2) continue;
        index.push(base + p, base + p + n, base + p + 1, base + p + 1, base + p + n, base + p + n + 1);
      }
    }
  };

  // Outer ring over the far field (cells inside the near field are left to the inner patch).
  const nOuter = Math.round((2 * half) / detail.outer) + 1;
  const inNear = (x: number, z: number) => Math.abs(x) <= nearHalf + 1e-3 && Math.abs(z) <= nearHalf + 1e-3;
  const outerHeight = (x: number, z: number): [number, number] => {
    const r = rawAt(x, z);
    return [r, shape(x, z, r)];
  };
  addGrid(nOuter, detail.outer, half, (_i, _j, x, z) => outerHeight(x, z), (i, j) => {
    const x0 = -half + i * detail.outer;
    const z0 = -half + j * detail.outer;
    return inNear(x0, z0) && inNear(x0 + detail.outer, z0) && inNear(x0, z0 + detail.outer) && inNear(x0 + detail.outer, z0 + detail.outer);
  });

  // Inner patch over the near field. Boundary vertices are placed on the outer
  // ring's edges (linear between its vertices), so the seam is watertight.
  const nInner = Math.round((2 * nearHalf) / detail.inner) + 1;
  const ratio = Math.round(detail.outer / detail.inner);
  addGrid(
    nInner,
    detail.inner,
    nearHalf,
    (i, j, x, z) => {
      const onX = i === 0 || i === nInner - 1;
      const onZ = j === 0 || j === nInner - 1;
      if (!onX && !onZ) return outerHeight(x, z);
      // Interpolate along the boundary between the outer vertices bracketing this one.
      const k = onZ ? i : j;
      const a = Math.floor(k / ratio) * ratio;
      const b = Math.min(nInner - 1, a + ratio);
      const t = b > a ? (k - a) / (b - a) : 0;
      const pa = onZ ? [-nearHalf + a * detail.inner, z] : [x, -nearHalf + a * detail.inner];
      const pb = onZ ? [-nearHalf + b * detail.inner, z] : [x, -nearHalf + b * detail.inner];
      const ha = outerHeight(pa[0]!, pa[1]!);
      const hb = outerHeight(pb[0]!, pb[1]!);
      return [ha[0] + (hb[0] - ha[0]) * t, ha[1] + (hb[1] - ha[1]) * t];
    },
    () => false,
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  // The shader uses its own UVs; three needs `map` set for USE_MAP but no uv data.
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));

  const nearNormal = normalTexture(near, meta.grid, meta.nearSize);
  const farNormal = normalTexture(far, meta.grid, meta.size);
  const nearHeight = detail.shadows ? heightTexture(near, meta.grid) : null;
  const farHeight = detail.shadows ? heightTexture(far, meta.grid) : null;

  const night = { value: 0 };
  const localToWorld = { value: new THREE.Matrix3() };
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, envMapIntensity: 0.45 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uNight: night,
      uNearMap: { value: nearMap },
      uNearNormal: { value: nearNormal },
      uFarNormal: { value: farNormal },
      uNearHeight: { value: nearHeight },
      uFarHeight: { value: farHeight },
      uMaxHeight: { value: meta.maxHeight + 50 },
      uDetailDistance: { value: detailDistance },
      uLocalToWorld: localToWorld,
      uHalf: { value: half },
      uNearHalf: { value: nearHalf },
      uFogColor: sky.uFogColor,
      uFogDensity: sky.uFogDensity,
      uSky: sky.uSky,
      uSkyReady: sky.uSkyReady,
      uSkyRotation: sky.uSkyRotation,
      uSkyIntensity: sky.uSkyIntensity,
      uSunDir: sky.uSunDir,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTerrainPos;\nvarying vec3 vTerrainWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrainPos = position;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTerrainWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uNight;
uniform sampler2D uNearMap;
uniform sampler2D uNearNormal;
uniform sampler2D uFarNormal;
uniform sampler2D uNearHeight;
uniform sampler2D uFarHeight;
uniform float uMaxHeight;
uniform float uDetailDistance;
uniform mat3 uLocalToWorld;
uniform float uHalf;
uniform float uNearHalf;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform sampler2D uSky;
uniform float uSkyReady;
uniform float uSkyRotation;
uniform float uSkyIntensity;
uniform vec3 uSunDir;
varying vec3 vTerrainPos;
varying vec3 vTerrainWorld;
vec3 tNormalLocal;
float tShadow = 1.0;
float tHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float tNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  float a = tHash(i), b = tHash(i + vec2(1.0, 0.0)), c = tHash(i + vec2(0.0, 1.0)), d = tHash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// Ridged noise: sharp crests and rounded troughs, like eroded rock and gullies.
float tRidged(vec2 p) {
  float s = 0.0, a = 0.55;
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(tNoise(p) * 2.0 - 1.0);
    s += a * n * n;
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7;
    a *= 0.45;
  }
  return s;
}
vec3 terrainNormal(vec2 p) {
  vec2 nuv = p / (2.0 * uNearHalf) + 0.5;
  vec2 fuv = p / (2.0 * uHalf) + 0.5;
  vec3 fn = texture2D(uFarNormal, fuv).xyz;
  vec3 n = vec3(fn.x * 2.0 - 1.0, fn.z, fn.y * 2.0 - 1.0);
  float e = max(abs(p.x), abs(p.y)) / uNearHalf;
  if (e < 1.0) {
    vec3 nn = texture2D(uNearNormal, nuv).xyz;
    n = mix(n, vec3(nn.x * 2.0 - 1.0, nn.z, nn.y * 2.0 - 1.0), smoothstep(1.0, 0.85, e));
  }
  return normalize(n);
}
#ifdef TERRAIN_SHADOWS
float terrainHeight(vec2 p) {
  vec2 nuv = p / (2.0 * uNearHalf) + 0.5;
  if (nuv.x > 0.0 && nuv.x < 1.0 && nuv.y > 0.0 && nuv.y < 1.0) return texture2D(uNearHeight, nuv).r;
  return texture2D(uFarHeight, p / (2.0 * uHalf) + 0.5).r;
}
// Soft sun visibility marched through the height field toward the sun.
float terrainSunShadow(vec3 pos, vec3 L) {
  if (L.y <= 0.002) return 0.0;
  float vis = 1.0;
  float t = 18.0;
  for (int i = 0; i < 22; i++) {
    vec3 q = pos + L * t;
    if (q.y > uMaxHeight) break;
    float d = q.y - terrainHeight(q.xz);
    vis = min(vis, clamp(d / (t * 0.045) + 0.35, 0.0, 1.0));
    if (vis <= 0.0) break;
    t *= 1.32;
  }
  return vis;
}
#endif`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 farUv = vec2(vTerrainPos.x / (2.0 * uHalf) + 0.5, 0.5 - vTerrainPos.z / (2.0 * uHalf));
vec2 nearUv = vec2(vTerrainPos.x / (2.0 * uNearHalf) + 0.5, 0.5 - vTerrainPos.z / (2.0 * uNearHalf));
vec3 sat = texture2D(map, farUv).rgb;
float nearEdge = max(abs(vTerrainPos.x), abs(vTerrainPos.z)) / uNearHalf;
if (nearEdge < 1.0) sat = mix(sat, texture2D(uNearMap, nearUv).rgb, smoothstep(1.0, 0.85, nearEdge));
float camDist = length(vTerrainWorld - cameraPosition);
// Per-pixel normal from the elevation data, independent of the mesh density.
tNormalLocal = terrainNormal(vTerrainPos.xz);
float steep = smoothstep(0.82, 0.52, tNormalLocal.y);
float lum = dot(sat, vec3(0.2126, 0.7152, 0.0722));
#ifdef TERRAIN_DETAIL
{
  // Erosion-like relief below the 23 m data resolution: gullies and ribs on
  // steep rock, a gentler texture on vegetated slopes. Filtered by distance.
  float fade = 1.0 - smoothstep(uDetailDistance * 0.45, uDetailDistance, camDist);
  if (fade > 0.0 && vTerrainPos.y > 0.5) {
    vec2 rp = vTerrainPos.xz / 70.0;
    float e = 0.06;
    float h0 = tRidged(rp);
    float hx = tRidged(rp + vec2(e, 0.0));
    float hz = tRidged(rp + vec2(0.0, e));
    float amp = mix(0.25, 0.9, steep) * fade;
    tNormalLocal = normalize(tNormalLocal + vec3(-(hx - h0) / e, 0.0, -(hz - h0) / e) * amp);
  }
}
if (steep > 0.01) {
  // Rock: tonal bands (strata), streaks running down the slope (erosion) and gullies.
  vec2 rp = vTerrainPos.xz;
  float strata = tNoise(vec2(vTerrainPos.y * 0.025, rp.x * 0.002 + rp.y * 0.002));
  float streak = tNoise(vec2(rp.x * 0.05 + rp.y * 0.05, vTerrainPos.y * 0.004));
  float gully = smoothstep(0.35, 0.0, abs(tNoise(rp * 0.012) - 0.5));
  float grain = tNoise(rp * 0.07) * 0.6 + tNoise(rp * 0.31) * 0.4;
  vec3 rock = mix(vec3(0.15, 0.135, 0.12), vec3(0.38, 0.35, 0.31), strata * 0.6 + grain * 0.4);
  rock *= 0.78 + streak * 0.4 - gully * 0.22;
  rock *= 0.7 + lum * 2.0;
  sat = mix(sat, rock, steep * 0.7);
}
// Fine colour variation breaks up the satellite pixels up close (invisible beyond ~3 km).
if (camDist < 3000.0) sat *= mix(0.88 + 0.24 * tNoise(vTerrainPos.xz * 0.9), 1.0, smoothstep(1500.0, 3000.0, camDist));
#else
// Lower tiers: stretched imagery on steep faces simply darkens toward rock.
sat = mix(sat, sat * vec3(0.72, 0.7, 0.68), steep * 0.6);
#endif
#ifdef TERRAIN_SHADOWS
tShadow = terrainSunShadow(vTerrainPos + vec3(0.0, 2.0, 0.0), normalize(transpose(uLocalToWorld) * uSunDir));
#endif
diffuseColor.rgb *= pow(sat, vec3(0.95)) * vec3(1.02, 1.0, 0.97);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = normalize((viewMatrix * vec4(uLocalToWorld * tNormalLocal, 0.0)).xyz);`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
#ifdef TERRAIN_SHADOWS
reflectedLight.directDiffuse *= tShadow;
reflectedLight.directSpecular *= tShadow;
#else
// Without ray-marched shadows, ridges shadowing each other at grazing angles
// are approximated by fading the direct sun as it sets.
float sunVis = mix(0.3, 1.0, smoothstep(0.06, 0.33, uSunDir.y));
reflectedLight.directDiffuse *= sunVis;
reflectedLight.directSpecular *= sunVis;
#endif`,
      )
      // Towns light up at night: bright, low-saturation pixels (roofs, roads) near the coast.
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (uNight > 0.0) {
  float sat2 = max(sat.r, max(sat.g, sat.b)) - min(sat.r, min(sat.g, sat.b));
  float urban = smoothstep(0.06, 0.14, lum) * smoothstep(0.07, 0.02, sat2) * smoothstep(320.0, 40.0, vTerrainPos.y) * step(0.5, vTerrainPos.y) * (1.0 - steep);
  float sparkle = step(0.82, tHash(floor(vTerrainPos.xz * 0.35)));
  totalEmissiveRadiance += vec3(1.0, 0.74, 0.46) * urban * sparkle * uNight * 3.0;
}`,
      )
      .replace(
        '#include <fog_fragment>',
        `{
  float hazeH = max(vTerrainWorld.y, 0.0) / 1200.0;
  float hazeD = hazeH > 0.01 ? (1.0 - exp(-hazeH)) / hazeH : 1.0;
  vec3 toFrag = vTerrainWorld - cameraPosition;
  float hazeF = 1.0 - exp(-uFogDensity * length(toFrag) * hazeD);
  // Haze takes the blurred sky colour just above the horizon in this direction.
  vec3 hazeCol = uFogColor;
  if (uSkyReady > 0.5) {
    float hu = fract((atan(toFrag.z, toFrag.x) - uSkyRotation) / 6.2831853 + 0.5);
    vec3 he = pow(textureLod(uSky, vec2(hu, 0.045), 5.0).rgb, vec3(2.2));
    hazeCol = mix(uFogColor, he / max(vec3(1.0) - he, vec3(0.009)) * uSkyIntensity, 0.75);
  }
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeCol, clamp(hazeF, 0.0, 1.0));
}`,
      );
  };
  const defines: Record<string, string> = {};
  if (detail.detail) defines.TERRAIN_DETAIL = '';
  if (detail.shadows) defines.TERRAIN_SHADOWS = '';
  material.defines = defines;
  material.customProgramCacheKey = () => `velora-terrain-v6${detail.detail ? '-detail' : ''}${detail.shadows ? '-shadows' : ''}`;
  material.fog = false;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `terrain:${id}`;
  return {
    mesh,
    map,
    size: meta.size,
    setNight: (on) => {
      night.value = on ? 1 : 0;
    },
    setHeading: (radians) => {
      localToWorld.value.setFromMatrix4(new THREE.Matrix4().makeRotationY(radians));
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
      map.dispose();
      nearMap.dispose();
      nearNormal.dispose();
      farNormal.dispose();
      nearHeight?.dispose();
      farHeight?.dispose();
    },
  };
}
