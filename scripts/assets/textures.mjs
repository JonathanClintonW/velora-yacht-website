/**
 * Texture pipeline: photographic PBR sets from Poly Haven (CC0).
 *
 * For each set, three 1K WebP maps are produced:
 *   <id>-detail.webp  albedo as luminance detail (mean 0.82) so configurator
 *                     colours can tint it, exactly like the procedural maps
 *   <id>-normal.webp  OpenGL tangent-space normal map
 *   <id>-rough.webp   roughness (its mean is recorded so option roughness
 *                     values stay calibrated)
 * The physical size of the scan is recorded to scale texture repeats.
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

/** Texture kind used by the material palette → Poly Haven texture id. */
export const TEXTURE_SOURCES = {
  grain: 'american_walnut_veneer',
  'floor-planks': 'oak_wood_planks',
  fabric: 'rough_linen',
  leather: 'leather_white',
  // Light marbles only (dark marbles keep the procedural generator, whose veins are lighter than the stone).
  marble: 'marble_01',
};

const dimsFor = (info) => info.dimensions ?? [1000, 1000];

async function fetchCached(url, path) {
  if (existsSync(path)) return readFileSync(path);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(path, buf);
  return buf;
}

export async function buildTextures({ cacheDir, outDir }) {
  const cache = join(cacheDir, 'textures');
  mkdirSync(cache, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const entries = {};
  for (const [kind, id] of Object.entries(TEXTURE_SOURCES)) {
    const files = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
    const info = await (await fetch(`https://api.polyhaven.com/info/${id}`)).json();
    const diffuse = await fetchCached(files.Diffuse['1k'].jpg.url, join(cache, `${id}-diff.jpg`));
    const normal = await fetchCached(files.nor_gl['1k'].jpg.url, join(cache, `${id}-nor.jpg`));
    const rough = await fetchCached(files.Rough['1k'].jpg.url, join(cache, `${id}-rough.jpg`));

    // Albedo → luminance detail with a mean of 0.82, matching the procedural detail maps.
    const grey = await sharp(diffuse).resize(1024, 1024).greyscale().raw().toBuffer();
    let sum = 0;
    for (const v of grey) sum += v;
    const gain = (0.82 * 255) / (sum / grey.length);
    const detail = Buffer.from(grey.map((v) => Math.min(255, Math.round(v * gain))));
    await sharp(detail, { raw: { width: 1024, height: 1024, channels: 1 } }).resize(dimsFor(info)[0] < 500 ? 512 : 1024).webp({ quality: 86, effort: 6 }).toFile(join(outDir, `${kind}-detail.webp`));
    // Fine weaves and leather grain are tiny (0.27–0.3 m scans): 512 px keeps ~0.5 mm per pixel.
    const px = dimsFor(info)[0] < 500 ? 512 : 1024;
    await sharp(normal).resize(px, px).webp({ quality: 88, effort: 6 }).toFile(join(outDir, `${kind}-normal.webp`));
    const roughGrey = await sharp(rough).resize(1024, 1024).greyscale().raw().toBuffer();
    let rsum = 0;
    for (const v of roughGrey) rsum += v;
    await sharp(roughGrey, { raw: { width: 1024, height: 1024, channels: 1 } }).resize(dimsFor(info)[0] < 500 ? 512 : 1024).webp({ quality: 72, effort: 6 }).toFile(join(outDir, `${kind}-rough.webp`));

    const dims = dimsFor(info);
    entries[kind] = {
      source: id,
      title: info.name,
      authors: Object.keys(info.authors ?? {}),
      url: `https://polyhaven.com/a/${id}`,
      license: 'CC0 1.0',
      scale: +(dims[0] / 1000).toFixed(3),
      roughnessMean: +(rsum / roughGrey.length / 255).toFixed(3),
      maps: { albedo: `textures/${kind}-detail.webp`, normal: `textures/${kind}-normal.webp`, roughness: `textures/${kind}-rough.webp` },
    };
    console.log(`  ${kind}: ${info.name} (${(dims[0] / 1000).toFixed(2)} m)`);
  }
  return entries;
}
