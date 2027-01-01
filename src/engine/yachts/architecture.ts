/**
 * Architectural geometry generated from the compiled layout: walls, glazing,
 * floors, ceilings, deck slabs, bulwarks, railings, staircases, doors,
 * light fixtures and roofs.
 */
import * as THREE from 'three';
import type { PlanRect, RailingStyle, Vec2 } from '@/types/spatial';
import {
  clipPolygonConvex,
  convexHull,
  ensureCCW,
  offsetPolygon,
  pointInPolygon,
  polygonArea,
  polygonBounds,
  rectToPolygon,
  simplifyPolygon,
} from '../core/math';
import type { HullModel } from '../geometry/hullModel';
import { box, cylinder, GeometryBucket, planShape, planSlab, rod, roundedBox, segmentBox, tube, wallQuad } from '../geometry/kit';
import type { CompiledDeck, CompiledDoor, CompiledRoom, CompiledStair, CompiledYacht, WallSegment } from '../interiors/types';
import { pointOnSegment, solidIntervals } from '../interiors/walls';
import type { SurfaceKey } from '../materials/library';

export const EXT_WALL = 0.16;
export const INT_WALL = 0.1;

export function wallSurface(room: CompiledRoom | undefined): SurfaceKey {
  if (!room || !room.enclosed) return 'superstructure';
  switch (room.kind) {
    case 'bath':
    case 'spa':
      return 'marble';
    case 'cinema':
      return 'carpetDark';
    case 'garage':
    case 'storage':
    case 'crew':
      return 'utility';
    case 'galley':
      return 'ceiling';
    default:
      return 'wall';
  }
}

export function floorSurface(room: CompiledRoom): SurfaceKey {
  const f = room.def.floor;
  if (f && f !== 'auto') {
    const map: Record<string, SurfaceKey> = { deck: 'deck', floor: 'floor', marble: 'marble', carpet: 'carpetDark', rubber: 'rubber', stone: 'stoneFloor' };
    return map[f] ?? 'floor';
  }
  if (!room.enclosed) return 'deck';
  switch (room.kind) {
    case 'bath':
    case 'spa':
      return 'marble';
    case 'cinema':
      return 'carpetDark';
    case 'gym':
      return 'rubber';
    case 'galley':
    case 'garage':
    case 'storage':
    case 'crew':
      return 'stoneFloor';
    case 'beach-club':
      return 'deck';
    default:
      return 'floor';
  }
}

/** Splits a polygon into pieces that avoid a rectangle (robust "polygon minus rect"). */
export function subtractRect(poly: Vec2[], rect: PlanRect): Vec2[][] {
  const [x0, x1, z0, z1] = rect;
  const big = 1e4;
  const pieces = [
    clipPolygonConvex(poly, rectToPolygon([-big, x0, -big, big])),
    clipPolygonConvex(poly, rectToPolygon([x1, big, -big, big])),
    clipPolygonConvex(poly, rectToPolygon([x0, x1, -big, z0])),
    clipPolygonConvex(poly, rectToPolygon([x0, x1, z1, big])),
  ];
  return pieces.filter((p) => p.length >= 3 && polygonArea(p) > 1e-3);
}

export function subtractRects(poly: Vec2[], rects: PlanRect[]): Vec2[][] {
  let pieces: Vec2[][] = [poly];
  for (const r of rects) {
    const [bx0, bx1, bz0, bz1] = polygonBounds(poly);
    if (r[1] <= bx0 || r[0] >= bx1 || r[3] <= bz0 || r[2] >= bz1) continue;
    pieces = pieces.flatMap((p) => subtractRect(p, r));
  }
  return pieces;
}

/** Walkable deck surface: slab outline, or hull outline limited to the deck's rooms. */
export function deckSurface(deck: CompiledDeck): Vec2[] {
  if (deck.def.outline.kind === 'slab') return deck.outline;
  const xs = deck.rooms.flatMap((r) => r.polygon.map((p) => p[0]));
  if (!xs.length) return [];
  const [, , z0, z1] = deck.bounds;
  return clipPolygonConvex(deck.outline, rectToPolygon([Math.min(...xs), Math.max(...xs), z0 - 1, z1 + 1]));
}

/** Thickness of the structure under a deck before it reaches the ceilings below. */
export function slabThickness(yacht: CompiledYacht, deck: CompiledDeck): number {
  if (deck.def.slabThickness) return deck.def.slabThickness;
  const [x0, x1, z0, z1] = polygonBounds(deckSurface(deck).length ? deckSurface(deck) : deck.outline);
  let maxLower = -Infinity;
  for (const other of yacht.decks) {
    if (other.floorY >= deck.floorY) continue;
    for (const room of other.rooms) {
      const [rx0, rx1, rz0, rz1] = room.bounds;
      if (rx1 <= x0 || rx0 >= x1 || rz1 <= z0 || rz0 >= z1) continue;
      const top = room.enclosed ? room.ceilingY : other.floorY + 2.1;
      if (top <= deck.floorY) maxLower = Math.max(maxLower, top);
    }
  }
  const gap = Number.isFinite(maxLower) ? deck.floorY - maxLower - 0.012 : 0.3;
  return Math.max(0.04, Math.min(0.32, gap));
}

/* ------------------------------------------------------------------ */
/* Walls                                                               */
/* ------------------------------------------------------------------ */

export interface WallBuildTargets {
  shell: GeometryBucket;
  interior: GeometryBucket;
}

export function buildWalls(deck: CompiledDeck, rooms: Map<string, CompiledRoom>, targets: WallBuildTargets): void {
  for (const seg of deck.walls) {
    if (seg.kind !== 'wall') continue;
    const left = seg.left ? rooms.get(seg.left) : undefined;
    const right = seg.right ? rooms.get(seg.right) : undefined;
    const interiorOnly = Boolean(left?.enclosed && right?.enclosed);
    const bucket = interiorOnly ? targets.interior : targets.shell;
    const t = interiorOnly ? INT_WALL : EXT_WALL;
    const leftSurface = wallSurface(left);
    const rightSurface = wallSurface(right);
    const y0 = deck.floorY;
    const h = seg.height;
    // Extend axis-aligned x walls into corners so junctions close cleanly.
    const extend = Math.abs(seg.dir[0]) > 0.7 ? t / 2 : 0.005;

    const piece = (ta: number, tb: number, ya: number, yb: number, extA = 0, extB = 0) => {
      if (tb - ta < 0.005 || yb - ya < 0.005) return;
      const a = pointOnSegment(seg, ta - extA);
      const b = pointOnSegment(seg, tb + extB);
      bucket.add(leftSurface, segmentBox(a, b, y0 + ya, y0 + yb, t / 2, t / 4));
      bucket.add(rightSurface, segmentBox(a, b, y0 + ya, y0 + yb, t / 2, -t / 4));
      // Joinery on faces toward enclosed rooms: a skirting board and shadow-gap
      // reveals between wall panels (about every 1.2 m).
      if (ya > 0.01) return;
      for (const [room, sign] of [
        [left, 1],
        [right, -1],
      ] as const) {
        if (!room?.enclosed || room.kind === 'bath' || room.kind === 'galley' || room.kind === 'garage' || room.kind === 'storage') continue;
        const face = (sign * t) / 2;
        targets.interior.add('wood', segmentBox(a, b, y0, y0 + 0.09, 0.016, face + sign * 0.008));
        const top = Math.min(yb, room.ceilingY - y0) - 0.03;
        const n = Math.round((tb - ta) / 1.2);
        if (yb < h - 0.01 || n < 2 || top < 1.5) continue;
        for (let i = 1; i < n; i++) {
          const tm = ta + ((tb - ta) * i) / n;
          const p = pointOnSegment(seg, tm - 0.004);
          const q = pointOnSegment(seg, tm + 0.004);
          targets.interior.add('rubber', segmentBox(p, q, y0 + 0.09, y0 + top, 0.004, face + sign * 0.0015));
        }
      }
    };

    const openings = [...seg.openings].sort((p, q) => p.t0 - q.t0);
    let cursor = 0;
    for (const o of openings) {
      if (o.t0 > cursor) piece(cursor, o.t0, 0, h, cursor === 0 ? extend : 0, 0);
      if (o.sill > 0.01) piece(o.t0, o.t1, 0, o.sill);
      if (o.head < h - 0.01) piece(o.t0, o.t1, o.head, h);
      if (o.kind === 'window') {
        buildWindow(seg, o.t0, o.t1, y0 + o.sill, y0 + o.head, left, right, bucket, o.glazing === 'underwater');
      }
      cursor = Math.max(cursor, o.t1);
    }
    if (cursor < seg.length) piece(cursor, seg.length, 0, h, cursor === 0 ? extend : 0, extend);
  }
}

function buildWindow(
  seg: WallSegment,
  t0: number,
  t1: number,
  ya: number,
  yb: number,
  left: CompiledRoom | undefined,
  right: CompiledRoom | undefined,
  bucket: GeometryBucket,
  underwater: boolean,
): void {
  const a = pointOnSegment(seg, t0);
  const b = pointOnSegment(seg, t1);
  const insideLeft = Boolean(left?.enclosed && !right?.enclosed);
  const off = 0.006;
  const shift = (p: Vec2, d: number): Vec2 => [p[0] + seg.normal[0] * d, p[1] + seg.normal[1] * d];
  // Inner face toward the enclosed room, outer face toward the exterior.
  const innerSign = insideLeft ? 1 : -1;
  bucket.add(underwater ? 'underwater' : 'glassInner', wallQuad(shift(a, off * innerSign), shift(b, off * innerSign), ya, yb, insideLeft));
  bucket.add('glassOuter', wallQuad(shift(a, -off * innerSign), shift(b, -off * innerSign), ya, yb, !insideLeft));
  // Frames and mullions.
  const len = t1 - t0;
  const mullions = Math.max(1, Math.round(len / 1.5));
  for (let i = 0; i <= mullions; i++) {
    const t = t0 + (len * i) / mullions;
    const p = pointOnSegment(seg, t);
    const q = pointOnSegment(seg, Math.min(t1, t + 0.001));
    const dir: Vec2 = [q[0] - p[0], q[1] - p[1]];
    const L = Math.hypot(dir[0], dir[1]) || 1;
    const pa: Vec2 = [p[0] - (dir[0] / L) * 0.025, p[1] - (dir[1] / L) * 0.025];
    const pb: Vec2 = [p[0] + (dir[0] / L) * 0.025, p[1] + (dir[1] / L) * 0.025];
    bucket.add('darkMetal', segmentBox(pa, pb, ya, yb, 0.05));
  }
  bucket.add('darkMetal', segmentBox(a, b, ya - 0.03, ya, 0.06));
  bucket.add('darkMetal', segmentBox(a, b, yb, yb + 0.03, 0.06));
}

/* ------------------------------------------------------------------ */
/* Floors, ceilings, slabs                                             */
/* ------------------------------------------------------------------ */

/** Room floors: open-deck floors go to the shell, enclosed-room floors to the interior. */
export function buildFloors(yacht: CompiledYacht, deck: CompiledDeck, targets: WallBuildTargets): void {
  const holesHere = yacht.stairs.filter((s) => s.upper === deck.id).map((s) => s.rect);
  for (const room of deck.rooms) {
    const surface = floorSurface(room);
    const bucket = room.enclosed ? targets.interior : targets.shell;
    for (const piece of subtractRects(room.polygon, holesHere)) bucket.add(surface, planShape(piece, deck.floorY + 0.004));
  }
}

/** Ceiling panels of enclosed rooms, with openings where stairs rise through them. */
/**
 * Coffered ceiling of a room: a dropped soffit band around the perimeter
 * (where yachts hide air conditioning and wiring) with a concealed LED cove
 * washing the raised centre panel. Null for small, service or stair rooms.
 */
export function cofferOf(yacht: CompiledYacht, room: CompiledRoom): { inner: PlanRect; y: number } | null {
  if (!room.enclosed || room.area < 9) return null;
  if (['bath', 'corridor', 'storage', 'garage', 'crew', 'galley', 'atrium', 'gym'].includes(room.kind)) return null;
  const [x0, x1, z0, z1] = room.inner;
  if (yacht.stairs.some((s) => s.lower === room.deckId && s.rect[0] < x1 && s.rect[1] > x0 && s.rect[2] < z1 && s.rect[3] > z0)) return null;
  const band = room.area > 30 ? 0.55 : 0.38;
  if (x1 - x0 < band * 2 + 1.2 || z1 - z0 < band * 2 + 1.2) return null;
  return { inner: [x0 + band, x1 - band, z0 + band, z1 - band], y: room.ceilingY - 0.15 };
}

export function buildCeilings(yacht: CompiledYacht, deck: CompiledDeck, bucket: GeometryBucket): void {
  const holesUp = yacht.stairs.filter((s) => s.lower === deck.id).map((s) => s.rect);
  for (const room of deck.rooms) {
    if (!room.enclosed) continue;
    for (const piece of subtractRects(room.polygon, holesUp)) bucket.add('ceiling', planShape(piece, room.ceilingY - 0.002, [], true));
    const coffer = cofferOf(yacht, room);
    if (!coffer) continue;
    const [ix0, ix1, iz0, iz1] = coffer.inner;
    const ring: Vec2[] = [
      [ix0, iz0],
      [ix1, iz0],
      [ix1, iz1],
      [ix0, iz1],
    ];
    // Soffit underside, its inward-facing lip, and the LED strip hidden behind the lip.
    bucket.add('ceiling', planShape(room.polygon, coffer.y, [ring], true));
    for (let i = 0; i < 4; i++) {
      const a = ring[i]!;
      const b = ring[(i + 1) % 4]!;
      bucket.add('ceiling', wallQuad(a, b, coffer.y, coffer.y + 0.09, true));
      const dir: Vec2 = [b[0] - a[0], b[1] - a[1]];
      const L = Math.hypot(dir[0], dir[1]) || 1;
      const out: Vec2 = [dir[1] / L, -dir[0] / L];
      const p: Vec2 = [a[0] + out[0] * 0.05, a[1] + out[1] * 0.05];
      const q: Vec2 = [b[0] + out[0] * 0.05, b[1] + out[1] * 0.05];
      bucket.add('ambient', segmentBox(p, q, coffer.y + 0.085, coffer.y + 0.1, 0.025));
    }
  }
}

/**
 * Sweeps a 2D profile along a closed plan polygon. Profile points are
 * (outward offset from the polygon edge, height relative to `y`); each profile
 * segment becomes its own strip, so creases stay crisp while the sweep stays
 * smooth along curved outlines. Vertices are mitred (clamped on sharp turns).
 */
export function sweepProfile(poly: readonly Vec2[], profile: readonly [number, number][], y: number): THREE.BufferGeometry[] {
  const n = poly.length;
  if (n < 3) return [];
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % n]!;
    area += a[0] * b[1] - b[0] * a[1];
  }
  // Outward edge normals for either winding.
  const sign = area > 0 ? -1 : 1;
  const edgeNormal = (i: number): Vec2 => {
    const a = poly[i % n]!;
    const b = poly[(i + 1) % n]!;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(sign * (b[1] - a[1])) / L, (-sign * (b[0] - a[0])) / L];
  };
  const miters: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const n0 = edgeNormal(i + n - 1);
    const n1 = edgeNormal(i);
    const m: Vec2 = [n0[0] + n1[0], n0[1] + n1[1]];
    const ml = Math.hypot(m[0], m[1]) || 1;
    const cosHalf = Math.max(0.4, ml / 2);
    miters.push([m[0] / ml / cosHalf, m[1] / ml / cosHalf]);
  }
  const strips: THREE.BufferGeometry[] = [];
  for (let k = 0; k < profile.length - 1; k++) {
    const [o0, h0] = profile[k]!;
    const [o1, h1] = profile[k + 1]!;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const p = poly[i % n]!;
      const m = miters[i % n]!;
      pos.push(p[0] + m[0] * o0, y + h0, p[1] + m[1] * o0, p[0] + m[0] * o1, y + h1, p[1] + m[1] * o1);
    }
    for (let i = 0; i < n; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    // Wind so the strip faces away from the polygon interior / up as the profile turns.
    const want = new THREE.Vector3(miters[0]![0] * (h0 - h1), o1 - o0, miters[0]![1] * (h0 - h1));
    const e1 = new THREE.Vector3(pos[3]! - pos[0]!, pos[4]! - pos[1]!, pos[5]! - pos[2]!);
    const e2 = new THREE.Vector3(pos[6]! - pos[0]!, pos[7]! - pos[1]!, pos[8]! - pos[2]!);
    if (e1.cross(e2).dot(want) < 0) {
      for (let t = 0; t < idx.length; t += 3) {
        const tmp = idx[t + 1]!;
        idx[t + 1] = idx[t + 2]!;
        idx[t + 2] = tmp;
      }
      geo.setIndex(idx);
    }
    geo.computeVertexNormals();
    strips.push(geo);
  }
  return strips;
}

/**
 * Sculpted deck-edge fascia: a white margin board over the teak edge, a
 * rounded top edge and a face that tucks in toward a knife-edge bottom. It is
 * the strong horizontal "eyebrow" of a yacht's profile and shades the glass
 * of the deck below.
 */
export function buildFascia(poly: readonly Vec2[], topY: number, depth: number, bucket: GeometryBucket, surface: SurfaceKey = 'superstructure', out = 0.1): void {
  if (depth < 0.05 || poly.length < 3) return;
  const r = Math.min(0.035, depth * 0.2);
  const tuck = depth * 0.16;
  const profile: [number, number][] = [
    [-0.07, 0.006],
    [out - r, 0.006],
    [out - r * 0.3, -r * 0.3],
    [out, -r],
    [out - tuck, -depth],
    [0.02, -depth - 0.002],
    [0.02, -0.05],
  ];
  for (const strip of sweepProfile(poly, profile, topY)) bucket.add(surface, strip);
}

/** A deck that is only a swim platform: a slim teak platform edged in hull paint, not a slab. */
function isPlatformDeck(deck: CompiledDeck): boolean {
  return deck.rooms.length > 0 && deck.rooms.every((r) => r.kind === 'swim-platform');
}

export function buildDeckStructure(yacht: CompiledYacht, deck: CompiledDeck, hull: HullModel, bucket: GeometryBucket, fascia = 0): void {
  const surface = deckSurface(deck);
  if (surface.length < 3) return;
  const holes = yacht.stairs.filter((s) => s.upper === deck.id).map((s) => s.rect);
  const platform = isPlatformDeck(deck);
  const thickness = platform ? 0.16 : slabThickness(yacht, deck);
  const innerHoles = holes.filter((r) => rectToPolygon(r).every((p) => pointInPolygon(p, surface))).map((r) => rectToPolygon(r));
  // Structural slab (painted edges and soffit).
  bucket.add(platform ? 'hull' : 'superstructure', planSlab(surface, deck.floorY - 0.003, thickness, innerHoles, deck.def.outline.kind === 'slab' ? 0.035 : 0));
  // Teak deck surface wherever rooms do not cover it.
  for (const piece of subtractRects(surface, holes)) bucket.add('deck', planShape(piece, deck.floorY + 0.001));
  if (deck.def.outline.kind === 'hull') buildBulwark(deck, hull, surface, bucket);
  else if (platform) buildFascia(surface, deck.floorY, 0.18, bucket, 'hull', 0.03);
  else buildFascia(surface, deck.floorY, Math.max(thickness + 0.04, fascia), bucket);
}

/** Inner bulwark face and capping rail for decks set into the hull. */
function buildBulwark(deck: CompiledDeck, hull: HullModel, surface: Vec2[], bucket: GeometryBucket): void {
  const midSheer = hull.sheerY(0.5);
  if (deck.floorY + deck.ceilingHeight < midSheer - 0.2) return;
  const [sx0, sx1] = polygonBounds(surface);
  const poly = ensureCCW(surface);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    // Skip transverse edges (transom line or split-deck boundaries).
    if (Math.abs(b[0] - a[0]) < 0.05 && Math.abs(b[1] - a[1]) > 0.3) continue;
    if (Math.max(a[0], b[0]) < sx0 + 0.01 || Math.min(a[0], b[0]) > sx1 - 0.01) continue;
    const topA = Math.max(deck.floorY + 0.06, hull.sheerAtX(a[0]));
    const topB = Math.max(deck.floorY + 0.06, hull.sheerAtX(b[0]));
    const top = (topA + topB) / 2;
    // Inner face (facing inboard).
    const inward = !(a[1] > 0 === b[0] > a[0]);
    bucket.add('superstructure', wallQuad(a, b, deck.floorY, top, inward));
    bucket.add('superstructure', wallQuad(a, b, deck.floorY, top, !inward));
    // Cap from the inner face to the hull sheer line.
    const outer = (p: Vec2): Vec2 => {
      const s = hull.stationAtX(p[0]);
      const sp = hull.point(s, 1);
      return [p[0], Math.sign(p[1] || 1) * Math.max(Math.abs(p[1]), sp.z)];
    };
    const oa = outer(a);
    const ob = outer(b);
    const capGeo = new THREE.BufferGeometry();
    capGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([a[0], topA, a[1], b[0], topB, b[1], ob[0], topB, ob[1], oa[0], topA, oa[1]], 3),
    );
    capGeo.setIndex(a[1] >= 0 === b[0] > a[0] ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
    capGeo.computeVertexNormals();
    bucket.add('deck', capGeo);
  }
}

/* ------------------------------------------------------------------ */
/* Railings                                                            */
/* ------------------------------------------------------------------ */

export interface RailSegment {
  a: Vec2;
  b: Vec2;
  y: number;
  height: number;
}

export function collectRailSegments(yacht: CompiledYacht, deck: CompiledDeck, hull: HullModel): RailSegment[] {
  const segs: RailSegment[] = [];
  const isHullDeck = deck.def.outline.kind === 'hull';
  for (const wall of deck.walls) {
    if (wall.kind !== 'boundary') continue;
    for (const [t0, t1] of solidIntervals(wall)) {
      const a = pointOnSegment(wall, t0);
      const b = pointOnSegment(wall, t1);
      let base = deck.floorY;
      if (isHullDeck) {
        const mid = (a[0] + b[0]) / 2;
        const bulwarkTop = hull.sheerAtX(mid);
        // Inner hull boundaries are protected by the bulwark when it is high enough.
        const alongHull = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) * 0.4;
        if (alongHull && bulwarkTop >= deck.floorY + 0.85) continue;
        if (alongHull) base = Math.max(deck.floorY, bulwarkTop);
      }
      const height = deck.floorY + (deck.def.railHeight ?? 1.0) - base;
      if (height < 0.15) continue;
      segs.push({ a, b, y: base, height });
    }
  }
  // Guard rails around stair openings on the upper deck.
  for (const stair of yacht.stairs) {
    if (stair.upper !== deck.id) continue;
    const c: Vec2 = [(stair.rect[0] + stair.rect[1]) / 2, (stair.rect[2] + stair.rect[3]) / 2];
    if (!deck.rooms.some((r) => pointInPolygon(c, r.polygon))) continue;
    for (const edge of [stair.sideEdges[0], stair.sideEdges[1], stair.bottomEdge]) segs.push({ a: edge[0], b: edge[1], y: deck.floorY, height: 1.0 });
  }
  return segs;
}

interface RailPoint {
  p: Vec2;
  base: number;
  top: number;
}

/**
 * Joins railing segments that share endpoints (curved deck edges are many
 * short facets) into continuous runs, so the top rail is one smooth tube and
 * stanchions are spaced evenly along the run instead of sprouting at every facet.
 */
export function chainRailSegments(segs: RailSegment[]): RailPoint[][] {
  const key = (p: Vec2) => `${Math.round(p[0] * 40)}:${Math.round(p[1] * 40)}`;
  const ends = new Map<string, number[]>();
  segs.forEach((s, i) => {
    for (const p of [s.a, s.b]) ends.set(key(p), [...(ends.get(key(p)) ?? []), i]);
  });
  const used = new Set<number>();
  const compatible = (i: number, j: number) => Math.abs(segs[i]!.y - segs[j]!.y) < 0.08 && Math.abs(segs[i]!.y + segs[i]!.height - segs[j]!.y - segs[j]!.height) < 0.08;
  const chains: RailPoint[][] = [];
  // Open runs first (start at an end shared with no other segment), then closed loops.
  const order = [...segs.keys()].sort((i, j) => {
    const deg = (k: number) => Math.min((ends.get(key(segs[k]!.a))?.length ?? 1), (ends.get(key(segs[k]!.b))?.length ?? 1));
    return deg(i) - deg(j);
  });
  for (const start of order) {
    if (used.has(start)) continue;
    used.add(start);
    const s0 = segs[start]!;
    const pt = (p: Vec2, s: RailSegment): RailPoint => ({ p, base: s.y, top: s.y + s.height });
    let startEnd = s0.a;
    const degA = ends.get(key(s0.a))?.length ?? 1;
    const degB = ends.get(key(s0.b))?.length ?? 1;
    if (degB < degA) startEnd = s0.b;
    const chain: RailPoint[] = [pt(startEnd, s0), pt(startEnd === s0.a ? s0.b : s0.a, s0)];
    let current = start;
    for (;;) {
      const tail = chain[chain.length - 1]!.p;
      const next = (ends.get(key(tail)) ?? []).find((j) => !used.has(j) && compatible(current, j));
      if (next === undefined) break;
      used.add(next);
      const s = segs[next]!;
      const far = key(s.a) === key(tail) ? s.b : s.a;
      chain.push(pt(far, s));
      current = next;
    }
    chains.push(chain.filter((c, i) => i === 0 || Math.hypot(c.p[0] - chain[i - 1]!.p[0], c.p[1] - chain[i - 1]!.p[1]) > 0.01));
  }
  return chains.filter((c) => c.length >= 2);
}

/** Splits a run at sharp corners (rails bend smoothly along curves but meet at corners). */
function splitAtCorners(chain: RailPoint[], maxTurn = 0.6): RailPoint[][] {
  const out: RailPoint[][] = [];
  let piece: RailPoint[] = [chain[0]!];
  for (let i = 1; i < chain.length; i++) {
    piece.push(chain[i]!);
    if (i < chain.length - 1) {
      const a = chain[i - 1]!.p;
      const b = chain[i]!.p;
      const c = chain[i + 1]!.p;
      const turn = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
      if (turn > maxTurn) {
        out.push(piece);
        piece = [chain[i]!];
      }
    }
  }
  if (piece.length >= 2) out.push(piece);
  return out;
}

/** Positions at regular arc-length spacing along a run (both ends included). */
function alongRun(chain: RailPoint[], spacing: number): RailPoint[] {
  const cum = [0];
  for (let i = 1; i < chain.length; i++) cum.push(cum[i - 1]! + Math.hypot(chain[i]!.p[0] - chain[i - 1]!.p[0], chain[i]!.p[1] - chain[i - 1]!.p[1]));
  const total = cum[cum.length - 1]!;
  const n = Math.max(1, Math.round(total / spacing));
  const res: RailPoint[] = [];
  let seg = 0;
  for (let k = 0; k <= n; k++) {
    const d = (k / n) * total;
    while (seg < chain.length - 2 && cum[seg + 1]! < d) seg++;
    const t = cum[seg + 1]! > cum[seg]! ? (d - cum[seg]!) / (cum[seg + 1]! - cum[seg]!) : 0;
    const a = chain[seg]!;
    const b = chain[seg + 1]!;
    res.push({ p: [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t], base: a.base + (b.base - a.base) * t, top: a.top + (b.top - a.top) * t });
  }
  return res;
}

function railTube(points: THREE.Vector3[], radius: number, radial: number): THREE.BufferGeometry {
  if (points.length === 2) return rod(points[0]!, points[1]!, radius, radial);
  return tube(points, radius, false, radial);
}

export function buildRailings(segs: RailSegment[], style: RailingStyle, bucket: GeometryBucket, detail: number): void {
  if (style === 'none') return;
  const radial = Math.max(6, Math.round(10 * detail));
  if (style === 'solid') {
    // Solid bulwark with a teak capping rail.
    for (const s of segs) {
      const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      if (len < 0.05) continue;
      const top = s.y + s.height;
      bucket.add('superstructure', segmentBox(s.a, s.b, s.y, top - 0.05, 0.1));
      bucket.add('deck', segmentBox(s.a, s.b, top - 0.05, top, 0.16));
    }
    return;
  }
  for (const run of chainRailSegments(segs)) {
    for (const piece of splitAtCorners(run)) {
      const at = (r: RailPoint, h: number) => new THREE.Vector3(r.p[0], r.base + (r.top - r.base) * h, r.p[1]);
      // Continuous Ø38 mm top rail following the deck edge.
      bucket.add('railing', railTube(piece.map((r) => at(r, 1)), 0.019, radial));
      const posts = alongRun(piece, style === 'glass' ? 1.25 : 1.35);
      for (const r of posts) {
        const base = new THREE.Vector3(r.p[0], r.base, r.p[1]);
        if (style === 'glass') {
          // Slim flat stanchion holding the glass.
          bucket.add('railing', rod(base, at(r, 1), 0.014, 6));
        } else {
          bucket.add('railing', rod(base, at(r, 1), 0.0125, radial));
        }
        // Base flange.
        bucket.add('railing', cylinder(0.034, 0.038, 0.014, radial), { x: r.p[0], y: r.base + 0.007, z: r.p[1] });
      }
      if (style === 'glass') {
        for (let i = 0; i < piece.length - 1; i++) {
          const a = piece[i]!;
          const b = piece[i + 1]!;
          bucket.add('railGlass', wallQuad(a.p, b.p, Math.max(a.base, b.base) + 0.05, Math.min(a.top, b.top) - 0.045, true));
        }
      } else {
        // Two intermediate rails.
        for (const h of [0.36, 0.68]) bucket.add('railing', railTube(piece.map((r) => at(r, h)), 0.008, 6));
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Stairs                                                              */
/* ------------------------------------------------------------------ */

export function buildStair(stair: CompiledStair, bucket: GeometryBucket, detail: number): void {
  const { rect, axis, steps, rise, run, bottomY } = stair;
  const style = stair.def.style;
  const alongX = Math.abs(axis[0]) > 0.5;
  const tread: SurfaceKey = style === 'exterior' ? 'deck' : style === 'grand' ? 'marble' : 'wood';
  const side: SurfaceKey = style === 'exterior' ? 'superstructure' : 'wall';
  const [x0, x1, z0, z1] = rect;
  const width = stair.width;
  const stepRun = run / steps;
  const startAlong = axis[0] + axis[1] > 0 ? (alongX ? x0 : z0) : alongX ? x1 : z1;
  const dirSign = axis[0] + axis[1] > 0 ? 1 : -1;
  const centreCross = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
  const thick = style === 'floating' ? 0.09 : 0.05;
  for (let k = 0; k < steps; k++) {
    const along = startAlong + dirSign * stepRun * (k + 0.5);
    const top = bottomY + (rise * (k + 1)) / steps;
    const geo = style === 'grand' ? roundedBox(stepRun + 0.03, thick, width, 0.012, detail) : box(stepRun + 0.02, thick, width - (style === 'floating' ? 0.06 : 0));
    const pos = alongX ? { x: along, y: top - thick / 2, z: centreCross } : { x: centreCross, y: top - thick / 2, z: along, ry: Math.PI / 2 };
    bucket.add(tread, geo, pos);
    if (style === 'interior' || style === 'grand') {
      const riserH = rise / steps - thick;
      const rAlong = startAlong + dirSign * stepRun * k;
      const riser = box(0.02, Math.max(0.01, riserH), width);
      const rpos = alongX
        ? { x: rAlong + dirSign * 0.01, y: top - thick - riserH / 2, z: centreCross }
        : { x: centreCross, y: top - thick - riserH / 2, z: rAlong + dirSign * 0.01, ry: Math.PI / 2 };
      bucket.add(side === 'wall' ? 'ceiling' : side, riser, rpos);
    }
  }
  // Stringers / side panels and handrails along both sides.
  const angle = Math.atan2(rise, run);
  const slopeLen = Math.hypot(rise, run);
  for (const edge of stair.sideEdges) {
    const mid: Vec2 = [(edge[0][0] + edge[1][0]) / 2, (edge[0][1] + edge[1][1]) / 2];
    const stringer = box(slopeLen, style === 'floating' ? 0.05 : 0.32, 0.05);
    stringer.rotateZ(angle * dirSign);
    if (!alongX) stringer.rotateY(Math.PI / 2);
    bucket.add(style === 'floating' ? 'darkMetal' : side, stringer, { x: mid[0], y: bottomY + rise / 2 - 0.08, z: mid[1] });
    // A couple of steps (a short exterior rise) need no balustrade.
    if (rise < 0.75) continue;
    // Handrail 0.9 m above the pitch line.
    const start = alongX ? edge[0] : edge[0];
    const end = alongX ? edge[1] : edge[1];
    const startY = dirSign > 0 ? bottomY : bottomY + rise;
    const endY = dirSign > 0 ? bottomY + rise : bottomY;
    const inset = 0.06 * (edge === stair.sideEdges[0] ? 1 : -1);
    const off = (p: Vec2): Vec2 => (alongX ? [p[0], p[1] + inset] : [p[0] + inset, p[1]]);
    const s0 = off(start);
    const s1 = off(end);
    const rail = rod(new THREE.Vector3(s0[0], startY + 0.92, s0[1]), new THREE.Vector3(s1[0], endY + 0.92, s1[1]), 0.022, 8);
    bucket.add(style === 'grand' ? 'decor' : 'railing', rail);
    if (style === 'grand' || style === 'floating') {
      const g0: Vec2 = s0;
      const g1: Vec2 = s1;
      const glass = new THREE.BufferGeometry();
      glass.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [g0[0], startY + 0.08, g0[1], g1[0], endY + 0.08, g1[1], g1[0], endY + 0.88, g1[1], g0[0], startY + 0.88, g0[1]],
          3,
        ),
      );
      glass.setIndex([0, 1, 2, 0, 2, 3]);
      glass.computeVertexNormals();
      bucket.add('railGlass', glass);
    } else {
      // Balusters.
      const count = Math.max(2, Math.round(slopeLen / 0.9));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const x = s0[0] + (s1[0] - s0[0]) * t;
        const z = s0[1] + (s1[1] - s0[1]) * t;
        const y = startY + (endY - startY) * t;
        bucket.add('railing', rod(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + 0.92, z), 0.012, 5));
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Doors                                                               */
/* ------------------------------------------------------------------ */

export interface DoorObject {
  door: CompiledDoor;
  pivot: THREE.Group;
  kind: CompiledDoor['kind'];
  /** Animation state 0 (closed) → 1 (open). */
  amount: number;
  target: number;
  apply(amount: number): void;
}

export function buildDoor(door: CompiledDoor, floorY: number, materials: (key: SurfaceKey) => THREE.Material): DoorObject | null {
  if (door.kind === 'opening' || door.blocked) return null;
  const pivot = new THREE.Group();
  pivot.name = `door:${door.id}`;
  const width = door.width - 0.02;
  const height = door.height - 0.02;
  const half = door.width / 2;
  const hinge: Vec2 = [door.center[0] - door.dir[0] * half, door.center[1] - door.dir[1] * half];
  const angle = Math.atan2(-door.dir[1], door.dir[0]);
  pivot.position.set(hinge[0], floorY, hinge[1]);
  pivot.rotation.y = angle;
  const leaf = new THREE.Group();
  pivot.add(leaf);
  if (door.kind === 'glass-sliding') {
    const glass = new THREE.Mesh(box(width, height, 0.02), materials('railGlass'));
    glass.position.set(width / 2, height / 2, 0);
    const frame = new THREE.Mesh(box(width, 0.05, 0.05), materials('darkMetal'));
    frame.position.set(width / 2, height - 0.025, 0);
    const frameB = frame.clone();
    frameB.position.y = 0.025;
    const handle = new THREE.Mesh(box(0.03, 0.5, 0.06), materials('railing'));
    handle.position.set(width - 0.08, 1.05, 0);
    leaf.add(glass, frame, frameB, handle);
  } else {
    const mat = door.kind === 'watertight' ? materials('darkMetal') : door.kind === 'sliding' ? materials('wall') : materials('wood');
    const panel = new THREE.Mesh(door.kind === 'watertight' ? roundedBox(width, height, 0.05, 0.08, 1) : box(width, height, 0.04), mat);
    panel.position.set(width / 2, height / 2, 0);
    const handle = new THREE.Mesh(box(0.14, 0.025, 0.09), materials(door.kind === 'watertight' ? 'railing' : 'decor'));
    handle.position.set(width - 0.1, 1.02, 0);
    leaf.add(panel, handle);
  }
  leaf.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = true;
  });
  const obj: DoorObject = {
    door,
    pivot,
    kind: door.kind,
    amount: 0,
    target: 0,
    apply(amount: number) {
      obj.amount = amount;
      if (door.kind === 'hinged' || door.kind === 'watertight') {
        leaf.rotation.y = -amount * Math.PI * 0.52;
      } else {
        leaf.position.x = -amount * width * 0.96;
      }
    },
  };
  return obj;
}

/* ------------------------------------------------------------------ */
/* Light fixtures                                                      */
/* ------------------------------------------------------------------ */

export interface FixtureSet {
  mesh: THREE.InstancedMesh;
  roomOf: string[];
}

export function buildDownlights(deck: CompiledDeck, material: THREE.Material, yacht?: CompiledYacht): FixtureSet | null {
  const positions: { x: number; y: number; z: number; room: string }[] = [];
  for (const room of deck.rooms) {
    if (!room.enclosed) continue;
    const coffer = yacht ? cofferOf(yacht, room) : null;
    const [x0, x1, z0, z1] = room.inner;
    const nx = Math.max(1, Math.round((x1 - x0) / 1.7));
    const nz = Math.max(1, Math.round((z1 - z0) / 1.7));
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const x = x0 + ((x1 - x0) * (i + 0.5)) / nx;
        const z = z0 + ((z1 - z0) * (j + 0.5)) / nz;
        if (!pointInPolygon([x, z], room.polygon)) continue;
        // Downlights in a coffer's soffit band sit on its underside.
        const inBand = coffer && (x < coffer.inner[0] || x > coffer.inner[1] || z < coffer.inner[2] || z > coffer.inner[3]);
        positions.push({ x, y: inBand ? coffer.y - 0.004 : room.ceilingY - 0.006, z, room: room.id });
      }
    }
  }
  if (!positions.length) return null;
  const geo = new THREE.CircleGeometry(0.065, 12);
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, material, positions.length);
  const m = new THREE.Matrix4();
  const white = new THREE.Color(1, 1, 1);
  positions.forEach((p, i) => {
    m.makeTranslation(p.x, p.y, p.z);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, white);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.name = `downlights:${deck.id}`;
  return { mesh, roomOf: positions.map((p) => p.room) };
}

/** Recessed LED coves around enclosed rooms (ambient lighting). */
export function buildCoves(deck: CompiledDeck, bucket: GeometryBucket, yacht?: CompiledYacht): void {
  for (const room of deck.rooms) {
    if (!room.enclosed || room.area < 3 || (yacht && cofferOf(yacht, room))) continue;
    const [x0, x1, z0, z1] = room.inner;
    const y = room.ceilingY - 0.03;
    const edges: [Vec2, Vec2][] = [
      [
        [x0, z0],
        [x1, z0],
      ],
      [
        [x1, z0],
        [x1, z1],
      ],
      [
        [x1, z1],
        [x0, z1],
      ],
      [
        [x0, z1],
        [x0, z0],
      ],
    ];
    for (const [a, b] of edges) bucket.add('ambient', segmentBox(a, b, y - 0.012, y, 0.03));
  }
}

/* ------------------------------------------------------------------ */
/* Roofs                                                               */
/* ------------------------------------------------------------------ */

export function buildRoofs(yacht: CompiledYacht, deck: CompiledDeck, overhang: number, bucket: GeometryBucket, fascia = 0): void {
  const surfacesAbove = yacht.decks
    .filter((d) => d.floorY > deck.floorY)
    .map((d) => ({ d, poly: deckSurface(d) }))
    .filter((e) => e.poly.length >= 3);
  const uncovered = deck.rooms.filter((room) => {
    if (!room.enclosed) return false;
    return !surfacesAbove.some(
      (e) => e.d.floorY - room.ceilingY < 0.9 && room.polygon.every((p) => pointInPolygon(p, offsetPolygon(e.poly, 0.05))),
    );
  });
  if (!uncovered.length) return;
  // Group uncovered rooms by ceiling height.
  const byHeight = new Map<number, CompiledRoom[]>();
  for (const r of uncovered) {
    const key = Math.round(r.ceilingY * 100);
    byHeight.set(key, [...(byHeight.get(key) ?? []), r]);
  }
  for (const rooms of byHeight.values()) {
    const pts = rooms.flatMap((r) => r.polygon);
    const hull = simplifyPolygon(offsetPolygon(convexHull(pts), Math.max(0.25, overhang * 0.7)));
    const top = rooms[0]!.ceilingY + 0.24;
    bucket.add('superstructure', planSlab(hull, top, 0.24, [], 0.05));
    buildFascia(hull, top, Math.max(0.28, fascia * 0.85), bucket);
  }
}
