/**
 * Builds the photographic assets used by the renderer from licensed sources:
 * Poly Haven HDRI skies, PBR textures and models (CC0), AWS Terrain Tiles
 * (open data) and EOX Sentinel-2 cloudless 2016 imagery (CC BY 4.0).
 *
 *   node scripts/build-assets.mjs [--only=skies,terrain,textures,models]
 *
 * Sources are downloaded once into the OS temp folder; optimised results are
 * written to public/assets and the manifest to src/data/assets-manifest.json.
 * The generated files are committed, so building the site never needs network.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSkies } from './assets/skies.mjs';
import { buildTerrain } from './assets/terrain.mjs';
import { buildTextures } from './assets/textures.mjs';
import { buildModels } from './assets/models.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const cacheDir = join(tmpdir(), 'velora-asset-cache');
const manifestPath = join(root, 'src', 'data', 'assets-manifest.json');
const only = (process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? 'skies,terrain,textures,models').split(',');

mkdirSync(cacheDir, { recursive: true });
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};

if (only.includes('skies')) {
  console.log('Skies');
  manifest.skies = await buildSkies({ cacheDir, outDir: join(root, 'public', 'assets', 'sky') });
}

if (only.includes('terrain')) {
  console.log('Terrain');
  manifest.terrain = await buildTerrain({ cacheDir, outDir: join(root, 'public', 'assets', 'terrain') });
}

if (only.includes('textures')) {
  console.log('Textures');
  manifest.textures = await buildTextures({ cacheDir, outDir: join(root, 'public', 'assets', 'textures') });
}

if (only.includes('models')) {
  console.log('Models');
  const keys = process.argv.find((a) => a.startsWith('--models='))?.slice(9).split(',');
  manifest.models = { ...(keys ? manifest.models : {}), ...(await buildModels({ cacheDir, outDir: join(root, 'public', 'assets', 'models'), only: keys })) };
}

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Manifest written to ${manifestPath}`);
