/**
 * Sky pipeline: Poly Haven "pure sky" HDRIs (CC0) → compact sky textures.
 *
 * Each 4K equirectangular HDRI becomes the upper hemisphere only (the ocean
 * hides the rest) stored as an 8-bit WebP with a reversible tone encoding:
 *
 *   x = radiance × scale          (scale puts the median sky luminance at 0.25)
 *   v = (x / (1 + x)) ^ (1 / 2.2) (Reinhard, then gamma for dark-sky precision)
 *
 * The renderer inverts this (x = e / (1 − e), e = v ^ 2.2) to recover high
 * dynamic range up to ~100× the median sky, which is enough for bright clouds
 * and the sky around the sun. The sun itself is extracted from the HDR as a
 * direction, colour and relative power and rendered as a directional light.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { luminance, readHdr } from './hdr.mjs';

/** Time-of-day preset → Poly Haven asset id. */
export const SKY_SOURCES = {
  sunrise: 'qwantani_sunrise_puresky',
  midday: 'kloofendal_48d_partly_cloudy_puresky',
  'golden-hour': 'qwantani_late_afternoon_puresky',
  sunset: 'belfast_sunset_puresky',
  'blue-hour': 'qwantani_dusk_2_puresky',
  night: 'qwantani_night_puresky',
  overcast: 'kloofendal_overcast_puresky',
  'foggy-morning': 'kloofendal_misty_morning_puresky',
};

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

async function polyHavenInfo(id) {
  const res = await fetch(`https://api.polyhaven.com/info/${id}`);
  if (!res.ok) throw new Error(`Poly Haven info ${id}: HTTP ${res.status}`);
  return res.json();
}

async function polyHavenHdrUrl(id) {
  const res = await fetch(`https://api.polyhaven.com/files/${id}`);
  const files = await res.json();
  return files.hdri['4k'].hdr.url;
}

/** Upper-hemisphere direction for an equirect pixel centre (row 0 = zenith). */
export function directionFor(col, row, width, height) {
  const u = (col + 0.5) / width;
  const elevation = (0.5 - (row + 0.5) / height) * Math.PI;
  const azimuth = (u - 0.5) * Math.PI * 2;
  return { azimuth, elevation };
}

function encodeHalf(hdr, outWidth, scale) {
  // Box-filter the upper hemisphere of the source into outWidth × outWidth/4.
  const outHeight = outWidth / 4;
  const srcRows = hdr.height / 2;
  const fx = hdr.width / outWidth;
  const fy = srcRows / outHeight;
  const out = Buffer.alloc(outWidth * outHeight * 3);
  for (let y = 0; y < outHeight; y++) {
    for (let x = 0; x < outWidth; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let sy = Math.floor(y * fy); sy < Math.floor((y + 1) * fy); sy++) {
        for (let sx = Math.floor(x * fx); sx < Math.floor((x + 1) * fx); sx++) {
          const o = (sy * hdr.width + sx) * 3;
          r += hdr.data[o];
          g += hdr.data[o + 1];
          b += hdr.data[o + 2];
          n++;
        }
      }
      const o = (y * outWidth + x) * 3;
      for (const [k, v] of [r, g, b].entries()) {
        const xv = (v / n) * scale;
        const e = xv / (1 + xv);
        out[o + k] = Math.max(0, Math.min(255, Math.round(Math.pow(e, 1 / 2.2) * 255)));
      }
    }
  }
  return { out, outHeight };
}

export async function buildSkies({ cacheDir, outDir }) {
  mkdirSync(join(cacheDir, 'hdri'), { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const entries = {};
  for (const [preset, id] of Object.entries(SKY_SOURCES)) {
    const src = join(cacheDir, 'hdri', `${id}.hdr`);
    if (!existsSync(src)) {
      console.log(`  downloading ${id} (4K HDR)…`);
      await download(await polyHavenHdrUrl(id), src);
    }
    const info = await polyHavenInfo(id);
    const hdr = readHdr(src);
    const half = hdr.height / 2;

    // Median luminance of the upper hemisphere sets the exposure scale.
    const sample = [];
    for (let y = 0; y < half; y += 4) for (let x = 0; x < hdr.width; x += 4) {
      const o = (y * hdr.width + x) * 3;
      sample.push(luminance(hdr.data[o], hdr.data[o + 1], hdr.data[o + 2]));
    }
    sample.sort((a, b) => a - b);
    const median = sample[Math.floor(sample.length * 0.5)];
    const scale = 0.25 / Math.max(1e-6, median);

    // Sun (or moon): luminance-weighted centroid of the brightest pixels,
    // solid-angle weighted by cos(elevation).
    let peak = 0;
    for (let y = 0; y < half; y++) for (let x = 0; x < hdr.width; x++) {
      const o = (y * hdr.width + x) * 3;
      peak = Math.max(peak, luminance(hdr.data[o], hdr.data[o + 1], hdr.data[o + 2]));
    }
    const threshold = peak * 0.25;
    let sx = 0;
    let sy = 0;
    let sz = 0;
    const sunRgb = [0, 0, 0];
    let solidSum = 0;
    let lumSolid = 0;
    for (let y = 0; y < half; y++) {
      for (let x = 0; x < hdr.width; x++) {
        const o = (y * hdr.width + x) * 3;
        const l = luminance(hdr.data[o], hdr.data[o + 1], hdr.data[o + 2]);
        if (l < threshold) continue;
        const { azimuth, elevation } = directionFor(x, y, hdr.width, hdr.height);
        const solid = Math.cos(elevation);
        const w = l * solid;
        sx += Math.cos(elevation) * Math.cos(azimuth) * w;
        sy += Math.sin(elevation) * w;
        sz += Math.cos(elevation) * Math.sin(azimuth) * w;
        for (let k = 0; k < 3; k++) sunRgb[k] += hdr.data[o + k] * solid;
        solidSum += solid;
        lumSolid += w;
      }
    }
    const len = Math.hypot(sx, sy, sz) || 1;
    const sunDir = [sx / len, sy / len, sz / len];
    // A compact sun (clear skies) is excluded from the sky averages; a diffuse
    // glow (overcast, fog, twilight) is part of the sky and stays in.
    const sunSolid = solidSum * ((2 * Math.PI) / hdr.width) * (Math.PI / hdr.height);
    const compactSun = sunSolid < 0.01;
    const nearSun = (azimuth, elevation) =>
      compactSun &&
      Math.cos(elevation) * Math.cos(azimuth) * sunDir[0] + Math.sin(elevation) * sunDir[1] + Math.cos(elevation) * Math.sin(azimuth) * sunDir[2] > Math.cos((6 * Math.PI) / 180);
    const sunMax = Math.max(...sunRgb) || 1;
    const sunColor = sunRgb.map((v) => +(v / sunMax).toFixed(4));

    // Mean colours near the zenith and the horizon, and cosine-weighted irradiance (normalised by scale).
    const band = (e0, e1) => {
      const acc = [0, 0, 0];
      let n = 0;
      for (let y = 0; y < half; y++) {
        const { elevation } = directionFor(0, y, hdr.width, hdr.height);
        const deg = (elevation * 180) / Math.PI;
        if (deg < e0 || deg > e1) continue;
        for (let x = 0; x < hdr.width; x += 2) {
          const o = (y * hdr.width + x) * 3;
          const d = directionFor(x, y, hdr.width, hdr.height);
          if (nearSun(d.azimuth, d.elevation)) continue;
          for (let k = 0; k < 3; k++) acc[k] += hdr.data[o + k];
          n++;
        }
      }
      return acc.map((v) => +((v / Math.max(1, n)) * scale).toFixed(4));
    };
    const irr = [0, 0, 0];
    let irrW = 0;
    for (let y = 0; y < half; y += 2) {
      const { elevation } = directionFor(0, y, hdr.width, hdr.height);
      const w = Math.sin(elevation) * Math.cos(elevation);
      for (let x = 0; x < hdr.width; x += 4) {
        const o = (y * hdr.width + x) * 3;
        for (let k = 0; k < 3; k++) irr[k] += hdr.data[o + k] * w;
        irrW += w;
      }
    }

    for (const [suffix, width] of [['', 4096], ['-sm', 2048]]) {
      const { out, outHeight } = encodeHalf(hdr, width, scale);
      await sharp(out, { raw: { width, height: outHeight, channels: 3 } })
        // Night skies are dark and noisy: give them more bits to avoid block artefacts.
        .webp({ quality: preset === 'night' || preset === 'blue-hour' ? 94 : suffix ? 82 : 86, smartSubsample: true, effort: 6 })
        .toFile(join(outDir, `${preset}${suffix}.webp`));
    }
    entries[preset] = {
      source: id,
      title: info.name,
      authors: Object.keys(info.authors ?? {}),
      url: `https://polyhaven.com/a/${id}`,
      license: 'CC0 1.0',
      scale: +scale.toPrecision(5),
      sunDir: sunDir.map((v) => +v.toFixed(5)),
      sunColor,
      // Mean luminance of the sun disc relative to the normalised sky, and its solid angle (sr).
      sunLuminance: +((lumSolid / Math.max(1e-9, solidSum)) * scale).toPrecision(4),
      sunSolidAngle: +sunSolid.toPrecision(4),
      zenith: band(60, 90),
      horizon: band(0, 6),
      irradiance: irr.map((v) => +((v / irrW) * scale).toFixed(4)),
    };
    console.log(`  ${preset}: ${id}, sun elevation ${((Math.asin(sunDir[1]) * 180) / Math.PI).toFixed(1)}°`);
  }
  return entries;
}
