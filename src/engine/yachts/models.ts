/**
 * Photographic furniture and decor (Poly Haven CC0 models, see
 * scripts/assets/models.mjs). Interior furniture items whose type has a model
 * are rendered as instanced glTF meshes fitted to the item's footprint; small
 * decor (vases, a shell, pendant lights) dresses tables and consoles; and every
 * free-standing piece gets a soft contact shadow so it sits on the floor even
 * on tiers without ambient occlusion.
 *
 * Models load lazily, once per session, the first time an interior is built.
 * If a model fails to load the caller falls back to the procedural piece.
 */
import * as THREE from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl, modelAsset, type ModelAsset } from '@/data/assets';
import type { CompiledRoom, FurnitureItem, FurnitureType } from '../interiors/types';
import type { MaterialLibrary } from '../materials/library';

export type ModelKey =
  | 'armchair'
  | 'lounge-chair'
  | 'coffee-table'
  | 'dining-chair'
  | 'plant-large'
  | 'vase-tall'
  | 'vase-round'
  | 'vase-jug'
  | 'sculpture'
  | 'cabinet'
  | 'pendant'
  | 'shell';

interface ModelPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** Transform of the part relative to the model root. */
  matrix: THREE.Matrix4;
}

interface LoadedModel {
  asset: ModelAsset;
  parts: ModelPart[];
}

export interface ModelPlacement {
  key: ModelKey;
  matrix: THREE.Matrix4;
  /** The furniture item this placement replaces (decor has none). */
  itemId?: string;
}

const cache = new Map<ModelKey, Promise<LoadedModel>>();
let loader: Promise<GLTFLoader> | null = null;

/** The glTF loader and Meshopt decoder load on first use: exterior-only views never download them. */
function getLoader(): Promise<GLTFLoader> {
  if (loader) return loader;
  loader = Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js')]).then(
    ([{ GLTFLoader: Loader }, { MeshoptDecoder }]) => new Loader().setMeshoptDecoder(MeshoptDecoder),
  );
  // Allow a retry after a failed chunk download.
  loader.catch(() => {
    loader = null;
  });
  return loader;
}

function load(key: ModelKey): Promise<LoadedModel> {
  let p = cache.get(key);
  if (p) return p;
  const asset = modelAsset(key);
  if (!asset) return Promise.reject(new Error(`No model asset ${key}`));
  p = getLoader().then((gltfLoader) => gltfLoader.loadAsync(assetUrl(asset.file))).then((gltf) => {
    gltf.scene.updateMatrixWorld(true);
    const parts: ModelPart[] = [];
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as THREE.MeshStandardMaterial;
      for (const map of [material.map, material.normalMap, material.roughnessMap, material.aoMap]) {
        if (map) map.anisotropy = 4;
      }
      parts.push({ geometry: mesh.geometry, material, matrix: mesh.matrixWorld.clone() });
    });
    return { asset, parts };
  });
  // A failed request may succeed on a later visit (e.g. after reconnecting).
  p.catch(() => cache.delete(key));
  cache.set(key, p);
  return p;
}

/* Placement planning ----------------------------------------------------- */

const UP = new THREE.Vector3(0, 1, 0);
const tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();

/** Rooms where a swivel lounge chair suits better than a club armchair. */
const LOUNGE_ROOMS = new Set(['master', 'vip', 'office', 'observation', 'cabin']);

/**
 * World matrix placing a model (front +z, base at its bbox min y) centred on a
 * point, facing the item's front (+x in item space), scaled by `scale`.
 */
function modelMatrix(asset: ModelAsset, x: number, y: number, z: number, rot: number, scale: THREE.Vector3): THREE.Matrix4 {
  const [sx, , sz] = asset.size;
  const [mx, my, mz] = asset.min;
  // Centre the model's footprint and drop its base to y = 0, then turn +z → +x.
  const centre = new THREE.Matrix4().makeTranslation(-(mx + sx / 2), -my, -(mz + sz / 2));
  const local = new THREE.Matrix4().compose(tmpV.set(0, 0, 0), tmpQ.setFromAxisAngle(UP, Math.PI / 2), tmpS.copy(scale)).multiply(centre);
  const world = new THREE.Matrix4().compose(tmpV.set(x, y, z), tmpQ.setFromAxisAngle(UP, rot), tmpS.set(1, 1, 1));
  return world.multiply(local);
}

/** Point `along` metres along an item's width axis and `ahead` toward its front. */
function itemPoint(item: FurnitureItem, ahead: number, along: number): [number, number] {
  return [
    item.x + Math.cos(item.rot) * ahead + Math.sin(item.rot) * along,
    item.z - Math.sin(item.rot) * ahead + Math.cos(item.rot) * along,
  ];
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

export interface ModelPlan {
  /** Item ids rendered by models instead of procedural geometry. */
  replaced: Set<string>;
  placements: ModelPlacement[];
}

/**
 * Decides which interior items become models and where decor goes. Pure: needs
 * only the manifest (sizes), so it runs before any model has loaded.
 */
export function planModels(items: FurnitureItem[], floorY: number, rooms: Map<string, CompiledRoom>, decorative: boolean): ModelPlan {
  const replaced = new Set<string>();
  const placements: ModelPlacement[] = [];
  const place = (key: ModelKey, x: number, y: number, z: number, rot: number, scale: number | THREE.Vector3, itemId?: string) => {
    const asset = modelAsset(key);
    if (!asset) return false;
    const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : scale;
    placements.push({ key, matrix: modelMatrix(asset, x, y, z, rot, s), itemId });
    if (itemId) replaced.add(itemId);
    return true;
  };
  const size = (key: ModelKey) => modelAsset(key)?.size ?? [1, 1, 1];

  for (const item of items) {
    if (item.outdoor) continue;
    const room = rooms.get(item.roomId);
    const kind = room?.kind;
    switch (item.type) {
      case 'armchair':
      case 'recliner': {
        const key: ModelKey = item.type === 'recliner' || (kind && LOUNGE_ROOMS.has(kind)) ? 'lounge-chair' : 'armchair';
        const [sx, , sz] = size(key);
        // Item depth (w) runs along the model's z, width (d) along its x.
        const s = THREE.MathUtils.clamp(Math.min(item.w / sz, item.d / sx) * 1.12, 0.82, 1.02);
        place(key, item.x, floorY, item.z, item.rot, s, item.id);
        break;
      }
      case 'dining-chair': {
        const [sx, , sz] = size('dining-chair');
        const s = THREE.MathUtils.clamp(Math.min(item.w / sz, item.d / sx) * 1.1, 0.9, 1.05);
        place('dining-chair', item.x, floorY, item.z, item.rot, s, item.id);
        break;
      }
      case 'coffee-table': {
        // Convertible (lifting) tables stay procedural and undressed.
        if (item.interactive) break;
        const [sx] = size('coffee-table');
        const s = THREE.MathUtils.clamp((Math.min(item.w, item.d) * 1.3) / sx, 0.6, 0.85);
        if (place('coffee-table', item.x, floorY, item.z, item.rot, s, item.id) && decorative) {
          place('shell', item.x, floorY + size('coffee-table')[1] * s, item.z, item.rot + 0.4, 1.4);
        }
        break;
      }
      case 'plant': {
        const [sx, , sz] = size('plant-large');
        const s = THREE.MathUtils.clamp((Math.min(item.w, item.d) * 1.25) / Math.max(sx, sz), 0.75, 1.15);
        place('plant-large', item.x, floorY, item.z, hash(item.id) * Math.PI * 2, s, item.id);
        break;
      }
      case 'sculpture': {
        // Bronze piece on the procedural plinth (0.75 m).
        const [sx, , sz] = size('sculpture');
        const s = (Math.min(item.w, item.d) * 1.05) / Math.max(sx, sz);
        place('sculpture', item.x, floorY + 0.75, item.z, item.rot + Math.PI / 5, s, item.id);
        break;
      }
      case 'sideboard': {
        // The walnut cabinet replaces the sideboard body (the pop-up screen stays).
        const [sx, sy, sz] = size('cabinet');
        place('cabinet', item.x, floorY, item.z, item.rot, new THREE.Vector3(item.d / sx, 0.75 / sy, item.w / sz), item.id);
        if (decorative) {
          const [vx, vz] = itemPoint(item, -0.02, item.d / 2 - 0.22);
          place('vase-tall', vx, floorY + 0.75, vz, item.rot, 1);
        }
        break;
      }
      case 'nightstand':
        if (decorative) {
          const [vx, vz] = itemPoint(item, -0.06, (hash(item.id) > 0.5 ? 1 : -1) * item.d * 0.24);
          place('vase-jug', vx, floorY + 0.5, vz, item.rot, 0.62);
        }
        break;
      case 'console-table':
        if (decorative) {
          const [vx, vz] = itemPoint(item, 0, item.d * 0.22);
          place('vase-round', vx, floorY + 0.82, vz, item.rot, 1);
          const [wx, wz] = itemPoint(item, 0, -item.d * 0.25);
          place('vase-tall', wx, floorY + 0.82, wz, item.rot, 0.9);
        }
        break;
      case 'dining-table': {
        if (!room?.enclosed) break;
        if (decorative) place('vase-tall', item.x, floorY + 0.75, item.z, item.rot, 1);
        // Pendants hang over the table's long axis, their tops at the ceiling.
        const [, sy] = size('pendant');
        const drop = room.ceilingY - floorY;
        if (drop < 2.2) break;
        const s = Math.min(1, (drop - 1.55) / sy);
        const long = Math.max(item.w, item.d);
        const n = long > 2.6 ? 3 : 2;
        for (let i = 0; i < n; i++) {
          const t = (i / (n - 1) - 0.5) * long * 0.62;
          const [px, pz] = item.d >= item.w ? itemPoint(item, 0, t) : itemPoint(item, t, 0);
          place('pendant', px, floorY + drop - sy * s, pz, 0, s);
        }
        break;
      }
      default:
        break;
    }
  }
  return { replaced, placements };
}

/* Instancing -------------------------------------------------------------- */

/**
 * Loads the models a plan needs and returns one group of instanced meshes
 * (one InstancedMesh per model part). Rejects if any model fails to load.
 */
export async function instantiateModels(plan: ModelPlan, library: MaterialLibrary): Promise<THREE.Group> {
  const byKey = new Map<ModelKey, THREE.Matrix4[]>();
  for (const p of plan.placements) {
    const list = byKey.get(p.key) ?? [];
    list.push(p.matrix);
    byKey.set(p.key, list);
  }
  const models = await Promise.all([...byKey.keys()].map((k) => load(k).then((m) => [k, m] as const)));
  const group = new THREE.Group();
  group.name = 'models';
  const m = new THREE.Matrix4();
  for (const [key, model] of models) {
    const matrices = byKey.get(key)!;
    for (const part of model.parts) {
      library.adoptInterior(part.material as THREE.MeshStandardMaterial);
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, matrices.length);
      mesh.name = `model:${key}`;
      matrices.forEach((mat, i) => mesh.setMatrixAt(i, m.multiplyMatrices(mat, part.matrix)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return group;
}

/* Contact shadows ---------------------------------------------------------- */

const SHADOWED: Partial<Record<FurnitureType, number>> = {
  'bed-double': 1.08,
  'bed-king': 1.08,
  'bed-single': 1.08,
  sofa: 1.12,
  'sofa-l': 1.1,
  'sofa-u': 1.1,
  armchair: 1.15,
  recliner: 1.15,
  'coffee-table': 1.15,
  'dining-table': 1.15,
  'dining-chair': 1.25,
  chair: 1.25,
  desk: 1.1,
  sideboard: 1.1,
  nightstand: 1.2,
  'console-table': 1.15,
  piano: 1.1,
  plant: 1.3,
  sculpture: 1.2,
  'bar-stool': 1.3,
  'helm-seat': 1.2,
  'chart-table': 1.1,
  'massage-table': 1.1,
  wardrobe: 1.04,
  bench: 1.15,
  vanity: 1.06,
  bathtub: 1.06,
};

let blobTexture: THREE.Texture | null = null;

function blob(): THREE.Texture {
  if (blobTexture) return blobTexture;
  // Soft rounded-rectangle falloff (a box blurred by its own size).
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = Math.abs((x + 0.5) / size - 0.5) * 2;
      const v = Math.abs((y + 0.5) / size - 0.5) * 2;
      const f = (t: number) => 1 - THREE.MathUtils.smoothstep(t, 0.55, 1);
      const a = f(u) * f(v);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 0;
      data[i + 3] = Math.round(a * 255);
    }
  }
  blobTexture = new THREE.DataTexture(data, size, size);
  blobTexture.needsUpdate = true;
  blobTexture.magFilter = THREE.LinearFilter;
  blobTexture.minFilter = THREE.LinearFilter;
  return blobTexture;
}

/** One instanced quad per free-standing interior item: a soft occlusion pool on the floor. */
export function buildContactShadows(items: FurnitureItem[], floorY: number, strength = 0.5): THREE.InstancedMesh | null {
  const list = items.filter((i) => !i.outdoor && SHADOWED[i.type]);
  if (!list.length) return null;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: blob(),
    transparent: true,
    opacity: strength,
    depthWrite: false,
    color: 0x000000,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  mat.userData.owned = true;
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  mesh.name = 'contact-shadows';
  mesh.renderOrder = 1;
  const m = new THREE.Matrix4();
  list.forEach((item, i) => {
    const grow = SHADOWED[item.type]!;
    m.compose(
      tmpV.set(item.x, floorY + 0.014, item.z),
      tmpQ.setFromAxisAngle(UP, item.rot),
      tmpS.set(item.w * grow + 0.12, 1, item.d * grow + 0.12),
    );
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
