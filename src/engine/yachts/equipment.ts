/**
 * Exterior equipment and mechanical detail: pools, jacuzzis, helideck, sun
 * pads, tenders and personal watercraft, masts with radar and domes,
 * hardtops, sunshades, cranes, windshields, running gear and deck hardware.
 */
import * as THREE from 'three';
import type { ExteriorFeature, HullParams, Vec2 } from '@/types/spatial';
import { HullModel } from '../geometry/hullModel';
import { buildHullMesh, hullWindowPatch } from '../geometry/hullMesh';
import { box, cylinder, ellipseLoft, GeometryBucket, lathe, rod, roundedBox, sphere, tube } from '../geometry/kit';
import type { CompiledDeck, HullWindow } from '../interiors/types';
import type { MaterialLibrary } from '../materials/library';

export interface AnimatedPart {
  id: string;
  kind: string;
  roomId: string | null;
  object: THREE.Object3D;
  amount: number;
  target: number;
  apply(amount: number): void;
}

/* ------------------------------------------------------------------ */
/* Tender                                                              */
/* ------------------------------------------------------------------ */

const tenderCache = new Map<string, THREE.BufferGeometry>();

export function tenderHullParams(length: number): HullParams {
  return {
    length,
    beam: length * 0.38,
    draft: length * 0.06,
    freeboard: length * 0.11,
    sheerAft: -length * 0.01,
    sheerFwd: length * 0.03,
    bowRake: length * 0.12,
    stemFootHeight: length * 0.02,
    entry: 0.5,
    transomBeam: 0.9,
    transomRake: 0.02,
    keelAft: -length * 0.03,
    style: 'planing',
    bow: 'raked',
    flare: 0.5,
    tumblehome: 0,
    bowFullness: 0.55,
    bootstripe: { y: 0.05, height: 0.03 },
  };
}

/** Shared tender hull geometry (also used for moored boats in marina backdrops). */
export function tenderGeometry(length: number, detail = 1): THREE.BufferGeometry {
  const key = `${length.toFixed(2)}:${detail}`;
  let geo = tenderCache.get(key);
  if (!geo) {
    const model = new HullModel(tenderHullParams(length));
    const mesh = buildHullMesh(model, { stations: Math.round(28 * detail), sections: Math.round(10 * detail), openings: [] });
    geo = mesh.shell;
    // Close the transom into the same geometry for simplicity.
    const merged = new THREE.BufferGeometry();
    const parts = [mesh.shell, mesh.transom];
    const pos: number[] = [];
    const idx: number[] = [];
    let offset = 0;
    for (const p of parts) {
      const arr = p.attributes.position!.array as Float32Array;
      pos.push(...arr);
      for (const i of Array.from(p.index!.array)) idx.push(i + offset);
      offset += p.attributes.position!.count;
    }
    merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    merged.setIndex(idx);
    merged.computeVertexNormals();
    mesh.rubRail.dispose();
    geo = merged;
    geo.userData.shared = true;
    tenderCache.set(key, geo);
  }
  return geo;
}

function addTender(bucket: GeometryBucket, center: Vec2, y: number, length: number, heading: number, detail: number): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(center[0], y + length * 0.06 + 0.25, center[1]),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading),
    new THREE.Vector3(1, 1, 1),
  );
  bucket.add('tender', tenderGeometry(length, detail).clone(), m);
  const deckY = length * 0.11 - 0.05;
  const local = (geo: THREE.BufferGeometry, x: number, yy: number, z = 0) => {
    geo.translate(x, yy, z);
    geo.applyMatrix4(m);
    return geo;
  };
  bucket.add('deck', local(roundedBox(length * 0.62, 0.04, length * 0.3, 0.05, detail), -length * 0.06, deckY));
  bucket.add('darkMetal', local(roundedBox(length * 0.12, 0.6, length * 0.16, 0.04, detail), length * 0.05, deckY + 0.3));
  bucket.add('glassOuter', local(box(0.02, 0.28, length * 0.16), length * 0.12, deckY + 0.72));
  bucket.add('extUpholstery', local(roundedBox(length * 0.18, 0.22, length * 0.26, 0.06, detail), -length * 0.28, deckY + 0.13));
  bucket.add('extUpholstery', local(roundedBox(length * 0.16, 0.12, length * 0.24, 0.05, detail), length * 0.3, deckY + 0.08));
  // Chocks.
  for (const s of [-0.25, 0.25]) bucket.add('darkMetal', local(box(0.15, 0.25, length * 0.3), s * length, -length * 0.06 + 0.12 - 0.25));
}

function addJetski(bucket: GeometryBucket, center: Vec2, y: number, heading: number, detail: number): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(center[0], y + 0.3, center[1]),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading),
    new THREE.Vector3(1, 1, 1),
  );
  const hull = roundedBox(3.0, 0.5, 1.1, 0.22, detail);
  hull.applyMatrix4(m);
  bucket.add('superstructure', hull);
  const seat = roundedBox(1.1, 0.25, 0.45, 0.1, detail);
  seat.translate(-0.3, 0.35, 0);
  seat.applyMatrix4(m);
  bucket.add('upholstery', seat);
  const bars = box(0.08, 0.35, 0.7);
  bars.translate(0.55, 0.45, 0);
  bars.applyMatrix4(m);
  bucket.add('darkMetal', bars);
}

/* ------------------------------------------------------------------ */
/* Masts                                                               */
/* ------------------------------------------------------------------ */

function addMast(
  bucket: GeometryBucket,
  at: Vec2,
  y: number,
  height: number,
  style: 'arch' | 'mast' | 'tower',
  halfWidth: number,
  domes: number,
  detail: number,
): THREE.Object3D[] {
  const animated: THREE.Object3D[] = [];
  const [x, z] = at;
  const top = y + height;
  const segs = Math.max(12, Math.round(22 * detail));
  const radial = Math.max(10, Math.round(16 * detail));
  const fore = new THREE.Vector3(1, 0, 0);
  if (style === 'arch') {
    // Swept radar arch: two blade-section legs raking forward and inward,
    // flowing into an aerofoil crossbeam.
    const beamHalf = halfWidth * 0.55;
    for (const s of [-1, 1]) {
      const pts = [
        new THREE.Vector3(x - 1.1, y - 0.05, z + s * halfWidth * 0.94),
        new THREE.Vector3(x - 0.55, y + height * 0.5, z + s * halfWidth * 0.84),
        new THREE.Vector3(x - 0.05, top - 0.12, z + s * (beamHalf + 0.12)),
        new THREE.Vector3(x + 0.05, top, z + s * beamHalf * 0.6),
      ];
      bucket.add('superstructure', ellipseLoft(pts, [[0.34, 0.09], [0.26, 0.075], [0.22, 0.07], [0.2, 0.065]], fore, segs, radial));
    }
    const beam = [new THREE.Vector3(x + 0.05, top, z - beamHalf * 0.7), new THREE.Vector3(x + 0.08, top + 0.03, z), new THREE.Vector3(x + 0.05, top, z + beamHalf * 0.7)];
    bucket.add('superstructure', ellipseLoft(beam, [[0.5, 0.11]], fore, segs, radial));
  } else {
    // Tapered elliptical mast with a radar platform (and a crow's nest for towers).
    const big = style === 'tower';
    const pts = [new THREE.Vector3(x - (big ? 0.5 : 0.25), y, z), new THREE.Vector3(x - 0.1, y + height * 0.55, z), new THREE.Vector3(x, top - 0.3, z)];
    bucket.add('superstructure', ellipseLoft(pts, big ? [[0.62, 0.36], [0.42, 0.26], [0.3, 0.2]] : [[0.3, 0.16], [0.2, 0.12], [0.15, 0.1]], fore, segs, radial));
    // Radar platform: a thin rounded plate with a tucked edge.
    const plat = new THREE.Shape();
    plat.absellipse(0, 0, big ? 1.1 : 0.7, big ? 1.5 : 0.9, 0, Math.PI * 2, false, 0);
    const plate = new THREE.ExtrudeGeometry(plat, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: segs });
    plate.rotateX(Math.PI / 2);
    bucket.add('superstructure', plate, { x: x + 0.05, y: top - 0.32, z });
    if (big) {
      // Crow's nest wrapped in dark glass partway up.
      bucket.add('superstructure', roundedBox(1.5, 0.12, 1.5, 0.05, detail), { x: x - 0.25, y: top - 1.55, z });
      bucket.add('glassFrit', roundedBox(1.36, 0.55, 1.36, 0.08, detail), { x: x - 0.25, y: top - 1.2, z });
      bucket.add('superstructure', roundedBox(1.5, 0.1, 1.5, 0.05, detail), { x: x - 0.25, y: top - 0.88, z });
    }
    // Navigation light bar across the platform.
    bucket.add('darkMetal', roundedBox(0.12, 0.06, big ? 2.6 : 1.6, 0.02, detail), { x: x - 0.25, y: top - 0.2, z });
  }
  // Open-array radar on a rotating pedestal.
  const radarGroup = new THREE.Group();
  radarGroup.position.set(x + 0.1, top + 0.12, z);
  radarGroup.userData.spin = 2.4;
  animated.push(radarGroup);
  const radar = new THREE.Mesh(roundedBox(0.18, 0.14, style === 'arch' ? 1.6 : 2.2, 0.04, detail));
  radar.userData.surface = 'superstructure';
  radarGroup.add(radar);
  bucket.add('darkMetal', cylinder(0.1, 0.12, 0.18, 12), { x: x + 0.1, y: top + 0.05, z });
  // Satellite domes and antennas.
  for (let i = 0; i < domes; i++) {
    const dz = (i - (domes - 1) / 2) * 0.95;
    const r = 0.34 - (i % 2) * 0.08;
    // Radome on a short pedestal with a flared base.
    bucket.add('superstructure', lathe([[r * 0.55, 0], [r * 0.5, 0.04], [r * 0.32, 0.1], [r * 0.3, 0.26], [0, 0.26]], Math.round(16 * detail)), { x: x - 0.4, y: top, z: z + dz });
    bucket.add('superstructure', sphere(r, Math.round(18 * detail), Math.round(14 * detail)), { x: x - 0.4, y: top + 0.26 + r * 0.82, z: z + dz, sy: 0.92 });
  }
  for (const s of [-1, 1]) {
    bucket.add('darkMetal', rod(new THREE.Vector3(x - 0.2, top, z + s * 0.5), new THREE.Vector3(x - 0.25, top + 1.4, z + s * 0.55), 0.015, 5));
  }
  // Masthead light.
  bucket.add('navWhite', sphere(0.06, 8, 6), { x: x + 0.3, y: top + 0.25, z });
  return animated;
}

/* ------------------------------------------------------------------ */
/* Sculpted hardtop and wrap-around windscreen                         */
/* ------------------------------------------------------------------ */

interface HardtopShape {
  x0: number;
  x1: number;
  hw: number;
  cz: number;
  top: number;
  /** Half-width of the roof at plan position x (0 beyond its ends). */
  width(x: number): number;
  /** Height of the roof's upper surface at (x, z). */
  height(x: number, z: number): number;
}

/**
 * A hardtop's plan is a superellipse: almost square aft, rounded into a nose
 * forward. The roof is crowned across and dips slightly toward the bow.
 */
function hardtopShape(rect: readonly [number, number, number, number], top: number): HardtopShape {
  const [x0, x1, z0, z1] = rect;
  const hw = (z1 - z0) / 2;
  const cz = (z0 + z1) / 2;
  const len = x1 - x0;
  const xc = x0 + len * 0.42;
  const aftA = xc - x0;
  const foreA = x1 - xc;
  const width = (x: number) => {
    const t = x < xc ? (xc - x) / aftA : (x - xc) / foreA;
    if (t >= 1) return 0;
    const p = x < xc ? 5 : 2.4;
    return hw * Math.pow(1 - Math.pow(t, p), 1 / p);
  };
  const crown = 0.05 + hw * 0.015;
  const height = (x: number, z: number) => {
    const w = Math.max(width(x), 1e-3);
    const s = Math.min(1, Math.abs(z - cz) / w);
    return top + crown * (1 - s * s) - (x - xc) * 0.018;
  };
  return { x0, x1, hw, cz, top, width, height };
}

function sculptedHardtop(rect: readonly [number, number, number, number], top: number, detail: number): THREE.BufferGeometry[] {
  const shape = hardtopShape(rect, top);
  const NX = Math.max(16, Math.round(36 * detail));
  const NZ = Math.max(8, Math.round(14 * detail));
  const thickness = 0.12;
  const xs: number[] = [];
  for (let i = 0; i <= NX; i++) xs.push(shape.x0 + (shape.x1 - shape.x0) * (0.5 - 0.5 * Math.cos((i / NX) * Math.PI)));
  const build = (lower: boolean) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (const x of xs) {
      const w = shape.width(x);
      for (let j = 0; j <= NZ; j++) {
        const z = shape.cz + w * ((j / NZ) * 2 - 1);
        const y = lower ? shape.top - thickness + 0.02 : shape.height(x, z);
        pos.push(x, y, z);
      }
    }
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NZ; j++) {
        const a = i * (NZ + 1) + j;
        const b = a + NZ + 1;
        if (lower) idx.push(a, a + 1, b, a + 1, b + 1, b);
        else idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  // Rounded rim from the crowned top down to the soffit, all round the plan.
  const rimPos: number[] = [];
  const rimIdx: number[] = [];
  const rim: [number, number, number][] = [];
  for (const x of xs) rim.push([x, shape.cz + shape.width(x), 1]);
  for (let i = xs.length - 1; i >= 0; i--) rim.push([xs[i]!, shape.cz - shape.width(xs[i]!), -1]);
  const soffit = shape.top - thickness + 0.02;
  for (const [x, z, s] of rim) {
    const yTop = shape.height(x, z);
    // Rounded top edge, a slightly bellied face and a tucked-under lower edge.
    rimPos.push(x, yTop, z, x, yTop - 0.025, z + s * 0.012, x, soffit + 0.03, z + s * 0.006, x, soffit, z - s * 0.02);
  }
  const P = 4;
  for (let i = 0; i < rim.length - 1; i++) {
    for (let k = 0; k < P - 1; k++) {
      const a = i * P + k;
      const b = (i + 1) * P + k;
      rimIdx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const rimGeo = new THREE.BufferGeometry();
  rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(rimPos, 3));
  rimGeo.setIndex(rimIdx);
  rimGeo.computeVertexNormals();
  // Rims wind consistently for one side only; render both faces correct by checking the first normal.
  const n0 = new THREE.Vector3().fromBufferAttribute(rimGeo.attributes.normal as THREE.BufferAttribute, 0);
  if (n0.z * rim[0]![2] < 0) {
    for (let t = 0; t < rimIdx.length; t += 3) [rimIdx[t + 1], rimIdx[t + 2]] = [rimIdx[t + 2]!, rimIdx[t + 1]!];
    rimGeo.setIndex(rimIdx);
    rimGeo.computeVertexNormals();
  }
  return [build(false), build(true), rimGeo];
}

/**
 * Wrap-around windscreen. Alone it is a low raked screen; under a hardtop it
 * sweeps up from the coaming to the roof's leading edge, framed by slim
 * A-pillars, as on an enclosed-helm sport yacht.
 */
function windscreen(f: Extract<ExteriorFeature, { kind: 'windshield' }>, y: number, hardtop: HardtopShape | null, bucket: GeometryBucket): void {
  const N = 24;
  const base: THREE.Vector3[] = [];
  const top: THREE.Vector3[] = [];
  for (let i = 0; i <= N; i++) {
    const a = -Math.PI / 2 + (i / N) * Math.PI;
    const b = new THREE.Vector3(f.x0 + Math.cos(a) * (f.x1 - f.x0), y, Math.sin(a) * f.halfBeam);
    base.push(b);
    if (hardtop) {
      const z = hardtop.cz + Math.sin(a) * hardtop.hw * 0.96;
      // Leading edge of the roof at this z (search forward from the widest point).
      let x = hardtop.x1;
      for (let k = 0; k <= 60; k++) {
        const xx = hardtop.x1 - (k / 60) * (hardtop.x1 - hardtop.x0) * 0.6;
        if (hardtop.width(xx) >= Math.abs(z - hardtop.cz)) {
          x = xx;
          break;
        }
      }
      top.push(new THREE.Vector3(x - 0.04, hardtop.height(x, z) - 0.1, z));
    } else {
      top.push(new THREE.Vector3(b.x - f.height * 0.5, y + f.height, b.z * 0.94));
    }
  }
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) pos.push(base[i]!.x, base[i]!.y, base[i]!.z, top[i]!.x, top[i]!.y, top[i]!.z);
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  bucket.add('glassOuter', geo);
  bucket.add('darkMetal', tube(top, 0.028, false, 6));
  bucket.add('darkMetal', tube(base.map((p) => new THREE.Vector3(p.x, p.y + 0.01, p.z)), 0.035, false, 6));
  if (hardtop) {
    // A-pillars at the ends of the screen.
    for (const i of [0, N]) bucket.add('darkMetal', rod(base[i]!, top[i]!, 0.04, 8));
  }
}

/* ------------------------------------------------------------------ */
/* Features                                                            */
/* ------------------------------------------------------------------ */

export interface FeatureBuildResult {
  animated: AnimatedPart[];
  spinners: THREE.Object3D[];
  objects: THREE.Object3D[];
}

export function buildFeatures(
  deck: CompiledDeck,
  library: MaterialLibrary,
  bucket: GeometryBucket,
  detail: number,
  style: { domes: number; beam: number },
): FeatureBuildResult {
  const animated: AnimatedPart[] = [];
  const spinners: THREE.Object3D[] = [];
  const objects: THREE.Object3D[] = [];
  const y = deck.floorY;

  for (const f of deck.features) {
    switch (f.kind) {
      case 'pool': {
        const [x0, x1, z0, z1] = f.rect;
        const w = x1 - x0;
        const d = z1 - z0;
        const cx = (x0 + x1) / 2;
        const cz = (z0 + z1) / 2;
        const h = 0.62;
        // Coping and tub walls.
        bucket.add('marble', box(w + 0.36, 0.06, 0.18), { x: cx, y: y + h, z: z0 - 0.09 });
        bucket.add('marble', box(w + 0.36, 0.06, 0.18), { x: cx, y: y + h, z: z1 + 0.09 });
        bucket.add('marble', box(0.18, 0.06, d), { x: x1 + 0.09, y: y + h, z: cz });
        bucket.add('superstructure', box(w + 0.36, h, 0.16), { x: cx, y: y + h / 2 - 0.03, z: z0 - 0.08 });
        bucket.add('superstructure', box(w + 0.36, h, 0.16), { x: cx, y: y + h / 2 - 0.03, z: z1 + 0.08 });
        bucket.add('superstructure', box(0.16, h, d), { x: x1 + 0.08, y: y + h / 2 - 0.03, z: cz });
        if (f.infinity) {
          // Glass end wall with an overflow channel toward the wake.
          const glass = new THREE.PlaneGeometry(d, h);
          glass.rotateY(-Math.PI / 2);
          bucket.add('railGlass', glass, { x: x0 - 0.02, y: y + h / 2, z: cz });
          bucket.add('darkMetal', box(0.3, 0.08, d + 0.3), { x: x0 - 0.2, y: y + 0.04, z: cz });
        } else {
          bucket.add('superstructure', box(0.16, h, d), { x: x0 - 0.08, y: y + h / 2 - 0.03, z: cz });
          bucket.add('marble', box(0.18, 0.06, d), { x: x0 - 0.09, y: y + h, z: cz });
        }
        bucket.add('poolWater', box(w, 0.02, d), { x: cx, y: y + 0.05, z: cz });
        const mat = (library.get('poolWater') as THREE.ShaderMaterial).clone();
        mat.uniforms = { uTime: library.poolUniforms.uTime, uLight: { value: 0 }, uColor: library.poolUniforms.uColor };
        const waterGeo = new THREE.PlaneGeometry(w, d);
        waterGeo.rotateX(-Math.PI / 2);
        const water = new THREE.Mesh(waterGeo, mat);
        water.position.set(cx, y + h - 0.1, cz);
        water.name = `pool:${f.id}`;
        objects.push(water);
        animated.push({
          id: f.id,
          kind: 'pool-light',
          roomId: null,
          object: water,
          amount: 0,
          target: 0,
          apply(a) {
            this.amount = a;
            mat.uniforms.uLight!.value = a;
          },
        });
        break;
      }
      case 'jacuzzi': {
        const [cx, cz] = f.center;
        const r = f.radius;
        bucket.add(
          'marble',
          lathe(
            [
              [r + 0.2, 0],
              [r + 0.2, 0.55],
              [r + 0.05, 0.6],
              [r, 0.52],
              [r * 0.9, 0.1],
              [0, 0.1],
            ],
            Math.round(36 * detail),
          ),
          { x: cx, y, z: cz },
        );
        const mat = (library.get('poolWater') as THREE.ShaderMaterial).clone();
        mat.uniforms = { uTime: library.poolUniforms.uTime, uLight: { value: 0 }, uColor: library.poolUniforms.uColor };
        const geo = new THREE.CircleGeometry(r * 0.98, Math.round(32 * detail));
        geo.rotateX(-Math.PI / 2);
        const water = new THREE.Mesh(geo, mat);
        water.position.set(cx, y + 0.44, cz);
        objects.push(water);
        const bubbles = new THREE.Group();
        const bubbleGeo = sphere(0.025, 6, 4);
        for (let i = 0; i < 24; i++) {
          const b = new THREE.Mesh(bubbleGeo, library.get('linen'));
          const a = (i / 24) * Math.PI * 2;
          b.position.set(Math.cos(a) * r * 0.75, 0, Math.sin(a) * r * 0.75);
          b.userData.phase = i * 0.37;
          bubbles.add(b);
        }
        bubbles.position.copy(water.position);
        bubbles.visible = false;
        bubbles.userData.bubbles = true;
        objects.push(bubbles);
        spinners.push(bubbles);
        animated.push({
          id: f.id,
          kind: 'jacuzzi',
          roomId: null,
          object: water,
          amount: 0,
          target: 0,
          apply(a) {
            this.amount = a;
            mat.uniforms.uLight!.value = a;
            bubbles.visible = a > 0.5;
          },
        });
        break;
      }
      case 'helipad': {
        const [cx, cz] = f.center;
        const geo = new THREE.CircleGeometry(f.radius, Math.round(64 * detail));
        geo.rotateX(-Math.PI / 2);
        geo.translate(cx, y + 0.012, cz);
        bucket.add('helipad', geo);
        // Perimeter lights.
        const n = 16;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          bucket.add('deckLight', cylinder(0.06, 0.08, 0.05, 8), { x: cx + Math.cos(a) * (f.radius + 0.15), y: y + 0.025, z: cz + Math.sin(a) * (f.radius + 0.15) });
        }
        break;
      }
      case 'sunpad': {
        const [x0, x1, z0, z1] = f.rect;
        const w = x1 - x0;
        const d = z1 - z0;
        bucket.add('superstructure', roundedBox(w, 0.26, d, 0.05, detail), { x: (x0 + x1) / 2, y: y + 0.13, z: (z0 + z1) / 2 });
        const n = Math.max(1, Math.round(d / 0.7));
        for (let i = 0; i < n; i++) {
          const z = z0 + (d * (i + 0.5)) / n;
          bucket.add('extUpholstery', roundedBox(w - 0.08, 0.16, d / n - 0.04, 0.07, detail), { x: (x0 + x1) / 2, y: y + 0.33, z });
          bucket.add('linen', roundedBox(0.3, 0.12, d / n * 0.6, 0.05, detail), { x: x0 + 0.3, y: y + 0.46, z });
        }
        break;
      }
      case 'tender':
        addTender(bucket, f.center, y, f.length, f.heading ?? 0, detail);
        break;
      case 'jetski':
        addJetski(bucket, f.center, y, f.heading ?? 0, detail);
        break;
      case 'mast': {
        const halfWidth = Math.min(style.beam * 0.36, 3.2);
        const spun = addMast(bucket, f.at, y, f.height, f.style, halfWidth, style.domes, detail);
        for (const s of spun) {
          // Radar arrays are separate rotating meshes.
          s.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (mesh.isMesh) mesh.material = library.get(mesh.userData.surface ?? 'superstructure');
          });
          objects.push(s);
          spinners.push(s);
        }
        break;
      }
      case 'hardtop': {
        const [x0, x1, z0, z1] = f.rect;
        const top = y + f.height;
        const shape = hardtopShape(f.rect, top);
        for (const g of sculptedHardtop(f.rect, top, detail)) bucket.add('superstructure', g);
        if (f.posts) {
          // Raked aft pillars, tapering toward the roof.
          const hw = (z1 - z0) / 2;
          const cz = (z0 + z1) / 2;
          for (const s of [-1, 1]) {
            const foot = new THREE.Vector3(x0 + 0.25, y, cz + s * (hw - 0.22));
            const head = new THREE.Vector3(x0 + 0.75, shape.height(x0 + 0.75, cz + s * (hw - 0.3)) - 0.08, cz + s * (hw - 0.3));
            bucket.add('superstructure', tube([foot, foot.clone().lerp(head, 0.5).add(new THREE.Vector3(0.06, 0, 0)), head], 0.055, false, 10));
          }
        }
        // Downlights in the soffit.
        for (let i = 0; i < Math.max(2, Math.round((x1 - x0) / 1.4)); i++) {
          bucket.add('deckLight', cylinder(0.05, 0.05, 0.01, 8), { x: x0 + 0.6 + i * 1.4, y: top - 0.11, z: (z0 + z1) / 2 });
        }
        break;
      }
      case 'bimini': {
        const [x0, x1, z0, z1] = f.rect;
        const d = z1 - z0;
        const top = y + f.height;
        const group = new THREE.Group();
        const canvasGeo = new THREE.PlaneGeometry(x1 - x0, d, 1, 1);
        canvasGeo.rotateX(-Math.PI / 2);
        canvasGeo.translate((x1 - x0) / 2, 0, 0);
        const canvas = new THREE.Mesh(canvasGeo, library.get('canvas'));
        canvas.castShadow = true;
        group.add(canvas);
        group.position.set(x1, top, (z0 + z1) / 2);
        group.rotation.y = Math.PI;
        // Electric sunshade: carbon poles rise out of the deck as the canvas deploys.
        const poles = new THREE.Group();
        poles.position.set(x1, y, (z0 + z1) / 2);
        for (const s of [-1, 1]) {
          const pole = new THREE.Mesh(rod(new THREE.Vector3(0, 0, s * d / 2), new THREE.Vector3(0, f.height, s * d / 2), 0.02, 8), library.get('darkMetal'));
          poles.add(pole);
        }
        objects.push(group, poles);
        const setShade = (a: number) => {
          group.scale.x = Math.max(0.04, a);
          canvas.visible = a > 0.05;
          poles.scale.y = Math.max(0.02, Math.min(1, a * 1.6));
          poles.visible = a > 0.02;
        };
        setShade(0);
        animated.push({
          id: f.id,
          kind: 'opening',
          roomId: null,
          object: group,
          amount: 0,
          target: 0,
          apply(a) {
            this.amount = a;
            setShade(a);
          },
        });
        break;
      }
      case 'crane': {
        const [x, z] = f.at;
        bucket.add('superstructure', cylinder(0.3, 0.38, 1.1, 16), { x, y: y + 0.55, z });
        const arm = new THREE.Group();
        const boom = new THREE.Mesh(box(f.reach, 0.32, 0.32), library.get('superstructure'));
        boom.position.set(f.reach / 2 - 0.3, 0, 0);
        boom.castShadow = true;
        arm.add(boom);
        arm.position.set(x, y + 1.25, z);
        arm.rotation.set(0, Math.PI * 0.85, 0.32);
        objects.push(arm);
        break;
      }
      case 'windshield': {
        const roof = deck.features.find((g) => g.kind === 'hardtop');
        windscreen(f, y, roof && roof.kind === 'hardtop' ? hardtopShape(roof.rect, y + roof.height) : null, bucket);
        break;
      }
      default:
        break;
    }
  }
  return { animated, spinners, objects };
}

/* ------------------------------------------------------------------ */
/* Running gear and deck hardware                                      */
/* ------------------------------------------------------------------ */

export function buildRunningGear(model: HullModel, bucket: GeometryBucket, detail: number): void {
  const p = model.params;
  const L = p.length;
  const propR = Math.max(0.25, Math.min(1.4, p.draft * 0.32));
  const shaftZ = p.beam * 0.18;
  const keelAt = (x: number) => model.keelY(model.stationAtX(x));
  const propX = model.xAft + L * 0.09;
  const propY = keelAt(propX) + propR * 0.2;
  for (const s of [-1, 1]) {
    const z = shaftZ * s;
    // Shaft from the hull to the propeller, with a strut.
    bucket.add('decor', rod(new THREE.Vector3(propX + L * 0.12, keelAt(propX + L * 0.12) + p.draft * 0.35, z), new THREE.Vector3(propX, propY, z), propR * 0.08, 10));
    bucket.add('darkMetal', box(0.06, p.draft * 0.25, 0.04), { x: propX + 0.2, y: propY + p.draft * 0.12, z });
    // Propeller: hub plus twisted blades.
    bucket.add('decor', cylinder(propR * 0.18, propR * 0.12, propR * 0.4, 12), { x: propX - 0.05, y: propY, z, rz: Math.PI / 2 });
    const blades = 5;
    for (let b = 0; b < blades; b++) {
      const a = (b / blades) * Math.PI * 2;
      const blade = roundedBox(0.03, propR * 0.95, propR * 0.42, 0.012, detail);
      blade.translate(0, propR * 0.52, 0);
      blade.rotateY(0.45);
      blade.rotateX(a);
      blade.translate(propX - 0.05, propY, z);
      bucket.add('decor', blade);
    }
    // Rudder.
    const rudderX = propX - propR * 1.3;
    bucket.add('darkMetal', roundedBox(propR * 1.6, propR * 2.1, 0.08, 0.03, detail), {
      x: rudderX,
      y: keelAt(rudderX) + propR * 1.4,
      z,
    });
  }
  // Keel / skeg.
  if (p.style === 'displacement') {
    const k0 = model.xAft + L * 0.2;
    const k1 = model.xAft + L * 0.75;
    bucket.add('hull', box(k1 - k0, p.draft * 0.12, 0.25), { x: (k0 + k1) / 2, y: -p.draft - p.draft * 0.05, z: 0 });
    // Stabiliser fins.
    for (const s of [-1, 1]) {
      const fx = model.xAft + L * 0.5;
      const hw = model.halfWidthAt(fx, -p.draft * 0.55);
      bucket.add('darkMetal', roundedBox(L * 0.035, 0.08, Math.min(1.6, p.beam * 0.16), 0.03, detail), {
        x: fx,
        y: -p.draft * 0.62,
        z: s * (hw + Math.min(0.7, p.beam * 0.07)),
        rx: s * 0.35,
      });
    }
  }
  // Bow thruster tunnel (dark disc on each side).
  const tx = model.xFore - L * 0.1;
  const ty = -p.draft * 0.35;
  const hw = model.halfWidthAt(tx, ty);
  if (hw > 0.1) {
    for (const s of [-1, 1]) {
      const disc = new THREE.CircleGeometry(Math.min(0.35, p.draft * 0.18), 16);
      disc.rotateY(s > 0 ? 0 : Math.PI);
      disc.translate(tx, ty, s * (hw + 0.01));
      bucket.add('darkMetal', disc);
    }
  }
}

export function buildDeckHardware(model: HullModel, deck: CompiledDeck, bucket: GeometryBucket, detail: number): void {
  if (deck.def.outline.kind !== 'hull') return;
  const outline = deck.outline;
  const [x0, x1] = [Math.min(...outline.map((p) => p[0])), Math.max(...outline.map((p) => p[0]))];
  const y = deck.floorY;
  // Mooring cleats near bow and stern quarters.
  for (const fx of [0.12, 0.45, 0.88]) {
    const x = x0 + (x1 - x0) * fx;
    const hw = model.halfWidthAt(x, y + 0.05) - 0.3;
    if (hw <= 0.2) continue;
    for (const s of [-1, 1]) {
      bucket.add('railing', roundedBox(0.28, 0.08, 0.07, 0.03, detail), { x, y: y + 0.1, z: s * hw });
      bucket.add('railing', cylinder(0.03, 0.035, 0.08, 8), { x, y: y + 0.04, z: s * hw });
    }
  }
  // Anchor windlass and chain pipe forward.
  const wx = x1 - Math.min(3, (x1 - x0) * 0.08);
  if (model.halfWidthAt(wx, y) > 0.6) {
    bucket.add('decor', cylinder(0.16, 0.16, 0.3, 14), { x: wx, y: y + 0.18, z: 0, rx: Math.PI / 2 });
    bucket.add('darkMetal', roundedBox(0.4, 0.22, 0.32, 0.05, detail), { x: wx - 0.3, y: y + 0.11, z: 0 });
  }
}

/** Anchors recessed into the bow flare. */
/**
 * Anchors stowed in recessed pockets in the bow flare: a dark conformal pocket
 * and a polished plough anchor (shank, crown and twin flukes) seated in it.
 */
export function buildAnchors(model: HullModel, bucket: GeometryBucket): void {
  const p = model.params;
  const x = model.xFore - p.length * 0.075;
  const y = model.sheerAtX(x) - Math.max(0.55, p.freeboard * 0.32);
  const hw = model.halfWidthAt(x, y);
  if (hw <= 0.1) return;
  const size = Math.max(0.28, Math.min(0.95, p.length * 0.012));
  for (const side of ['port', 'starboard'] as const) {
    const s = side === 'starboard' ? 1 : -1;
    const pocket: HullWindow = { id: `anchor-${side}`, roomId: '', side, x0: x - size * 0.75, x1: x + size * 0.75, y0: y - size * 0.55, y1: y + size * 0.5, glazing: 'none' };
    bucket.add('darkMetal', hullWindowPatch(model, pocket, 'rounded', 0, 0.004));
    // Hull normal at the anchor (in the section plane), to seat the anchor on the surface.
    const st = model.stationAtX(x);
    const u = model.uAtHeight(st, y) ?? 0.5;
    const pt = model.point(st, u);
    const q = model.point(st, Math.min(1, u + 0.01));
    const len = Math.hypot(q.y - pt.y, q.z - pt.z) || 1;
    const n = new THREE.Vector3(0, -(q.z - pt.z) / len, ((q.y - pt.y) / len) * s);
    const base = new THREE.Vector3(pt.x, pt.y, pt.z * s).addScaledVector(n, 0.03);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), n, new THREE.Vector3(0, 1, 0));
    m.setPosition(base);
    const place = (g: THREE.BufferGeometry) => {
      g.applyMatrix4(m);
      bucket.add('railing', g);
    };
    // Shank, angled down and aft into the pocket.
    const shank = roundedBox(size * 0.11, size * 0.85, size * 0.07, size * 0.03, 1);
    shank.rotateZ(0.5);
    shank.translate(size * 0.12, size * 0.05, 0);
    place(shank);
    // Crown and the two flukes of the plough.
    const flukeShape = new THREE.Shape([new THREE.Vector2(-size * 0.42, 0), new THREE.Vector2(size * 0.42, 0), new THREE.Vector2(0, -size * 0.32)]);
    const fluke = new THREE.ExtrudeGeometry(flukeShape, { depth: size * 0.05, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
    fluke.rotateZ(0.5);
    fluke.translate(-size * 0.12, -size * 0.28, -size * 0.025);
    place(fluke);
    place(cylinder(size * 0.07, size * 0.07, size * 0.09, 12).rotateX(Math.PI / 2).translate(-size * 0.12, -size * 0.26, 0));
  }
}

/** Navigation lights on the superstructure sides. */
export function buildNavLights(deck: CompiledDeck, bucket: GeometryBucket): void {
  const enclosed = deck.rooms.filter((r) => r.kind === 'bridge' || r.kind === 'helm' || r.kind === 'flybridge');
  if (!enclosed.length) return;
  const fwd = enclosed.reduce((a, b) => (a.bounds[1] > b.bounds[1] ? a : b));
  const x = fwd.bounds[1] - 0.6;
  const y = deck.floorY + 1.4;
  bucket.add('navRed', box(0.12, 0.07, 0.04), { x, y, z: fwd.bounds[2] - 0.1 });
  bucket.add('navGreen', box(0.12, 0.07, 0.04), { x, y, z: fwd.bounds[3] + 0.1 });
}

export type { ExteriorFeature };

/** Polished stainless stem band running up the bow from the waterline to the deck. */
export function buildStemBand(model: HullModel, bucket: GeometryBucket): void {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 14; i++) {
    const u = 0.25 + (i / 14) * 0.73;
    const p = model.point(1, u);
    if (p.y < -0.2) continue;
    pts.push(new THREE.Vector3(p.x + 0.012, p.y, 0));
  }
  if (pts.length >= 2) bucket.add('railing', tube(pts, 0.028, false, 8));
}
