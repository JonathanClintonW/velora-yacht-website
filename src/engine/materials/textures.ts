/**
 * Procedural, tileable texture generators.
 *
 * Pure functions producing RGBA8 pixel buffers. They run inside a Web Worker
 * (see texture.worker.ts) so that generating 1–2K textures never blocks the
 * main thread. Most textures are luminance detail maps that are tinted by the
 * material colour (and reused as bump maps), so recolouring in the
 * configurator needs no regeneration.
 */

export type ProceduralKind =
  | 'deck-planks'
  | 'floor-planks'
  | 'grain'
  | 'marble'
  | 'carpet'
  | 'fabric'
  | 'leather'
  | 'stone'
  | 'water-normal';

export interface TextureRequest {
  kind: ProceduralKind;
  size: number;
  /** Base and accent colours for coloured textures (marble). */
  color?: string;
  accent?: string;
  seed?: number;
  /** When set, return a tangent-space normal map derived from the detail, with this strength. */
  normal?: number;
}

function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

type Noise2 = (x: number, y: number) => number;

/**
 * Builds a tileable fractal value-noise function over the unit square.
 *
 * Lattice values for every octave are precomputed once, so each sample costs
 * a few array reads per octave instead of integer hashing. `stretchX` scales
 * the horizontal frequency: values > 1 give streaks running along y, values
 * < 1 long streaks running along x. Both axes tile at the unit square.
 */
function makeFbm(basePeriod: number, octaves: number, seed: number, stretchX = 1): Noise2 {
  const layers: { px: number; py: number; table: Float32Array; amp: number }[] = [];
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    const px = Math.max(1, Math.round(period * stretchX));
    const py = Math.max(1, Math.round(period));
    const table = new Float32Array(px * py);
    for (let y = 0; y < py; y++) for (let x = 0; x < px; x++) table[y * px + x] = hash(x, y, seed + o * 17);
    layers.push({ px, py, table, amp });
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  for (const l of layers) l.amp /= norm;
  return (x, y) => {
    let sum = 0;
    for (const { px, py, table, amp: a } of layers) {
      const fx = x * px;
      const fy = y * py;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const tx = fx - ix;
      const ty = fy - iy;
      const x0 = ((ix % px) + px) % px;
      const y0 = ((iy % py) + py) % py;
      const x1 = x0 + 1 === px ? 0 : x0 + 1;
      const y1 = y0 + 1 === py ? 0 : y0 + 1;
      const v00 = table[y0 * px + x0]!;
      const v10 = table[y0 * px + x1]!;
      const v01 = table[y1 * px + x0]!;
      const v11 = table[y1 * px + x1]!;
      const u = tx * tx * (3 - 2 * tx);
      const v = ty * ty * (3 - 2 * ty);
      sum += a * (v00 + (v10 - v00) * u + (v01 - v00) * v + (v00 - v10 - v01 + v11) * u * v);
    }
    return sum;
  };
}

/** Ridged noise in [0, 1]: thin bright ridges where the source crosses 0.5. */
const ridge = (n: number) => 1 - Math.abs(2 * n - 1);

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);

function grey(out: Uint8ClampedArray, i: number, lum: number) {
  const v = clamp255(lum * 255);
  out[i] = v;
  out[i + 1] = v;
  out[i + 2] = v;
  out[i + 3] = 255;
}

/** Wood strips: teak decking with dark caulking, or parquet with hairline joints. */
function planks(size: number, seed: number, rows: number, caulk: boolean): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const rowH = size / rows;
  // Caulking is ~6 mm on 80 mm teak strips (20 strips per 1.6 m tile); parquet joints are hairlines.
  const caulkW = caulk ? Math.max(1.2, size / 300) : Math.max(0.6, size / 1100);
  // Teak strips run the full tile (1.6 m, staggered); parquet boards are half a tile.
  const perRow = caulk ? 1 : 2;
  const warp = makeFbm(2, 3, seed, 1);
  // Grain runs along the boards (x): low frequency along x, high across.
  const lines = makeFbm(rows * 3, 4, seed + 31, 0.06);
  const fine = makeFbm(rows * 8, 2, seed + 7, 0.12);
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / rowH);
    const inRow = y - row * rowH;
    const rowShift = hash(row, 3, seed);
    const rowV = inRow / rowH;
    const edgeShade = 0.93 + 0.07 * Math.min(1, Math.min(inRow, rowH - inRow) / (rowH * 0.12));
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const seg = (u + rowShift) % 1;
      const plankIndex = Math.floor(seg * perRow);
      const segInPlank = seg * perRow - plankIndex;
      const id = row * 7 + plankIndex;
      const tone = 0.9 + (hash(id, 1, seed + 9) - 0.5) * 0.14;
      // Each board samples the grain field at its own offset so neighbours differ.
      const off = hash(id, 2, seed) * 0.5;
      const w = warp(u, v) * 0.05;
      let lum = tone * (0.84 + (lines(u + off, v + w + off) - 0.5) * 0.34 + (fine(u, v) - 0.5) * 0.08);
      // Rare, elongated knots in parquet (decking is clear-grade teak).
      if (!caulk && hash(id, 6, seed) > 0.86) {
        const dx = (segInPlank - (0.2 + hash(id, 5, seed) * 0.6)) * 9;
        const dy = (rowV - 0.3 - hash(id, 4, seed) * 0.4) * 2.2;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < 0.7) lum *= 1 - (0.7 - d) * 0.25;
      }
      lum *= edgeShade;
      if (inRow < caulkW || inRow > rowH - caulkW) lum = caulk ? 0.1 : lum * 0.55;
      const butt = caulk ? 0.004 : 0.002;
      if (segInPlank < butt || segInPlank > 1 - butt) lum = caulk ? 0.12 : lum * 0.6;
      grey(out, (y * size + x) * 4, lum);
    }
  }
  return out;
}

/** Quarter-sawn veneer: straight fine lines, gently warped, with soft figure and pores. */
function grain(size: number, seed: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const warp = makeFbm(2, 3, seed, 1);
  const lines = makeFbm(12, 3, seed + 3, 0.125);
  const figure = makeFbm(3, 2, seed + 9, 1);
  const pores = makeFbm(48, 1, seed + 5, 0.25);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const w = warp(u, v) * 0.08;
      const l = lines(u, v + w);
      const ticks = Math.sin((v * 96 + l * 9 + w * 40) * Math.PI) * 0.035;
      const lum = 0.82 + (l - 0.5) * 0.3 + ticks + (figure(u, v) - 0.5) * 0.1 + (pores(u, v) - 0.5) * 0.05;
      grey(out, (y * size + x) * 4, lum);
    }
  }
  return out;
}

/**
 * Polished marble (Carrara/Calacatta style): turbulence-displaced directional
 * veins that sharpen, fork and fade out, a fainter crossing vein system,
 * hairline fissures, and a softly mottled body.
 */
function marble(size: number, seed: number, base: string, accent: string): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const b = hexToRgb(base);
  const a = hexToRgb(accent);
  // Smooth, low-octave displacement keeps veins directional (steep, many-octave
  // turbulence folds them into closed loops); a small wobble adds irregularity.
  const turb = makeFbm(2, 3, seed, 1);
  const turb2 = makeFbm(2, 3, seed + 7, 1);
  const wobble = makeFbm(12, 2, seed + 3, 1);
  const presence = makeFbm(2, 3, seed + 13, 1);
  const width = makeFbm(4, 2, seed + 19, 1);
  const patches = makeFbm(3, 2, seed + 29, 1);
  const cloud = makeFbm(3, 4, seed + 41, 1);
  const TAU = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const t = turb(u, v) * 1.1 + wobble(u, v) * 0.07;
      // Integer direction coefficients keep the pattern tileable.
      const s1 = Math.abs(Math.sin(TAU * (u * 1 + v * 3 + t)));
      const s2 = Math.abs(Math.sin(TAU * (-u * 2 + v * 1 + turb2(u, v) * 0.8)));
      const s3 = Math.abs(Math.sin(TAU * (u * 3 + v * 5 + t * 1.4)));
      const w1 = 0.05 + Math.pow(width(u, v), 2) * 0.2;
      const fade = Math.min(1, Math.max(0, (presence(u, v) - 0.22) * 2.4));
      const core = 1 - Math.min(1, s1 / w1);
      const halo = Math.max(0, 1 - s1 / (w1 * 7)) * 0.2;
      const veinMain = (Math.sqrt(core) * 0.85 + halo * 1.3) * fade;
      const veinCross = Math.pow(Math.max(0, 1 - s2 / 0.03), 1.5) * 0.5 * Math.max(0, 1.2 - fade);
      const veinHair = Math.max(0, 1 - s3 / 0.012) * 0.35 * Math.max(0, patches(u, v) - 0.45) * 3;
      const vein = Math.min(1, veinMain + veinCross + veinHair);
      const c = cloud(u, v);
      const body = 0.975 + (c - 0.5) * 0.07;
      const tint = Math.max(0, c - 0.58) * 0.12;
      const i = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) {
        const baseC = b[k]! * body * (1 - tint) + a[k]! * tint;
        out[i + k] = clamp255(baseC * (1 - vein) + a[k]! * vein);
      }
      out[i + 3] = 255;
    }
  }
  return out;
}

/** Cut-pile carpet: soft mottling with fine speckle. */
function carpet(size: number, seed: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const pile = makeFbm(32, 3, seed, 1);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const speck = hash(x, y, seed) * 0.08;
      grey(out, (y * size + x) * 4, 0.82 + (pile(x / size, y / size) - 0.5) * 0.22 + speck);
    }
  }
  return out;
}

/** Fine basket weave with slubs (irregular thread thickness) and heathering. */
function fabric(size: number, seed: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const freq = 160;
  const slub = makeFbm(3, 3, seed + 2, 24);
  const heather = makeFbm(12, 2, seed, 1);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const warpThread = Math.sin(u * freq * Math.PI * 2) * 0.5 + 0.5;
      const weftThread = Math.sin(v * freq * Math.PI * 2) * 0.5 + 0.5;
      const over = (Math.floor(u * freq) + Math.floor(v * freq)) % 2 === 0 ? warpThread : weftThread;
      grey(out, (y * size + x) * 4, 0.84 + over * 0.06 + (slub(u, v) - 0.5) * 0.08 + (heather(u, v) - 0.5) * 0.08);
    }
  }
  return out;
}

/** Pebbled leather grain from two scales of ridged noise. */
function leather(size: number, seed: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const coarse = makeFbm(40, 2, seed, 1);
  const fine = makeFbm(90, 1, seed + 3, 1);
  const tone = makeFbm(4, 3, seed + 4, 1);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const pebble = Math.pow(ridge(coarse(u, v)), 6) * 0.5 + Math.pow(ridge(fine(u, v)), 8) * 0.3;
      grey(out, (y * size + x) * 4, 0.86 - pebble * 0.16 + (tone(u, v) - 0.5) * 0.12);
    }
  }
  return out;
}

/** Honed limestone: soft sedimentary banding, mottling and sparse pores. */
function stone(size: number, seed: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const band = makeFbm(4, 4, seed, 0.25);
  const mottle = makeFbm(16, 3, seed + 6, 1);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const bands = Math.sin((v * 14 + band(u, v) * 3) * Math.PI) * 0.04;
      const pore = hash(x >> 1, y >> 2, seed) > 0.985 ? -0.2 : 0;
      grey(out, (y * size + x) * 4, 0.85 + bands + (mottle(u, v) - 0.5) * 0.12 + pore);
    }
  }
  return out;
}

/**
 * Tangent-space normal map of wind ripples for the ocean shader.
 *
 * Spectral synthesis: a sum of directional waves whose wave vectors are whole
 * numbers of cycles per tile (so the map tiles exactly), with amplitudes from a
 * wind-sea spectrum (k^-1.6 falloff, broad cos² spread around the wind) and random
 * phases. This reads as real capillary ripples rather than isotropic noise.
 */
function waterNormal(size: number, seed: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const h = new Float32Array(size * size);
  const comps: { kx: number; ky: number; amp: number; phase: number }[] = [];
  for (let i = 0; i < 140; i++) {
    const r = 6 + Math.floor(Math.pow(hash(i, 1, seed), 1.3) * 58);
    const spread = (hash(i, 2, seed) - 0.5) * 2.8;
    const angle = 0.35 + spread;
    const kx = Math.round(Math.cos(angle) * r);
    const ky = Math.round(Math.sin(angle) * r);
    if (kx === 0 && ky === 0) continue;
    const k = Math.hypot(kx, ky);
    const dir = Math.cos(spread / 2);
    comps.push({ kx, ky, amp: (0.35 + dir * dir) / Math.pow(k, 1.6), phase: hash(i, 3, seed) * Math.PI * 2 });
  }
  const TAU = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let sum = 0;
      for (const c of comps) sum += c.amp * Math.sin(TAU * (c.kx * u + c.ky * v) + c.phase);
      h[y * size + x] = sum;
    }
  }
  let maxAbs = 1e-6;
  for (const v of h) maxAbs = Math.max(maxAbs, Math.abs(v));
  const strength = size / (maxAbs * 16);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)]!;
      const r = h[y * size + ((x + 1) % size)]!;
      const d = h[((y - 1 + size) % size) * size + x]!;
      const t = h[((y + 1) % size) * size + x]!;
      let nx = (l - r) * strength;
      let ny = (d - t) * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * size + x) * 4;
      out[i] = clamp255((nx * 0.5 + 0.5) * 255);
      out[i + 1] = clamp255((ny * 0.5 + 0.5) * 255);
      out[i + 2] = clamp255((nz * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  return out;
}

/** Converts a luminance detail map into a tangent-space normal map (dark = recessed). */
function heightToNormal(src: Uint8ClampedArray, size: number, strength: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const h = (x: number, y: number) => src[(((y + size) % size) * size + ((x + size) % size)) * 4]! / 255;
  const k = strength * (size / 256);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (h(x - 1, y) - h(x + 1, y)) * k;
      const ny = (h(x, y + 1) - h(x, y - 1)) * k;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      out[i] = clamp255(((nx / len) * 0.5 + 0.5) * 255);
      out[i + 1] = clamp255(((ny / len) * 0.5 + 0.5) * 255);
      out[i + 2] = clamp255(((1 / len) * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  return out;
}

export function generateTexture(req: TextureRequest): Uint8ClampedArray {
  if (req.normal) return heightToNormal(generateDetail(req), req.size, req.normal);
  return generateDetail(req);
}

function generateDetail(req: TextureRequest): Uint8ClampedArray {
  const seed = req.seed ?? 7;
  switch (req.kind) {
    case 'deck-planks':
      return planks(req.size, seed, 20, true);
    case 'floor-planks':
      return planks(req.size, seed, 10, false);
    case 'grain':
      return grain(req.size, seed);
    case 'marble':
      return marble(req.size, seed, req.color ?? '#f2eee8', req.accent ?? '#9a9188');
    case 'carpet':
      return carpet(req.size, seed);
    case 'fabric':
      return fabric(req.size, seed);
    case 'leather':
      return leather(req.size, seed);
    case 'stone':
      return stone(req.size, seed);
    case 'water-normal':
      return waterNormal(req.size, seed);
  }
}

export function textureKey(req: TextureRequest): string {
  return `${req.kind}:${req.size}:${req.color ?? ''}:${req.accent ?? ''}:${req.seed ?? 7}:${req.normal ?? 0}`;
}
