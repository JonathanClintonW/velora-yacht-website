/**
 * Procedural furniture. Each furniture type is composed from rounded boxes,
 * lathes and rods in local space (front facing +x, base at y = 0) and merged
 * per material. Interactive pieces are returned as separate animated objects.
 */
import * as THREE from 'three';
import type { FurnitureItem } from '../interiors/types';
import type { MaterialLibrary, SurfaceKey } from '../materials/library';
import { box, cylinder, GeometryBucket, lathe, placementMatrix, rod, roundedBox, sphere, type Placement } from '../geometry/kit';

export type InteractiveFurnitureKind = 'screen' | 'table' | 'loungers' | 'console';

export interface InteractiveFurniture {
  id: string;
  kind: InteractiveFurnitureKind;
  roomId: string;
  object: THREE.Object3D;
  amount: number;
  target: number;
  apply(amount: number): void;
}

interface Ctx {
  item: FurnitureItem;
  floorY: number;
  bucket: GeometryBucket;
  detail: number;
  outdoor: boolean;
  itemMatrix: THREE.Matrix4;
}

const tmp = new THREE.Matrix4();

function part(ctx: Ctx, key: SurfaceKey, geo: THREE.BufferGeometry, local: Placement = {}): void {
  tmp.multiplyMatrices(ctx.itemMatrix, placementMatrix(local));
  ctx.bucket.add(key, geo, tmp.clone());
}

const seg = (ctx: Ctx, base: number) => Math.max(6, Math.round(base * ctx.detail));

function upholsteryKey(ctx: Ctx): SurfaceKey {
  return ctx.outdoor ? 'extUpholstery' : 'upholstery';
}

/**
 * Upholstered sofa: recessed plinth, platform, rounded arms, a back frame and
 * loose seat / back cushions split every ~0.9 m, plus accent scatter cushions.
 * `x0` shifts the body along local x (used by the L-shaped variant).
 */
function sofa(ctx: Ctx, w: number, d: number, x0 = 0, arms: [boolean, boolean] = [true, true]) {
  const up = upholsteryKey(ctx);
  const det = ctx.detail;
  const arm = 0.17;
  const plinth = 0.07;
  const left = arms[0] ? arm : 0;
  const right = arms[1] ? arm : 0;
  const inner = d - left - right;
  const zc = (left - right) / 2;
  part(ctx, 'darkMetal', box(w - 0.12, plinth, d - 0.12), { x: x0, y: plinth / 2 });
  part(ctx, up, roundedBox(w - 0.02, 0.2, inner + 0.02, 0.025, det), { x: x0, y: plinth + 0.1, z: zc });
  part(ctx, up, roundedBox(0.2, 0.74 - plinth, d, 0.05, det), { x: x0 - w / 2 + 0.1, y: plinth + (0.74 - plinth) / 2 });
  for (const [on, s] of [[arms[0], -1], [arms[1], 1]] as const) {
    if (on) part(ctx, up, roundedBox(w, 0.62 - plinth, arm, 0.06, det), { x: x0, y: plinth + (0.62 - plinth) / 2, z: s * (d / 2 - arm / 2) });
  }
  const n = Math.max(1, Math.round(inner / 0.9));
  const len = inner / n;
  for (let i = 0; i < n; i++) {
    const z = zc - inner / 2 + len * (i + 0.5);
    // Seat cushion (slightly crowned) and a back cushion leaning against the frame.
    part(ctx, up, roundedBox(w - 0.22, 0.15, len - 0.012, 0.065, det), { x: x0 + 0.1, y: plinth + 0.2 + 0.075, z });
    part(ctx, up, roundedBox(0.2, 0.42, len - 0.016, 0.085, det), { x: x0 - w / 2 + 0.3, y: plinth + 0.2 + 0.15 + 0.2, z, rz: 0.13 });
  }
  if (det >= 0.7 && d > 1.5) {
    for (const s of [-1, 1]) {
      if ((s < 0 && !arms[0]) || (s > 0 && !arms[1])) continue;
      part(ctx, ctx.outdoor ? up : 'furniture', roundedBox(0.13, 0.42, 0.44, 0.065, det), {
        x: x0 - w / 2 + 0.44,
        y: plinth + 0.35 + 0.2,
        z: s * (d / 2 - (s < 0 ? left : right) - 0.3),
        rz: 0.22,
        ry: s * 0.18,
      });
    }
  }
}

function legs(ctx: Ctx, key: SurfaceKey, w: number, d: number, h: number, r = 0.022, inset = 0.06) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(ctx, key, cylinder(r, r * 0.8, h, seg(ctx, 8)), { x: sx * (w / 2 - inset), y: h / 2, z: sz * (d / 2 - inset) });
}

function table(ctx: Ctx, w: number, d: number, h: number, top: SurfaceKey, base: SurfaceKey, oval = false) {
  const t = 0.045;
  if (oval) {
    const shape = new THREE.Shape();
    shape.absellipse(0, 0, w / 2, d / 2, 0, Math.PI * 2, false, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: seg(ctx, 24) });
    geo.rotateX(-Math.PI / 2);
    part(ctx, top, geo, { y: h - t });
  } else {
    part(ctx, top, roundedBox(w, t, d, 0.015, ctx.detail), { y: h - t / 2 });
  }
  if (Math.max(w, d) > 1.6) {
    const along = d > w;
    for (const s of [-1, 1]) {
      const p = lathe(
        [
          [0.22, 0],
          [0.22, 0.03],
          [0.05, 0.08],
          [0.05, h - t - 0.05],
          [0.12, h - t],
        ],
        seg(ctx, 16),
      );
      part(ctx, base, p, along ? { z: s * d * 0.28 } : { x: s * w * 0.28 });
    }
  } else {
    part(
      ctx,
      base,
      lathe(
        [
          [Math.min(w, d) * 0.32, 0],
          [Math.min(w, d) * 0.32, 0.03],
          [0.05, 0.08],
          [0.05, h - t],
        ],
        seg(ctx, 16),
      ),
    );
  }
}

function plant(ctx: Ctx, size: number) {
  part(
    ctx,
    'ceramic',
    lathe(
      [
        [0, 0],
        [size * 0.32, 0],
        [size * 0.4, size * 0.55],
        [size * 0.36, size * 0.6],
        [0, size * 0.6],
      ],
      seg(ctx, 16),
    ),
  );
  const leaves = ctx.detail >= 0.9 ? 6 : 3;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2;
    part(ctx, 'plant', sphere(size * 0.32, seg(ctx, 10), seg(ctx, 8)), {
      x: Math.cos(a) * size * 0.16,
      y: size * (1.1 + (i % 2) * 0.35),
      z: Math.sin(a) * size * 0.16,
      sy: 1.3,
    });
  }
}

function lamp(ctx: Ctx, x: number, z: number, y: number) {
  part(
    ctx,
    'decor',
    lathe(
      [
        [0.07, 0],
        [0.07, 0.02],
        [0.012, 0.04],
        [0.012, 0.32],
      ],
      seg(ctx, 12),
    ),
    { x, y, z },
  );
  part(ctx, 'linen', cylinder(0.1, 0.14, 0.18, seg(ctx, 16), true), { x, y: y + 0.38, z });
}

/**
 * Builds one furniture item into the merge bucket. With `modelled`, the item is
 * rendered by a glTF model (see models.ts) and only the parts the model lacks
 * are built: the plinth under a sculpture and a sideboard's pop-up screen.
 */
export function buildFurnitureItem(
  item: FurnitureItem,
  floorY: number,
  bucket: GeometryBucket,
  library: MaterialLibrary,
  detail: number,
  modelled = false,
): InteractiveFurniture | null {
  const itemMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(item.x, floorY, item.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), item.rot),
    new THREE.Vector3(1, 1, 1),
  );
  const ctx: Ctx = { item, floorY, bucket, detail, outdoor: item.outdoor, itemMatrix };
  const { w, d } = item;
  const up = upholsteryKey(ctx);

  if (modelled) {
    if (item.type === 'sculpture') {
      part(ctx, 'marble', box(Math.min(w, d) * 0.62, 0.75, Math.min(w, d) * 0.62), { y: 0.375 });
      return null;
    }
    if (item.type !== 'sideboard') return null;
  }

  switch (item.type) {
    case 'bed-double':
    case 'bed-king':
    case 'bed-single': {
      // Recessed plinth, upholstered base, mattress, duvet, channel-tufted headboard.
      const hb = 0.12;
      const body = w - hb;
      const bx = -w / 2 + hb + body / 2;
      part(ctx, 'darkMetal', box(body - 0.2, 0.08, d - 0.2), { x: bx, y: 0.04 });
      part(ctx, 'upholstery', roundedBox(body, 0.24, d, 0.03, detail), { x: bx, y: 0.2 });
      part(ctx, 'linen', roundedBox(body - 0.06, 0.2, d - 0.06, 0.06, detail), { x: bx, y: 0.42 });
      // Duvet over the lower three quarters, overhanging the mattress sides.
      const duvet = (body - 0.06) * 0.74;
      part(ctx, 'linen', roundedBox(duvet, 0.08, d + 0.03, 0.04, detail), { x: w / 2 - 0.03 - duvet / 2, y: 0.53 });
      part(ctx, 'furniture', roundedBox(0.48, 0.09, d + 0.07, 0.035, detail), { x: w / 2 - 0.36, y: 0.55 });
      // Headboard: backing panel and vertical channels.
      const hbH = item.type === 'bed-single' ? 0.95 : 1.2;
      part(ctx, 'wood', box(0.04, hbH, d + 0.08), { x: -w / 2 + 0.02, y: hbH / 2 });
      const channels = Math.max(3, Math.round((d + 0.04) / 0.24));
      const cw = (d + 0.04) / channels;
      for (let i = 0; i < channels; i++) {
        part(ctx, 'upholstery', roundedBox(0.08, hbH - 0.16, cw - 0.012, 0.035, detail), {
          x: -w / 2 + 0.08,
          y: 0.1 + (hbH - 0.16) / 2,
          z: -(d + 0.04) / 2 + cw * (i + 0.5),
        });
      }
      // Pillows: sleeping pillows flat, euro squares leaning on the headboard.
      const pairs = d > 1.2 ? 2 : 1;
      for (let i = 0; i < pairs; i++) {
        const z = pairs === 1 ? 0 : (i - 0.5) * d * 0.5;
        const pw = Math.min(0.68, d * 0.46);
        part(ctx, 'linen', roundedBox(0.15, 0.58, pw, 0.07, detail), { x: -w / 2 + hb + 0.13, y: 0.78, z, rz: 0.32 });
        part(ctx, 'linen', roundedBox(0.42, 0.14, pw - 0.04, 0.065, detail), { x: -w / 2 + hb + 0.42, y: 0.6, z });
      }
      if (detail >= 0.7) part(ctx, 'furniture', roundedBox(0.14, 0.3, Math.min(0.5, d * 0.3), 0.06, detail), { x: -w / 2 + hb + 0.6, y: 0.66, rz: 0.4 });
      return null;
    }
    case 'bunk': {
      for (const y of [0.25, 1.25]) {
        part(ctx, 'wood', box(w, 0.08, d), { y });
        part(ctx, 'linen', roundedBox(w - 0.06, 0.16, d - 0.06, 0.05, detail), { y: y + 0.12 });
      }
      for (const sx of [-1, 1]) part(ctx, 'wood', box(0.05, 1.75, 0.05), { x: sx * (w / 2 - 0.03), y: 0.875, z: d / 2 - 0.03 });
      return null;
    }
    case 'bench':
      // Upholstered top on a slim wooden frame.
      part(ctx, 'wood', box(w - 0.04, 0.03, d - 0.04), { y: 0.3 });
      legs(ctx, 'wood', w - 0.04, d - 0.04, 0.3, 0.018, 0.05);
      part(ctx, 'upholstery', roundedBox(w, 0.13, d, 0.045, detail), { y: 0.38 });
      return null;
    case 'nightstand':
      part(ctx, 'wood', roundedBox(w, 0.5, d, 0.015, detail), { y: 0.25 });
      if (detail >= 0.7) lamp(ctx, 0, 0, 0.5);
      return null;
    case 'wardrobe':
      part(ctx, 'wood', box(w, 2.02, d), { y: 1.01 });
      for (let z = -d / 2 + 0.55; z < d / 2 - 0.2; z += 0.55) part(ctx, 'decor', box(0.03, 0.5, 0.015), { x: w / 2 + 0.01, y: 1.05, z });
      return null;
    case 'desk':
      part(ctx, 'wood', roundedBox(w, 0.04, d, 0.01, detail), { y: 0.74 });
      part(ctx, 'wood', box(w, 0.72, 0.04), { y: 0.36, z: -d / 2 + 0.02 });
      part(ctx, 'wood', box(w, 0.72, 0.04), { y: 0.36, z: d / 2 - 0.02 });
      if (detail >= 0.7) lamp(ctx, -w / 4, d / 3, 0.76);
      return null;
    case 'chair':
    case 'dining-chair':
      part(ctx, up, roundedBox(0.46, 0.08, 0.46, 0.03, detail), { y: 0.47 });
      part(ctx, up, roundedBox(0.07, 0.5, 0.44, 0.03, detail), { x: -0.2, y: 0.76, rz: 0.08 });
      legs(ctx, item.type === 'chair' ? 'decor' : 'wood', 0.42, 0.42, 0.44, 0.016, 0.04);
      return null;
    case 'armchair':
    case 'recliner': {
      const key: SurfaceKey = item.type === 'recliner' ? 'upholstery' : up;
      part(ctx, key, roundedBox(w * 0.8, 0.36, d * 0.92, 0.07, detail), { x: 0.04, y: 0.2 });
      part(ctx, key, roundedBox(0.2, 0.7, d * 0.92, 0.07, detail), { x: -w / 2 + 0.12, y: 0.4, rz: item.type === 'recliner' ? 0.25 : 0.08 });
      for (const s of [-1, 1]) part(ctx, key, roundedBox(w * 0.85, 0.5, 0.14, 0.05, detail), { y: 0.26, z: s * (d / 2 - 0.07) });
      return null;
    }
    case 'sofa':
    case 'outdoor-sofa':
      sofa(ctx, w, d);
      return null;
    case 'sofa-l':
    case 'sofa-u': {
      // Main sofa against the back of the footprint, chaise running forward at +z.
      const main = 0.95;
      const chaise = 0.92;
      sofa(ctx, main, d, -w / 2 + main / 2);
      const len = w - main;
      const cx = -w / 2 + main + len / 2;
      const cz = d / 2 - chaise / 2;
      part(ctx, 'darkMetal', box(len - 0.06, 0.07, chaise - 0.12), { x: cx - 0.03, y: 0.035, z: cz });
      part(ctx, up, roundedBox(len + 0.02, 0.2, chaise - 0.17, 0.025, detail), { x: cx - 0.01, y: 0.17, z: cz - 0.085 });
      part(ctx, up, roundedBox(len, 0.55, 0.17, 0.06, detail), { x: cx, y: 0.345, z: d / 2 - 0.085 });
      part(ctx, up, roundedBox(len - 0.02, 0.15, chaise - 0.19, 0.065, detail), { x: cx - 0.01, y: 0.345, z: cz - 0.09 });
      return null;
    }
    case 'coffee-table':
    case 'outdoor-table':
    case 'dining-table': {
      if (item.type === 'dining-table') {
        table(ctx, w, d, 0.75, 'wood', 'decor', d > 2.4);
        return null;
      }
      // Convertible tables lift from coffee to dining height.
      const group = new THREE.Group();
      const topKey: SurfaceKey = item.type === 'outdoor-table' ? 'deck' : 'marble';
      const top = new THREE.Mesh(roundedBox(w, 0.04, d, 0.015, detail), library.get(topKey));
      const column = new THREE.Mesh(box(Math.min(w, d) * 0.5, 1, Math.min(w, d) * 0.5), library.get(item.type === 'outdoor-table' ? 'railing' : 'decor'));
      const baseMesh = new THREE.Mesh(roundedBox(Math.min(w, d) * 0.7, 0.04, Math.min(w, d) * 0.7, 0.01, detail), library.get('decor'));
      baseMesh.position.y = 0.02;
      group.add(top, column, baseMesh);
      group.applyMatrix4(itemMatrix);
      group.traverse((o) => {
        o.castShadow = true;
        o.receiveShadow = true;
      });
      const low = item.type === 'outdoor-table' ? 0.45 : 0.4;
      const high = 0.74;
      const handle: InteractiveFurniture = {
        id: item.interactive ?? item.id,
        kind: 'table',
        roomId: item.roomId,
        object: group,
        amount: 0,
        target: 0,
        apply(amount) {
          handle.amount = amount;
          const hgt = low + (high - low) * amount;
          top.position.y = hgt - 0.02;
          column.scale.y = Math.max(0.01, hgt - 0.06);
          column.position.y = 0.04 + (hgt - 0.06) / 2;
        },
      };
      handle.apply(0);
      if (!item.interactive) {
        bucketFromGroup(group, bucket);
        return null;
      }
      return handle;
    }
    case 'sideboard':
    case 'tv':
    case 'cinema-screen': {
      if (item.type === 'sideboard' && !modelled) {
        part(ctx, 'wood', roundedBox(w, 0.72, d, 0.01, detail), { y: 0.36 });
        part(ctx, 'marble', box(w + 0.02, 0.03, d + 0.02), { y: 0.735 });
      }
      const group = new THREE.Group();
      const screenW = item.type === 'cinema-screen' ? d * 0.96 : item.type === 'tv' ? d * 0.95 : Math.min(1.5, d * 0.85);
      const screenH = item.type === 'cinema-screen' ? Math.min(2.0, screenW * 0.5) : screenW * 0.56;
      const baseY = item.type === 'cinema-screen' ? 0.5 : item.type === 'tv' ? 1.05 : 0.78;
      const frame = new THREE.Mesh(box(0.05, screenH + 0.04, screenW + 0.04), library.get('darkMetal'));
      const material = (library.get('screen') as THREE.ShaderMaterial).clone();
      material.uniforms = { uTime: library.screenUniforms.uTime, uOn: { value: 0 } };
      const screenGeo = new THREE.PlaneGeometry(screenW, screenH);
      screenGeo.rotateY(Math.PI / 2);
      const screen = new THREE.Mesh(screenGeo, material);
      screen.position.x = 0.027;
      const inner = new THREE.Group();
      inner.add(frame, screen);
      group.add(inner);
      group.applyMatrix4(itemMatrix);
      const rise = item.type === 'sideboard';
      const handle: InteractiveFurniture = {
        id: item.interactive ?? item.id,
        kind: 'screen',
        roomId: item.roomId,
        object: group,
        amount: 0,
        target: 0,
        apply(amount) {
          handle.amount = amount;
          material.uniforms.uOn!.value = amount;
          // Pop-up televisions rise from the sideboard.
          if (rise) {
            inner.position.y = baseY - 0.05 + (screenH / 2 + 0.05) * amount;
            inner.visible = amount > 0.02;
          } else inner.position.y = baseY + screenH / 2;
        },
      };
      handle.apply(0);
      return handle;
    }
    case 'counter':
    case 'island': {
      part(ctx, 'ceiling', box(w, 0.86, d), { y: 0.43 });
      part(ctx, 'marble', box(w + 0.03, 0.04, d + 0.03), { y: 0.88 });
      if (detail >= 0.7) {
        part(ctx, 'darkMetal', box(0.5, 0.01, 0.6), { y: 0.905, z: -d / 4 });
        part(ctx, 'decor', box(0.4, 0.01, 0.4), { y: 0.903, z: d / 4 });
      }
      if (item.type === 'counter' && d > 1.4) part(ctx, 'wood', box(0.35, 0.7, d * 0.9), { x: -w / 2 + 0.17, y: 1.85 });
      return null;
    }
    case 'fridge':
      part(ctx, 'railing', roundedBox(w, 1.98, d, 0.02, detail), { y: 0.99 });
      part(ctx, 'darkMetal', box(0.02, 1.2, 0.03), { x: w / 2 + 0.01, y: 1.1, z: d / 2 - 0.08 });
      return null;
    case 'vanity': {
      part(ctx, 'wood', box(w, 0.5, d), { y: 0.55 });
      part(ctx, 'marble', box(w + 0.02, 0.04, d + 0.04), { y: 0.82 });
      const basins = d > 1.3 ? 2 : 1;
      for (let i = 0; i < basins; i++) {
        const z = basins === 1 ? 0 : (i - 0.5) * d * 0.5;
        part(
          ctx,
          'ceramic',
          lathe(
            [
              [0, 0],
              [0.16, 0.01],
              [0.2, 0.12],
              [0.19, 0.13],
              [0.15, 0.03],
              [0, 0.03],
            ],
            seg(ctx, 18),
          ),
          { y: 0.84, z },
        );
        part(ctx, 'decor', rod(new THREE.Vector3(-0.2, 0.84, z), new THREE.Vector3(-0.2, 1.06, z), 0.012, 6), {});
      }
      // Backlit mirror: the LED halo glows around its edge.
      part(ctx, 'mirror', box(0.02, 0.85, d * 0.9), { x: -w / 2 + 0.022, y: 1.55 });
      part(ctx, 'ambient', box(0.006, 0.89, d * 0.9 + 0.04), { x: -w / 2 + 0.006, y: 1.55 });
      return null;
    }
    case 'shower': {
      part(ctx, 'ceramic', box(w, 0.04, d), { y: 0.02 });
      const glass = new THREE.PlaneGeometry(d, 2.0);
      glass.rotateY(Math.PI / 2);
      part(ctx, 'railGlass', glass, { x: w / 2, y: 1.04 });
      const glass2 = new THREE.PlaneGeometry(w, 2.0);
      part(ctx, 'railGlass', glass2, { y: 1.04, z: d / 2 });
      part(ctx, 'decor', cylinder(0.12, 0.12, 0.02, seg(ctx, 16)), { x: -w / 2 + 0.3, y: 2.05 });
      return null;
    }
    case 'toilet':
      part(ctx, 'ceramic', roundedBox(0.55, 0.4, 0.38, 0.12, detail), { x: 0.05, y: 0.2 });
      part(ctx, 'ceramic', roundedBox(0.18, 0.42, 0.42, 0.04, detail), { x: -0.25, y: 0.55 });
      return null;
    case 'bathtub':
      part(ctx, 'ceramic', roundedBox(w, 0.56, d, Math.min(0.25, d * 0.3), detail), { y: 0.28 });
      part(ctx, 'mirror', roundedBox(w - 0.16, 0.02, d - 0.16, Math.min(0.2, d * 0.25), detail), { y: 0.5 });
      return null;
    case 'helm-console': {
      part(ctx, 'darkMetal', roundedBox(w * 0.9, 0.85, d, 0.04, detail), { y: 0.425 });
      const group = new THREE.Group();
      const material = (library.get('screen') as THREE.ShaderMaterial).clone();
      material.uniforms = { uTime: library.screenUniforms.uTime, uOn: { value: 0.35 } };
      const n = Math.max(1, Math.min(4, Math.floor(d / 0.7)));
      for (let i = 0; i < n; i++) {
        const geo = new THREE.PlaneGeometry(Math.min(0.6, (d * 0.85) / n), 0.36);
        geo.rotateY(Math.PI / 2);
        geo.rotateZ(-0.45);
        const scr = new THREE.Mesh(geo, material);
        scr.position.set(0.04, 0.98, (i - (n - 1) / 2) * ((d * 0.9) / n));
        group.add(scr);
      }
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 8, seg(ctx, 24)), library.get('decor'));
      wheel.rotation.set(0, Math.PI / 2, 0);
      wheel.rotateX(-0.5);
      wheel.position.set(0.3, 0.98, 0);
      group.add(wheel);
      group.applyMatrix4(itemMatrix);
      const handle: InteractiveFurniture = {
        id: item.interactive ?? item.id,
        kind: 'console',
        roomId: item.roomId,
        object: group,
        amount: 0,
        target: 0,
        apply(amount) {
          handle.amount = amount;
          material.uniforms.uOn!.value = 0.35 + 0.65 * amount;
        },
      };
      handle.apply(0);
      return handle;
    }
    case 'helm-seat':
      part(ctx, 'decor', cylinder(0.05, 0.12, 0.45, seg(ctx, 12)), { y: 0.225 });
      for (let z = -d / 2 + 0.31; z <= d / 2 - 0.3 + 1e-3; z += 0.62) {
        part(ctx, up, roundedBox(0.55, 0.12, 0.56, 0.05, detail), { y: 0.52, z });
        part(ctx, up, roundedBox(0.12, 0.6, 0.54, 0.05, detail), { x: -0.24, y: 0.85, z });
      }
      return null;
    case 'chart-table':
      part(ctx, 'wood', box(w, 0.86, d), { y: 0.43 });
      part(ctx, 'screen', box(w * 0.7, 0.01, d * 0.7), { y: 0.865 });
      return null;
    case 'treadmill':
      part(ctx, 'rubber', roundedBox(w, 0.18, d, 0.04, detail), { y: 0.09 });
      for (const s of [-1, 1]) part(ctx, 'darkMetal', box(0.05, 1.1, 0.05), { x: w / 2 - 0.15, y: 0.6, z: s * (d / 2 - 0.05) });
      part(ctx, 'darkMetal', roundedBox(0.2, 0.3, d, 0.03, detail), { x: w / 2 - 0.15, y: 1.2 });
      return null;
    case 'weight-bench':
      part(ctx, 'upholstery', roundedBox(w, 0.08, d, 0.03, detail), { y: 0.46 });
      legs(ctx, 'darkMetal', w, d, 0.42, 0.025, 0.1);
      return null;
    case 'weight-rack':
      part(ctx, 'darkMetal', box(w, 0.05, d), { y: 0.5 });
      part(ctx, 'darkMetal', box(w, 0.05, d), { y: 1.0 });
      for (let z = -d / 2 + 0.1; z < d / 2; z += 0.2) part(ctx, 'rubber', cylinder(0.06, 0.06, 0.2, 10), { y: 0.6, z, rz: Math.PI / 2 });
      legs(ctx, 'darkMetal', w, d, 1.1, 0.02, 0.03);
      return null;
    case 'massage-table':
      part(ctx, 'upholstery', roundedBox(w, 0.1, d, 0.04, detail), { y: 0.72 });
      legs(ctx, 'wood', w, d, 0.68, 0.03, 0.12);
      return null;
    case 'sauna': {
      part(ctx, 'wood', box(w, 2.05, 0.06), { y: 1.025, z: -d / 2 + 0.03 });
      part(ctx, 'wood', box(w, 2.05, 0.06), { y: 1.025, z: d / 2 - 0.03 });
      part(ctx, 'wood', box(0.06, 2.05, d), { x: -w / 2 + 0.03, y: 1.025 });
      part(ctx, 'wood', box(w, 0.06, d), { y: 2.05 });
      part(ctx, 'wood', box(w * 0.45, 0.06, d - 0.12), { x: -w * 0.2, y: 0.45 });
      part(ctx, 'wood', box(w * 0.3, 0.06, d - 0.12), { x: -w * 0.33, y: 0.85 });
      const front = new THREE.PlaneGeometry(d, 2.0);
      front.rotateY(Math.PI / 2);
      part(ctx, 'railGlass', front, { x: w / 2, y: 1.0 });
      return null;
    }
    case 'lounger': {
      const frameKey: SurfaceKey = item.outdoor ? 'railing' : 'wood';
      part(ctx, frameKey, roundedBox(w, 0.05, d, 0.02, detail), { y: 0.3 });
      legs(ctx, frameKey, w, d, 0.28, 0.015, 0.08);
      part(ctx, up, roundedBox(w * 0.62, 0.08, d - 0.04, 0.035, detail), { x: w * 0.17, y: 0.37 });
      // Adjustable backrest (interactive when tagged).
      const group = new THREE.Group();
      const back = new THREE.Mesh(roundedBox(w * 0.36, 0.08, d - 0.04, 0.035, detail), library.get(up));
      back.position.set(w * 0.18, 0, 0);
      const pivotGroup = new THREE.Group();
      pivotGroup.position.set(-w / 2 + w * 0.02, 0.37, 0);
      pivotGroup.add(back);
      group.add(pivotGroup);
      group.applyMatrix4(itemMatrix);
      back.castShadow = true;
      const handle: InteractiveFurniture = {
        id: item.interactive ?? item.id,
        kind: 'loungers',
        roomId: item.roomId,
        object: group,
        amount: 0,
        target: 0,
        apply(amount) {
          handle.amount = amount;
          pivotGroup.rotation.z = -(0.08 + amount * 0.85);
        },
      };
      handle.apply(0.6);
      return handle;
    }
    case 'bar-counter': {
      part(ctx, item.outdoor ? 'superstructure' : 'wood', roundedBox(w, 1.02, d, 0.02, detail), { y: 0.51 });
      part(ctx, 'marble', box(w + 0.1, 0.05, d + 0.04), { x: 0.05, y: 1.045 });
      part(ctx, 'ambient', box(0.01, 0.02, d - 0.1), { x: w / 2 + 0.06, y: 0.98 });
      return null;
    }
    case 'bar-stool':
      part(
        ctx,
        'decor',
        lathe(
          [
            [0.2, 0],
            [0.2, 0.02],
            [0.03, 0.05],
            [0.03, 0.66],
          ],
          seg(ctx, 14),
        ),
      );
      part(ctx, up, cylinder(0.2, 0.18, 0.08, seg(ctx, 18)), { y: 0.7 });
      return null;
    case 'plant':
      plant(ctx, Math.min(w, d) * 1.4);
      return null;
    case 'sculpture':
      part(
        ctx,
        'decor',
        lathe(
          [
            [0, 0],
            [0.28, 0],
            [0.3, 0.06],
            [0.12, 0.3],
            [0.3, 0.75],
            [0.08, 1.2],
            [0.18, 1.45],
            [0, 1.55],
          ],
          seg(ctx, 24),
        ),
      );
      return null;
    case 'rug':
      part(ctx, item.outdoor ? 'extUpholstery' : 'furniture', roundedBox(w, 0.012, d, 0.005, 0), { y: 0.006 });
      return null;
    case 'telescope':
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        part(ctx, 'decor', rod(new THREE.Vector3(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25), new THREE.Vector3(0, 1.1, 0), 0.012, 6));
      }
      part(ctx, 'decor', cylinder(0.06, 0.08, 0.9, seg(ctx, 14)), { y: 1.2, rz: 1.1 });
      return null;
    case 'shelving':
      part(ctx, 'wood', box(w, 2.0, 0.03), { y: 1.0, z: -d / 2 });
      part(ctx, 'wood', box(w, 2.0, 0.03), { y: 1.0, z: d / 2 });
      for (let y = 0.05; y <= 2.0; y += 0.45) part(ctx, 'wood', box(w, 0.025, d), { y });
      return null;
    case 'workbench':
      part(ctx, 'wood', box(w, 0.05, d), { y: 0.92 });
      legs(ctx, 'darkMetal', w, d, 0.9, 0.025, 0.05);
      return null;
    case 'console-table':
      part(ctx, 'wood', box(w, 0.04, d), { y: 0.8 });
      legs(ctx, 'decor', w, d, 0.78, 0.015, 0.04);
      return null;
    case 'piano': {
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2, -d / 2);
      shape.lineTo(w / 2, -d / 2);
      shape.lineTo(w / 2, d / 2 - 0.4);
      shape.quadraticCurveTo(w / 2, d / 2, w / 2 - 0.4, d / 2);
      shape.quadraticCurveTo(-w / 4, d / 2 - 0.3, -w / 2, d / 2 - 0.1);
      shape.lineTo(-w / 2, -d / 2);
      const body = new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: false, curveSegments: seg(ctx, 12) });
      body.rotateX(-Math.PI / 2);
      part(ctx, 'darkMetal', body, { y: 0.62 });
      legs(ctx, 'darkMetal', w * 0.8, d * 0.8, 0.62, 0.04, 0.1);
      part(ctx, 'ceramic', box(0.16, 0.03, d * 0.95), { x: w / 2 + 0.06, y: 0.72 });
      return null;
    }
    default:
      part(ctx, 'wood', box(w, item.h, d), { y: item.h / 2 });
      return null;
  }
}

/** Moves the meshes of a non-interactive group into a merge bucket. */
function bucketFromGroup(group: THREE.Group, bucket: GeometryBucket): void {
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const key = (mesh.material as THREE.Material).userData.surfaceKey as SurfaceKey | undefined;
    bucket.add(key ?? 'wood', mesh.geometry.clone(), mesh.matrixWorld.clone());
    mesh.geometry.dispose();
  });
}
