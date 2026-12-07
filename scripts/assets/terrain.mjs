/**
 * Terrain pipeline: real coastlines for each location.
 *
 * Heights come from AWS Terrain Tiles (Terrarium encoding, open data:
 * SRTM, GMTED2010, ETOPO1, EU-DEM and national datasets) and colour from the
 * EOX Sentinel-2 cloudless 2016 mosaic (CC BY 4.0). Both are resampled into a
 * square grid in local metres centred on a water "anchor" where the yacht
 * floats (x = east, z = south, matching three.js with north = −z).
 *
 * Output per location, for the far field (whole square) and the near field
 * (±4.5 km around the anchorage at higher resolution):
 *   terrain/<id>[-near].bin       Int16 heights in metres, row-major from north-west
 *   terrain/<id>[-near].webp      satellite colour, north up
 *   terrain/<id>[-near]-sm.webp   half-resolution colour for low tiers
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

export const LOCATIONS = {
  mediterranean: { name: 'Positano, Amalfi Coast', lat: 40.5985, lon: 14.4825, half: 12000 },
  monaco: { name: 'Monaco', lat: 43.7045, lon: 7.4265, half: 12000 },
  tropical: { name: 'Bora Bora', lat: -16.505, lon: -151.795, half: 12000 },
  fjord: { name: 'Geirangerfjord', lat: 62.1198, lon: 7.1301, half: 10000 },
  harbor: { name: 'Portofino', lat: 44.2815, lon: 9.2335, half: 10000 },
};

/** Far field (whole square) and near field (detail around the anchorage). */
const LAYERS = {
  far: { suffix: '', demZoom: 12, satZoom: 13, half: (loc) => loc.half },
  near: { suffix: '-near', demZoom: 13, satZoom: 15, half: () => NEAR_HALF },
};
export const NEAR_HALF = 4500;

const GRID = 385; // heights per side (power of two + 1)
const SAT = 2048;

const M_PER_DEG_LAT = 111320;
const tileX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const tileY = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};

async function fetchCached(url, path) {
  if (existsSync(path)) return readFileSync(path);
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url);
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      writeFileSync(path, buf);
      return buf;
    }
    if (res.status === 404) return null;
    await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
  }
  throw new Error(`Failed ${url}`);
}

/** Loads and stitches the tiles covering [x0,x1)×[y0,y1) (tile units) into one RGB raster. */
async function mosaic({ z, x0, x1, y0, y1, url, cache, ext }) {
  const cols = x1 - x0;
  const rows = y1 - y0;
  const size = 256;
  const raster = Buffer.alloc(cols * rows * size * size * 3);
  for (let ty = y0; ty < y1; ty++) {
    for (let tx = x0; tx < x1; tx++) {
      const buf = await fetchCached(url(z, tx, ty), join(cache, `${z}-${tx}-${ty}.${ext}`));
      if (!buf) continue;
      const { data, info } = await sharp(buf).removeAlpha().resize(size, size).raw().toBuffer({ resolveWithObject: true });
      for (let y = 0; y < size; y++) {
        const dst = (((ty - y0) * size + y) * cols * size + (tx - x0) * size) * 3;
        data.copy(raster, dst, y * size * info.channels, (y + 1) * size * info.channels);
      }
    }
  }
  return { raster, width: cols * size, height: rows * size };
}

function bilinear(raster, width, height, px, py, decode) {
  const x = Math.max(0, Math.min(width - 1.001, px - 0.5));
  const y = Math.max(0, Math.min(height - 1.001, py - 0.5));
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const at = (ix, iy) => decode(raster, (iy * width + ix) * 3);
  const a = at(xi, yi);
  const b = at(xi + 1, yi);
  const c = at(xi, yi + 1);
  const d = at(xi + 1, yi + 1);
  return a.map((v, k) => v * (1 - fx) * (1 - fy) + b[k] * fx * (1 - fy) + c[k] * (1 - fx) * fy + d[k] * fx * fy);
}

const terrarium = (r, o) => [r[o] * 256 + r[o + 1] + r[o + 2] / 256 - 32768];
const rgb = (r, o) => [r[o], r[o + 1], r[o + 2]];

export async function buildTerrain({ cacheDir, outDir }) {
  mkdirSync(outDir, { recursive: true });
  const demCache = join(cacheDir, 'dem');
  const satCache = join(cacheDir, 'sat');
  mkdirSync(demCache, { recursive: true });
  mkdirSync(satCache, { recursive: true });
  const entries = {};
  for (const [id, loc] of Object.entries(LOCATIONS)) {
    const mPerDegLon = M_PER_DEG_LAT * Math.cos((loc.lat * Math.PI) / 180);
    const latAt = (north) => loc.lat + north / M_PER_DEG_LAT;
    const lonAt = (east) => loc.lon + east / mPerDegLon;
    const info = { name: loc.name, anchor: [loc.lat, loc.lon], size: loc.half * 2, nearSize: NEAR_HALF * 2, grid: GRID, maxHeight: 0, anchorDepth: 0 };
    for (const layer of Object.values(LAYERS)) {
      const half = layer.half(loc);
      const bounds = (z) => ({
        x0: Math.floor(tileX(lonAt(-half), z)),
        x1: Math.floor(tileX(lonAt(half), z)) + 1,
        y0: Math.floor(tileY(latAt(half), z)),
        y1: Math.floor(tileY(latAt(-half), z)) + 1,
      });
      const db = bounds(layer.demZoom);
      const dem = await mosaic({
        z: layer.demZoom,
        ...db,
        cache: demCache,
        ext: 'png',
        url: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
      });
      const heights = new Int16Array(GRID * GRID);
      for (let j = 0; j < GRID; j++) {
        const north = half - (j / (GRID - 1)) * 2 * half;
        for (let i = 0; i < GRID; i++) {
          const east = -half + (i / (GRID - 1)) * 2 * half;
          const px = (tileX(lonAt(east), layer.demZoom) - db.x0) * 256;
          const py = (tileY(latAt(north), layer.demZoom) - db.y0) * 256;
          const [h] = bilinear(dem.raster, dem.width, dem.height, px, py, terrarium);
          heights[j * GRID + i] = Math.max(-2000, Math.min(5000, Math.round(h)));
          info.maxHeight = Math.max(info.maxHeight, Math.round(h));
        }
      }
      if (layer.suffix === '') {
        info.anchorDepth = heights[((GRID - 1) / 2) * GRID + (GRID - 1) / 2];
        if (info.anchorDepth > 0) console.warn(`  ! ${id}: anchor is not on water (${info.anchorDepth} m)`);
      }
      writeFileSync(join(outDir, `${id}${layer.suffix}.bin`), Buffer.from(heights.buffer));

      const sb = bounds(layer.satZoom);
      const sat = await mosaic({
        z: layer.satZoom,
        ...sb,
        cache: satCache,
        ext: 'jpg',
        url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`,
      });
      const colour = Buffer.alloc(SAT * SAT * 3);
      for (let j = 0; j < SAT; j++) {
        const north = half - ((j + 0.5) / SAT) * 2 * half;
        const py = (tileY(latAt(north), layer.satZoom) - sb.y0) * 256;
        for (let i = 0; i < SAT; i++) {
          const east = -half + ((i + 0.5) / SAT) * 2 * half;
          const px = (tileX(lonAt(east), layer.satZoom) - sb.x0) * 256;
          const c = bilinear(sat.raster, sat.width, sat.height, px, py, rgb);
          const o = (j * SAT + i) * 3;
          colour[o] = c[0];
          colour[o + 1] = c[1];
          colour[o + 2] = c[2];
        }
      }
      const img = sharp(colour, { raw: { width: SAT, height: SAT, channels: 3 } });
      await img.clone().webp({ quality: 82, effort: 6 }).toFile(join(outDir, `${id}${layer.suffix}.webp`));
      await img.clone().resize(SAT / 2, SAT / 2).webp({ quality: 80, effort: 6 }).toFile(join(outDir, `${id}${layer.suffix}-sm.webp`));
    }
    entries[id] = info;
    console.log(`  ${id}: ${loc.name}, peak ${info.maxHeight} m, anchor depth ${info.anchorDepth} m`);
  }
  return entries;
}
