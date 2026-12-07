/**
 * Model pipeline: photogrammetry / hand-modelled furniture and decor from
 * Poly Haven (CC0). Each model is downloaded as 1K glTF, simplified to a
 * triangle budget with meshoptimizer, its textures re-encoded as WebP
 * (EXT_texture_webp) and its geometry Meshopt-compressed into one GLB.
 *
 * The manifest records the bounding box (metres, glTF axes: +y up, the
 * model's front facing +z) so the runtime can fit pieces to furniture
 * footprints without loading them first.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, flatten, join as joinPrimitives, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

/** Runtime id → Poly Haven model, triangle budget and texture size. */
export const MODEL_SOURCES = {
  armchair: { id: 'modern_arm_chair_01', tris: 9000, texture: 1024 },
  'lounge-chair': { id: 'mid_century_lounge_chair', tris: 6200, texture: 1024 },
  'coffee-table': { id: 'coffee_table_round_01', tris: 4100, texture: 1024 },
  'dining-chair': { id: 'dining_chair_02', tris: 7000, texture: 1024 },
  // Leaves are many small islands: allow a larger simplification error.
  'plant-large': { id: 'potted_plant_02', tris: 14000, texture: 1024, error: 0.03 },
  'plant-small': { id: 'potted_plant_04', tris: 6100, texture: 512 },
  'vase-tall': { id: 'ceramic_vase_01', tris: 2600, texture: 512 },
  'vase-round': { id: 'ceramic_vase_02', tris: 2800, texture: 512 },
  'vase-jug': { id: 'ceramic_vase_04', tris: 2300, texture: 512 },
  sculpture: { id: 'bronze_whale_statue', tris: 3900, texture: 512 },
  cabinet: { id: 'modern_wooden_cabinet', tris: 9000, texture: 1024 },
  pendant: { id: 'modern_ceiling_lamp_01', tris: 3000, texture: 512 },
  shell: { id: 'lambis_shell', tris: 4000, texture: 512 },
};

const UA = { 'User-Agent': 'velora-asset-build' };

async function fetchCached(url, path) {
  if (existsSync(path)) return readFileSync(path);
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buf);
  return buf;
}

function triangleCount(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      tris += (idx ? idx.getCount() : prim.getAttribute('POSITION').getCount()) / 3;
    }
  }
  return Math.round(tris);
}

export async function buildModels({ cacheDir, outDir, only }) {
  mkdirSync(outDir, { recursive: true });
  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': MeshoptEncoder,
    'meshopt.decoder': MeshoptDecoder,
  });
  const entries = {};
  for (const [key, cfg] of Object.entries(MODEL_SOURCES)) {
    if (only && !only.includes(key)) continue;
    const { id } = cfg;
    const info = JSON.parse((await fetchCached(`https://api.polyhaven.com/info/${id}`, join(cacheDir, 'models', `${id}-info.json`))).toString());
    const files = JSON.parse((await fetchCached(`https://api.polyhaven.com/files/${id}`, join(cacheDir, 'models', `${id}-files.json`))).toString());
    const gltf = files.gltf['1k'].gltf;
    const dir = join(cacheDir, 'models', id);
    const gltfPath = join(dir, `${id}.gltf`);
    await fetchCached(gltf.url, gltfPath);
    for (const [rel, f] of Object.entries(gltf.include)) await fetchCached(f.url, join(dir, rel));

    const doc = await io.read(gltfPath);
    const before = triangleCount(doc);
    const ratio = Math.min(1, cfg.tris / before);
    await doc.transform(
      dedup(),
      flatten(),
      joinPrimitives(),
      weld(),
      ...(ratio < 0.98 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: cfg.error ?? 0.002 })] : []),
      prune(),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [cfg.texture, cfg.texture], quality: 82 }),
    );
    const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
    const { min, max } = getBounds(scene);
    const after = triangleCount(doc);
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    const file = `models/${key}.glb`;
    await io.write(join(outDir, `${key}.glb`), doc);
    const bytes = statSync(join(outDir, `${key}.glb`)).size;
    entries[key] = {
      source: id,
      title: info.name,
      authors: Object.keys(info.authors ?? {}),
      url: `https://polyhaven.com/a/${id}`,
      license: 'CC0 1.0',
      file,
      size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]].map((v) => +v.toFixed(4)),
      min: min.map((v) => +v.toFixed(4)),
      triangles: after,
      bytes,
    };
    console.log(`  ${key}: ${info.name} ${before} → ${after} tris, ${(bytes / 1024).toFixed(0)} KB`);
  }
  return entries;
}
