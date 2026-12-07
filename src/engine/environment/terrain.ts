/**
 * Real-world terrain for the maritime locations.
 *
 * Heights (AWS Terrain Tiles) and colour (Sentinel-2 cloudless 2016) are
 * prepared by scripts/assets/terrain.mjs in two layers centred on the
 * anchorage: a far field covering the whole square and a near field (±4.5 km)
 * at four times the resolution. One mesh with variable density (about 15 m
 * between vertices near the yacht, wider toward the edges) samples whichever
 * layer covers each vertex, and the shader cross-fades the two satellite
 * images. Steep faces get rock shading instead of stretched top-down imagery,
 * fully submerged cells are skipped, shorelines are steepened below sea level,
 * the square fades into the sea at its edges, and towns light up at night.
 * Haze uses the same aerial-perspective model as the ocean and the sky.
 */
import * as THREE from 'three';
import { assetUrl, terrainAsset } from '@/data/assets';
import type { SkyUniforms } from './shaders';

export interface TerrainBuild {
  mesh: THREE.Mesh;
  map: THREE.Texture;
  size: number;
  setNight: (on: boolean) => void;
  dispose: () => void;
}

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

/** Bilinear height lookup in a square grid covering [-half, half]² (x east, z south). */
function sampler(heights: Int16Array, grid: number, half: number) {
  return (x: number, z: number): number | null => {
    const u = ((x + half) / (2 * half)) * (grid - 1);
    const v = ((z + half) / (2 * half)) * (grid - 1);
    if (u < 0 || v < 0 || u > grid - 1 || v > grid - 1) return null;
    const i = Math.min(grid - 2, Math.floor(u));
    const j = Math.min(grid - 2, Math.floor(v));
    const fu = u - i;
    const fv = v - j;
    const at = (a: number, b: number) => heights[b * grid + a]!;
    return at(i, j) * (1 - fu) * (1 - fv) + at(i + 1, j) * fu * (1 - fv) + at(i, j + 1) * (1 - fu) * fv + at(i + 1, j + 1) * fu * fv;
  };
}

/**
 * @param resolution vertices per side (quality dependent)
 * @param small use half-resolution satellite images
 */
export async function loadTerrain(id: string, resolution: number, small: boolean, sky: SkyUniforms): Promise<TerrainBuild | null> {
  const meta = terrainAsset(id);
  if (!meta) return null;
  const sm = small ? '-sm' : '';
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
  const n = resolution;
  // Dense at the centre: x = sign(t)·(a|t| + (1−a)|t|^1.9)·half.
  const a = Math.min(0.5, ((15 * (n - 1)) / 2) / half);
  const warp = (t: number) => Math.sign(t) * (a * Math.abs(t) + (1 - a) * Math.pow(Math.abs(t), 1.9)) * half;
  const coord = new Float32Array(n);
  for (let i = 0; i < n; i++) coord[i] = warp((i / (n - 1)) * 2 - 1);

  const positions = new Float32Array(n * n * 3);
  const raw = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = coord[i]!;
      const z = coord[j]!;
      // Near-field heights inside ±nearHalf, blended over the outer 15% of it.
      const fh = farAt(x, z) ?? -50;
      const nh = nearAt(x, z);
      const edge = Math.max(Math.abs(x), Math.abs(z)) / nearHalf;
      const w = nh === null ? 0 : Math.min(1, Math.max(0, (1 - edge) / 0.15));
      let h = nh === null ? fh : nh * w + fh * (1 - w);
      raw[j * n + i] = h;
      // Fade the outer 14% of the square down into the sea.
      const outer = 1 - Math.max(Math.abs(x), Math.abs(z)) / half;
      const keep = Math.min(1, outer / 0.14);
      h = h > 0 ? h * keep * keep * (3 - 2 * keep) : h;
      // Below sea level: steepen so land meets the water at a crisp angle.
      if (h <= 0) h = h * 3 - 6;
      const o = (j * n + i) * 3;
      positions[o] = x;
      positions[o + 1] = h;
      positions[o + 2] = z;
    }
  }
  const index: number[] = [];
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const p = j * n + i;
      if (Math.max(raw[p]!, raw[p + 1]!, raw[p + n]!, raw[p + n + 1]!) < -2) continue;
      index.push(p, p + n, p + 1, p + 1, p + n, p + n + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const night = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, envMapIntensity: 0.45 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uNight: night,
      uNearMap: { value: nearMap },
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
float tHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float tNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  float a = tHash(i), b = tHash(i + vec2(1.0, 0.0)), c = tHash(i + vec2(0.0, 1.0)), d = tHash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 farUv = vec2(vTerrainPos.x / (2.0 * uHalf) + 0.5, 0.5 - vTerrainPos.z / (2.0 * uHalf));
vec2 nearUv = vec2(vTerrainPos.x / (2.0 * uNearHalf) + 0.5, 0.5 - vTerrainPos.z / (2.0 * uNearHalf));
vec3 sat = texture2D(map, farUv).rgb;
float nearEdge = max(abs(vTerrainPos.x), abs(vTerrainPos.z)) / uNearHalf;
if (nearEdge < 1.0) sat = mix(sat, texture2D(uNearMap, nearUv).rgb, smoothstep(1.0, 0.85, nearEdge));
// Steep faces: satellite imagery is stretched there, so shade them as rock tinted by the local colour.
vec3 wn = normalize(cross(dFdx(vTerrainWorld), dFdy(vTerrainWorld)));
float steep = smoothstep(0.78, 0.5, abs(wn.y));
float lum = dot(sat, vec3(0.2126, 0.7152, 0.0722));
#ifdef TERRAIN_DETAIL
if (steep > 0.01) {
  // Rock: broad tonal bands (strata), streaks running down the slope (erosion) and gullies.
  vec2 rp = vTerrainPos.xz;
  float strata = tNoise(vec2(vTerrainPos.y * 0.025, rp.x * 0.002 + rp.y * 0.002));
  float streak = tNoise(vec2(rp.x * 0.05 + rp.y * 0.05, vTerrainPos.y * 0.004));
  float gully = smoothstep(0.35, 0.0, abs(tNoise(rp * 0.012) - 0.5));
  float grain = tNoise(rp * 0.07) * 0.6 + tNoise(rp * 0.31) * 0.4;
  vec3 rock = mix(vec3(0.13, 0.12, 0.105), vec3(0.36, 0.33, 0.29), strata * 0.6 + grain * 0.4);
  rock *= 0.75 + streak * 0.45 - gully * 0.25;
  rock *= 0.65 + lum * 2.2;
  sat = mix(sat, rock, steep * 0.75);
}
// Fine detail breaks up the 4–12 m satellite pixels up close (invisible beyond ~3 km).
float camDist = length(vTerrainWorld - cameraPosition);
if (camDist < 3000.0) sat *= mix(0.86 + 0.28 * tNoise(vTerrainPos.xz * 0.9), 1.0, smoothstep(1500.0, 3000.0, camDist));
#else
// Lower tiers: stretched imagery on steep faces simply darkens toward rock.
sat = mix(sat, sat * vec3(0.72, 0.7, 0.68), steep * 0.6);
#endif
diffuseColor.rgb *= pow(sat, vec3(0.95)) * vec3(1.02, 1.0, 0.97);`,
      )
      // No cast shadows reach the terrain, so a low sun would light every slope
      // facing it. Ridges shadow each other at grazing angles: fade direct sun.
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
float sunVis = mix(0.3, 1.0, smoothstep(0.06, 0.33, uSunDir.y));
reflectedLight.directDiffuse *= sunVis;
reflectedLight.directSpecular *= sunVis;`,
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
  if (!small) material.defines = { TERRAIN_DETAIL: '' };
  material.customProgramCacheKey = () => `velora-terrain-v5${small ? '' : '-detail'}`;
  material.fog = false;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `terrain:${id}`;
  // The shader uses its own UVs; three needs `map` set for USE_MAP but no uv attribute is required.
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * n * 2), 2));
  return {
    mesh,
    map,
    size: meta.size,
    setNight: (on) => {
      night.value = on ? 1 : 0;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
      map.dispose();
      nearMap.dispose();
    },
  };
}
