/**
 * Layout compiler: turns declarative yacht data into a fully resolved spatial
 * model shared by every subsystem (3D builder, collision, navigation, deck
 * plans, tours and interactions).
 */
import type {
  DeckDef,
  DeckOutlineDef,
  DeckPlanData,
  DoorKind,
  ExteriorFeature,
  Glazing,
  PlanRect,
  StairDef,
  Vec2,
} from '@/types/spatial';
import type { YachtDefinition } from '@/types/yacht';
import {
  clipPolygonConvex,
  distanceToSegment,
  ensureCCW,
  insetConvex,
  lerp,
  pointInPolygon,
  polygonArea,
  polygonBounds,
  polygonCentroid,
  rectToPolygon,
  simplifyPolygon,
  smoothstep,
} from '../core/math';
import { getHullModel, type HullModel } from '../geometry/hullModel';
import { footprintCorners, furnishRoom, type FurnishContext, type Side } from './furnish';
import type {
  CollisionSegment,
  CompiledDeck,
  CompiledRoom,
  CompiledStair,
  CompiledYacht,
  DeckFacade,
  FurnitureType,
  HullWindow,
  Interactable,
  LayoutIssue,
  WallOpening,
  WallSegment,
} from './types';
import { validateLayout } from './validate';
import { buildWalls, distanceToWall, pointOnSegment, roomAt, segmentParam, solidIntervals } from './walls';
import { buildNavGraph, isReachable, reachableSet } from '../physics/navigation';

export const DOOR_WIDTH: Record<DoorKind, number> = {
  hinged: 0.82,
  sliding: 0.95,
  'glass-sliding': 1.6,
  opening: 1.05,
  watertight: 0.75,
};

export const DOOR_HEIGHT = 2.02;
const WALL_INSET = 0.07;

export interface CompileOptions {
  /** Skip decorative furniture (low quality tier, server deck plans keep it). */
  lite?: boolean;
}

/* ------------------------------------------------------------------ */
/* Deck outlines                                                       */
/* ------------------------------------------------------------------ */

export function slabOutline(def: Extract<DeckOutlineDef, { kind: 'slab' }>, resolution = 28): Vec2[] {
  const { x0, x1, halfBeam: hb, noseStart } = def;
  const np = def.nosePower ?? 2;
  const r = Math.min(def.aftRadius ?? 0.5, hb * 0.9);
  const taper = def.aftTaper ?? 0;
  const hw = (x: number): number => {
    let w = hb * (1 - taper * (1 - smoothstep(x0, noseStart, x)));
    if (x > noseStart) {
      const t = Math.min(1, (x - noseStart) / Math.max(1e-3, x1 - noseStart));
      w *= Math.pow(Math.max(0, 1 - Math.pow(t, np)), 1 / np);
    }
    return w;
  };
  const half: Vec2[] = [];
  const square = x1 - noseStart < 0.05;
  const hw0 = hw(x0 + r);
  // Rounded aft corner (quarter circle) from the centreline edge to the side.
  half.push([x0, 0]);
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI - (Math.PI / 2) * (i / 6);
    half.push([x0 + r + Math.cos(a) * r, hw0 - r + Math.sin(a) * r]);
  }
  if (square) {
    half.push([x1, hw(x1 - 1e-3)], [x1, 0]);
  } else {
    for (let i = 1; i <= resolution; i++) {
      const t = i / resolution;
      const x = lerp(x0 + r, x1, 1 - Math.pow(1 - t, 1.4));
      half.push([x, i === resolution ? 0 : hw(x)]);
    }
  }
  const port = half
    .slice(1, -1)
    .reverse()
    .map(([x, z]) => [x, -z] as Vec2);
  return ensureCCW(simplifyPolygon([...half, ...port], 1e-4));
}

/**
 * Convex plan outline that lies inside the hull at height y. Near the keel the
 * forefoot's waterlines are hollow (a fine entry), so the convex hull of the
 * level line would bulge outside the shell. Instead the outline follows the
 * level line from its widest point while it stays convex, and where it turns
 * hollow it continues the last edge to the centreline: for a hollow curve that
 * extension lies inside it. The same is done aft toward the transom.
 */
export function inscribedOutline(hull: HullModel, y: number, inset: number): Vec2[] {
  const line = hull.levelLine(y);
  if (line.length < 3) return [];
  let iMax = 0;
  for (let i = 1; i < line.length; i++) if (line[i]![1] > line[iMax]![1]) iMax = i;
  const walk = (step: 1 | -1): Vec2[] => {
    const chain: Vec2[] = [line[iMax]!];
    let slope = 0;
    for (let i = iMax + step; i >= 0 && i < line.length; i += step) {
      const p = chain[chain.length - 1]!;
      const q = line[i]!;
      const dx = (q[0] - p[0]) * step;
      if (dx < 1e-6) continue;
      const s = (q[1] - p[1]) / dx;
      if (s <= slope + 1e-9) {
        chain.push(q);
        slope = s;
      } else {
        if (slope < 0) chain.push([p[0] - (p[1] / slope) * step, 0]);
        break;
      }
    }
    return chain;
  };
  const fwd = walk(1);
  const aft = walk(-1);
  const starboard = [...aft.reverse(), ...fwd.slice(1)];
  const port = starboard
    .slice(1, -1)
    .reverse()
    .filter((p) => p[1] > 1e-4)
    .map(([x, z]) => [x, -z] as Vec2);
  const poly = ensureCCW([...starboard, ...port]);
  return inset > 0 ? insetConvex(poly, inset) : poly;
}

export function deckOutline(hull: HullModel, deck: DeckDef): Vec2[] {
  const o = deck.outline;
  if (o.kind === 'hull') {
    const outline = hull.outline(deck.floorY + (o.sampleAbove ?? 0.05), o.inset ?? 0.15);
    // The hull narrows toward the keel: a deck sampled above its floor must not
    // reach outside the hull at floor level (rooms would poke through the shell,
    // and the sea would be seen in their corners).
    const atFloor = inscribedOutline(hull, deck.floorY + 0.02, 0.06);
    if (atFloor.length >= 3) {
      const clipped = clipPolygonConvex(outline, atFloor);
      if (clipped.length >= 3) return ensureCCW(clipped);
    }
    return outline;
  }
  return slabOutline(o);
}

/* ------------------------------------------------------------------ */
/* Rooms                                                               */
/* ------------------------------------------------------------------ */

/** Vertical slice [zMin, zMax] of a polygon at plan x (widest interval for concave shapes). */
function sliceAt(poly: Vec2[], x: number): [number, number] | null {
  const zs: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) continue;
    zs.push(a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]));
  }
  if (zs.length < 2) return null;
  zs.sort((p, q) => p - q);
  let best: [number, number] | null = null;
  for (let i = 0; i + 1 < zs.length; i += 2) {
    const lo = zs[i]!;
    const hi = zs[i + 1]!;
    if (!best || hi - lo > best[1] - best[0]) best = [lo, hi];
  }
  return best;
}

/**
 * Largest axis-aligned rectangle (approximately) inside a polygon, found by
 * searching x-intervals and intersecting the polygon's vertical slices.
 */
function innerRect(poly: Vec2[], margin: number): PlanRect {
  const [bx0, bx1] = polygonBounds(poly);
  const samples = 40;
  const xs: number[] = [];
  const slices: ([number, number] | null)[] = [];
  for (let i = 0; i <= samples; i++) {
    const x = lerp(bx0 + 1e-4, bx1 - 1e-4, i / samples);
    xs.push(x);
    slices.push(sliceAt(poly, x));
  }
  let best: PlanRect = [bx0 + margin, bx1 - margin, 0, 0];
  let bestScore = -Infinity;
  for (let i = 0; i < samples; i++) {
    let lo = -Infinity;
    let hi = Infinity;
    for (let j = i; j <= samples; j++) {
      const sl = slices[j];
      if (!sl) break;
      lo = Math.max(lo, sl[0]);
      hi = Math.min(hi, sl[1]);
      if (j === i) continue;
      const w = xs[j]! - xs[i]! - margin * 2;
      const d = hi - lo - margin * 2;
      if (w <= 0.2 || d <= 0.2) continue;
      // Favour area, but reward rectangles that can hold a 2 m bed or sofa.
      const score = w * d * Math.pow(Math.min(1, Math.min(w, d) / 1.8), 1.5) * (Math.min(w, d) >= 2.1 ? 1.15 : 1);
      if (score > bestScore) {
        bestScore = score;
        best = [xs[i]! + margin, xs[j]! - margin, lo + margin, hi - margin];
      }
    }
  }
  return best;
}


function compileRooms(deck: DeckDef, outline: Vec2[], issues: LayoutIssue[]): CompiledRoom[] {
  const rooms: CompiledRoom[] = [];
  for (const def of deck.rooms) {
    let poly: Vec2[] = def.polygon ? def.polygon.map((p) => [p[0], p[1]] as Vec2) : def.rect ? rectToPolygon(def.rect) : [];
    if (poly.length < 3) {
      issues.push({ severity: 'error', code: 'room-shape', message: `Room ${def.id} has no rect or polygon` });
      continue;
    }
    if (def.clip) poly = clipPolygonConvex(poly, outline);
    poly = ensureCCW(simplifyPolygon(poly, 1e-4));
    const area = polygonArea(poly);
    if (poly.length < 3 || area < 0.4) {
      issues.push({ severity: 'error', code: 'room-degenerate', message: `Room ${def.id} on ${deck.id} is degenerate (${area.toFixed(2)} m²)` });
      continue;
    }
    const bounds = polygonBounds(poly);
    const inner = innerRect(poly, def.enclosed ? WALL_INSET + 0.02 : 0.12);
    const centroid = polygonCentroid(poly);
    const ceiling = def.ceiling ?? deck.ceilingHeight;
    rooms.push({
      id: def.id,
      deckId: deck.id,
      def,
      name: def.name,
      kind: def.kind,
      enclosed: def.enclosed,
      glazing: def.glazing ?? (def.enclosed ? 'band' : 'none'),
      polygon: poly,
      bounds,
      inner,
      centroid,
      area,
      floorY: deck.floorY,
      ceilingY: deck.floorY + ceiling,
      spawn: { at: def.spawn?.at ?? centroid, yaw: def.spawn?.yaw ?? 0 },
    });
  }
  return rooms;
}

/* ------------------------------------------------------------------ */
/* Openings                                                            */
/* ------------------------------------------------------------------ */

function findSegment(walls: WallSegment[], p: Vec2, tolerance = 0.1): WallSegment | null {
  let best: WallSegment | null = null;
  let bestD = tolerance;
  for (const w of walls) {
    const d = distanceToWall(w, p, -0.02);
    const rank = w.kind === 'wall' ? d : d + 0.01;
    if (rank < bestD) {
      bestD = rank;
      best = w;
    }
  }
  return best;
}

/** Outermost wall segment spanning plan x on the given side (sign of z). */
function findSideSegment(walls: WallSegment[], x: number, sign: number): WallSegment | null {
  let best: WallSegment | null = null;
  let bestZ = -Infinity;
  for (const w of walls) {
    const xa = Math.min(w.a[0], w.b[0]);
    const xb = Math.max(w.a[0], w.b[0]);
    if (x < xa - 1e-3 || x > xb + 1e-3 || Math.abs(w.dir[0]) < 0.3) continue;
    const t = (x - w.a[0]) / (w.b[0] - w.a[0] || 1);
    const z = (w.a[1] + (w.b[1] - w.a[1]) * t) * sign;
    if (z > bestZ) {
      bestZ = z;
      best = w;
    }
  }
  return best;
}

function addOpening(seg: WallSegment, center: number, width: number, opening: Omit<WallOpening, 't0' | 't1'>): [number, number] {
  const half = width / 2;
  const t0 = Math.max(0.02, center - half);
  const t1 = Math.min(seg.length - 0.02, center + half);
  seg.openings.push({ ...opening, t0, t1 });
  return [t0, t1];
}

const GLAZING_SPEC: Record<Exclude<Glazing, 'none'>, { sill: number; head: (h: number) => number; spacing?: number; panel?: number }> = {
  band: { sill: 0.85, head: (h) => Math.min(h - 0.3, 1.9) },
  panoramic: { sill: 0.22, head: (h) => h - 0.22 },
  windshield: { sill: 0.95, head: (h) => h - 0.12 },
  hull: { sill: 0.78, head: () => 1.38 },
  porthole: { sill: 1.05, head: () => 1.45, spacing: 1.25, panel: 0.42 },
  underwater: { sill: 0.3, head: (h) => h - 0.35 },
};

function addWindows(seg: WallSegment, rooms: Map<string, CompiledRoom>): void {
  const left = seg.left ? rooms.get(seg.left) : undefined;
  const right = seg.right ? rooms.get(seg.right) : undefined;
  const inside = left?.enclosed && !right?.enclosed ? left : right?.enclosed && !left?.enclosed ? right : undefined;
  if (!inside || inside.glazing === 'none' || seg.length < 0.45) return;
  const outside = inside === left ? right : left;
  let glazing = inside.glazing;
  // Hull/porthole glazing only applies when the wall faces the hull, otherwise use bands.
  if ((glazing === 'hull' || glazing === 'porthole' || glazing === 'underwater') && outside) glazing = 'band';
  const spec = GLAZING_SPEC[glazing as Exclude<Glazing, 'none'>];
  const h = inside.ceilingY - inside.floorY;
  // Walls that follow a curved hull are split into short facets; keep their
  // windows continuous by using tiny end margins.
  const curved = inside.def.clip === true && (glazing === 'hull' || glazing === 'underwater' || glazing === 'panoramic');
  const margin = curved ? Math.min(0.06, seg.length * 0.05) : Math.min(0.25, seg.length * 0.2);
  const blocked = seg.openings.map((o) => [o.t0 - 0.18, o.t1 + 0.18] as [number, number]).sort((a, b) => a[0] - b[0]);
  const free: [number, number][] = [];
  let cursor = margin;
  for (const [a, b] of blocked) {
    if (a > cursor) free.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (seg.length - margin > cursor) free.push([cursor, seg.length - margin]);
  for (const [a, b] of free) {
    if (b - a < (curved ? 0.3 : 0.5)) continue;
    if (spec.spacing && spec.panel) {
      const count = Math.max(1, Math.floor((b - a) / spec.spacing));
      for (let i = 0; i < count; i++) {
        const c = a + ((b - a) / count) * (i + 0.5);
        seg.openings.push({ t0: c - spec.panel / 2, t1: c + spec.panel / 2, kind: 'window', sill: spec.sill, head: spec.head(h), glazing });
      }
    } else {
      seg.openings.push({ t0: a, t1: b, kind: 'window', sill: spec.sill, head: spec.head(h), glazing });
    }
  }
}

/** Liang–Barsky clip of segment a→b to a shrunken rect; returns the [t0, t1] parameter range or null. */
function clipSegmentToRect(a: Vec2, b: Vec2, rect: PlanRect, shrink: number): [number, number] | null {
  const [x0, x1, z0, z1] = [rect[0] + shrink, rect[1] - shrink, rect[2] + shrink, rect[3] - shrink];
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  let t0 = 0;
  let t1 = 1;
  const checks: [number, number][] = [
    [-dx, a[0] - x0],
    [dx, x1 - a[0]],
    [-dz, a[1] - z0],
    [dz, z1 - a[1]],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) return null;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return null;
      if (r < t1) t1 = r;
    }
  }
  return t1 > t0 ? [t0, t1] : null;
}

/* ------------------------------------------------------------------ */
/* Stairs                                                              */
/* ------------------------------------------------------------------ */

function compileStair(def: StairDef, decks: Map<string, CompiledDeck>, issues: LayoutIssue[]): CompiledStair | null {
  const lower = decks.get(def.from);
  const upper = decks.get(def.to);
  if (!lower || !upper) {
    issues.push({ severity: 'error', code: 'stair-deck', message: `Stair ${def.id} references unknown deck` });
    return null;
  }
  const [x0, x1, z0, z1] = def.rect;
  const axis: Vec2 = def.ascent === '+x' ? [1, 0] : def.ascent === '-x' ? [-1, 0] : def.ascent === '+z' ? [0, 1] : [0, -1];
  const alongX = def.ascent === '+x' || def.ascent === '-x';
  const run = alongX ? x1 - x0 : z1 - z0;
  const width = alongX ? z1 - z0 : x1 - x0;
  const rise = upper.floorY - lower.floorY;
  const edgeAt = (pos: 'min' | 'max'): [Vec2, Vec2] =>
    alongX
      ? pos === 'min'
        ? [
            [x0, z0],
            [x0, z1],
          ]
        : [
            [x1, z0],
            [x1, z1],
          ]
      : pos === 'min'
        ? [
            [x0, z0],
            [x1, z0],
          ]
        : [
            [x0, z1],
            [x1, z1],
          ];
  const positive = def.ascent === '+x' || def.ascent === '+z';
  const bottomEdge = edgeAt(positive ? 'min' : 'max');
  const topEdge = edgeAt(positive ? 'max' : 'min');
  const sideEdges: [[Vec2, Vec2], [Vec2, Vec2]] = alongX
    ? [
        [
          [x0, z0],
          [x1, z0],
        ],
        [
          [x0, z1],
          [x1, z1],
        ],
      ]
    : [
        [
          [x0, z0],
          [x0, z1],
        ],
        [
          [x1, z0],
          [x1, z1],
        ],
      ];
  const bottomMid: Vec2 = [(bottomEdge[0][0] + bottomEdge[1][0]) / 2, (bottomEdge[0][1] + bottomEdge[1][1]) / 2];
  const landing: Vec2 = [bottomMid[0] - axis[0] * 0.4, bottomMid[1] - axis[1] * 0.4];
  const landingRoom = roomAt(lower.rooms, landing);
  return {
    id: def.id,
    def,
    name: def.name ?? `${def.style === 'grand' ? 'Grand staircase' : 'Stairs'} to ${upper.name}`,
    lower: lower.id,
    upper: upper.id,
    rect: def.rect,
    axis,
    bottomY: lower.floorY,
    topY: upper.floorY,
    rise,
    run,
    width,
    steps: Math.max(2, Math.round(rise / 0.19)),
    bottomEdge,
    topEdge,
    sideEdges,
    exterior: def.style === 'exterior' || (landingRoom ? !landingRoom.enclosed : false),
  };
}

/* ------------------------------------------------------------------ */
/* Collision                                                           */
/* ------------------------------------------------------------------ */

function featurePolygons(feature: ExteriorFeature): Vec2[][] {
  switch (feature.kind) {
    case 'pool':
    case 'sunpad':
      return [rectToPolygon(feature.rect)];
    case 'jacuzzi': {
      const pts: Vec2[] = [];
      const n = 10;
      const r = feature.radius + 0.15;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        pts.push([feature.center[0] + Math.cos(a) * r, feature.center[1] + Math.sin(a) * r]);
      }
      return [pts];
    }
    case 'tender':
    case 'jetski': {
      const len = feature.kind === 'tender' ? feature.length : 3.1;
      const beam = feature.kind === 'tender' ? feature.length * 0.4 : 1.2;
      return [footprintCorners({ x: feature.center[0], z: feature.center[1], rot: feature.heading ?? 0, w: len, d: beam })];
    }
    case 'mast':
    case 'crane': {
      const c = feature.at;
      const sz = feature.kind === 'mast' ? 0.3 : 0.45;
      return [rectToPolygon([c[0] - sz, c[0] + sz, c[1] - sz, c[1] + sz])];
    }
    default:
      return [];
  }
}

function featureKeepOut(feature: ExteriorFeature): PlanRect | null {
  switch (feature.kind) {
    case 'pool':
    case 'sunpad':
    case 'hardtop':
    case 'bimini':
      return feature.kind === 'hardtop' || feature.kind === 'bimini'
        ? null
        : [feature.rect[0] - 0.6, feature.rect[1] + 0.6, feature.rect[2] - 0.6, feature.rect[3] + 0.6];
    case 'jacuzzi':
      return [
        feature.center[0] - feature.radius - 0.7,
        feature.center[0] + feature.radius + 0.7,
        feature.center[1] - feature.radius - 0.7,
        feature.center[1] + feature.radius + 0.7,
      ];
    case 'helipad':
      return [
        feature.center[0] - feature.radius,
        feature.center[0] + feature.radius,
        feature.center[1] - feature.radius,
        feature.center[1] + feature.radius,
      ];
    case 'tender':
      return [
        feature.center[0] - feature.length / 2 - 0.6,
        feature.center[0] + feature.length / 2 + 0.6,
        feature.center[1] - feature.length * 0.25 - 0.6,
        feature.center[1] + feature.length * 0.25 + 0.6,
      ];
    case 'jetski':
      return [feature.center[0] - 2, feature.center[0] + 2, feature.center[1] - 1, feature.center[1] + 1];
    case 'mast':
    case 'crane':
      return [feature.at[0] - 0.8, feature.at[0] + 0.8, feature.at[1] - 0.8, feature.at[1] + 0.8];
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Spawn points                                                        */
/* ------------------------------------------------------------------ */

function isClear(p: Vec2, room: CompiledRoom, segments: CollisionSegment[], clearance: number, solids: Vec2[][] = []): boolean {
  if (!pointInPolygon(p, room.polygon)) return false;
  for (const solid of solids) if (pointInPolygon(p, solid)) return false;
  for (const s of segments) if (distanceToSegment(p, s.a, s.b) < clearance) return false;
  for (let i = 0; i < room.polygon.length; i++) {
    if (distanceToSegment(p, room.polygon[i]!, room.polygon[(i + 1) % room.polygon.length]!) < clearance * 0.9) {
      // Room edges toward open neighbours are fine, but keep a margin from walls.
      if (room.enclosed) return false;
    }
  }
  return true;
}

/**
 * Sides of a room's inner rectangle that are mostly large windows (panoramic,
 * band or windshield glazing over at least 35% of the side), so furnishing keeps tall
 * pieces and wall-hung screens off the glass.
 */
function glazedSides(room: CompiledRoom, deck: CompiledDeck): Set<Side> {
  const [ix0, ix1, iz0, iz1] = room.inner;
  const covered: Record<Side, number> = { x0: 0, x1: 0, z0: 0, z1: 0 };
  for (const wall of deck.walls) {
    if (wall.left !== room.id && wall.right !== room.id) continue;
    const glass = wall.openings
      .filter((o) => o.kind === 'window' && (o.glazing === 'panoramic' || o.glazing === 'band' || o.glazing === 'windshield'))
      .reduce((sum, o) => sum + (o.t1 - o.t0), 0);
    if (glass <= 0) continue;
    const mid: Vec2 = [(wall.a[0] + wall.b[0]) / 2, (wall.a[1] + wall.b[1]) / 2];
    const alongX = Math.abs(wall.dir[0]) > Math.abs(wall.dir[1]);
    const candidates: [Side, number][] = alongX
      ? [['z0', Math.abs(mid[1] - iz0)], ['z1', Math.abs(mid[1] - iz1)]]
      : [['x0', Math.abs(mid[0] - ix0)], ['x1', Math.abs(mid[0] - ix1)]];
    const [side, dist] = candidates.sort((a, b) => a[1] - b[1])[0]!;
    if (dist < 0.9) covered[side] += glass;
  }
  const sides = new Set<Side>();
  for (const side of ['x0', 'x1', 'z0', 'z1'] as Side[]) {
    const length = side === 'x0' || side === 'x1' ? iz1 - iz0 : ix1 - ix0;
    if (length > 0 && covered[side] / length >= 0.35) sides.add(side);
  }
  return sides;
}

/** How much each furniture type contributes to a pleasing first view of a room. */
const VIEW_WEIGHT: Partial<Record<FurnitureType, number>> = {
  'bed-king': 5,
  'bed-double': 5,
  'bed-single': 3,
  sofa: 3,
  'sofa-l': 3.5,
  'sofa-u': 3.5,
  'outdoor-sofa': 3,
  'dining-table': 3,
  'helm-console': 3,
  bathtub: 2.5,
  vanity: 2,
  piano: 2,
  island: 2,
  'coffee-table': 1.5,
  armchair: 1.5,
  lounger: 1.5,
  sunpad: 1.5,
  'bar-counter': 1.5,
  rug: 0.5,
  plant: 0.4,
};
const FRONTAL = new Set<FurnitureType>(['bed-king', 'bed-double', 'bed-single', 'sofa', 'sofa-l', 'sofa-u', 'outdoor-sofa', 'vanity', 'helm-console', 'piano', 'bar-counter', 'armchair']);
const VIEW_HALF_ANGLE = (36 * Math.PI) / 180;

/**
 * Picks a standing point and heading that frames the room's main furniture group
 * (as an interior photographer would) instead of facing a bare wall. Rooms without
 * enough furniture keep the centroid / long-axis default.
 */
function composedSpawn(room: CompiledRoom, deck: CompiledDeck, inHole: (p: Vec2) => boolean): { at: Vec2; yaw: number } | null {
  const items = deck.furniture.filter((f) => f.roomId === room.id);
  const total = items.reduce((sum, f) => sum + (VIEW_WEIGHT[f.type] ?? 1), 0);
  if (items.length < 2 || total < 3) return null;
  const [bx0, bx1, bz0, bz1] = room.bounds;
  const longYaw = bx1 - bx0 >= bz1 - bz0 ? 0 : Math.PI / 2;
  // Only geometry near this room can block a standing point: test against that subset.
  const m = 0.6;
  const near = (a: Vec2, b: Vec2) => Math.max(a[0], b[0]) > bx0 - m && Math.min(a[0], b[0]) < bx1 + m && Math.max(a[1], b[1]) > bz0 - m && Math.min(a[1], b[1]) < bz1 + m;
  const segments = deck.collision.filter((s) => near(s.a, s.b));
  const solids = deck.solids.filter((poly) => poly.some((q) => q[0] > bx0 - m && q[0] < bx1 + m && q[1] > bz0 - m && q[1] < bz1 + m));
  // Coarser grid in large rooms keeps the search to a few hundred candidates.
  const step = Math.max(0.4, Math.sqrt(((bx1 - bx0) * (bz1 - bz0)) / 300));
  const angles = new Float64Array(items.length);
  const values = new Float64Array(items.length);
  let best: { at: Vec2; yaw: number } | null = null;
  let bestScore = -Infinity;
  for (let x = bx0 + 0.5; x < bx1 - 0.45; x += step) {
    for (let z = bz0 + 0.5; z < bz1 - 0.45; z += step) {
      const p: Vec2 = [x, z];
      if (inHole(p) || !isClear(p, room, segments, 0.5, solids)) continue;
      // Per-item terms that do not depend on the heading.
      for (let i = 0; i < items.length; i++) {
        const f = items[i]!;
        const dx = f.x - x;
        const dz = f.z - z;
        const dist = Math.hypot(dx, dz);
        const weight = VIEW_WEIGHT[f.type] ?? 1;
        angles[i] = Math.atan2(dz, dx);
        if (dist < 1.8) {
          // Pieces right in front of the lens crop badly: keep a photographer's distance.
          values[i] = -weight * 0.8;
          continue;
        }
        // Seen from the front (bed from its foot, sofa from across the table) reads best.
        const front = (-(Math.cos(f.rot) * dx) + Math.sin(f.rot) * dz) / dist;
        const facing = FRONTAL.has(f.type) ? 0.45 + 0.55 * Math.max(0, front) : 1;
        const nearF = Math.min(1, (dist - 1.8) / 1.8);
        // Beyond ~5.5 m furniture reads small: large rooms are framed from closer in.
        const farF = dist > 5.5 ? Math.max(0, 1 - (dist - 5.5) / 5) : 1;
        values[i] = weight * facing * nearF * farF;
      }
      for (let k = 0; k < 24; k++) {
        const yaw = (k / 24) * Math.PI * 2 - Math.PI;
        let score = 0.25 * Math.abs(Math.cos(yaw - longYaw));
        for (let i = 0; i < items.length; i++) {
          let diff = Math.abs(angles[i]! - yaw);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff > VIEW_HALF_ANGLE) continue;
          const v = values[i]!;
          score += v < 0 ? v : v * (0.3 + 0.7 * Math.cos((diff / VIEW_HALF_ANGLE) * (Math.PI / 2)));
        }
        if (score > bestScore) {
          bestScore = score;
          best = { at: p, yaw };
        }
      }
    }
  }
  return best;
}

function resolveSpawn(room: CompiledRoom, deck: CompiledDeck, holes: PlanRect[]): { at: Vec2; yaw: number } {
  const inHole = (p: Vec2) => holes.some((h) => p[0] > h[0] - 0.45 && p[0] < h[1] + 0.45 && p[1] > h[2] - 0.45 && p[1] < h[3] + 0.45);
  if (!room.def.spawn) {
    const composed = composedSpawn(room, deck, inHole);
    if (composed) return composed;
  }
  const start = room.def.spawn?.at ?? room.centroid;
  const yaw = room.def.spawn?.yaw ?? (Math.abs(room.bounds[1] - room.bounds[0]) >= Math.abs(room.bounds[3] - room.bounds[2]) ? 0 : Math.PI / 2);
  const segs = deck.collision;
  for (let radius = 0; radius < 6; radius += 0.2) {
    const steps = radius === 0 ? 1 : Math.ceil((radius * Math.PI * 2) / 0.25);
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const p: Vec2 = [start[0] + Math.cos(a) * radius, start[1] + Math.sin(a) * radius];
      if (!inHole(p) && isClear(p, room, segs, 0.42, deck.solids)) return { at: p, yaw };
    }
  }
  return { at: start, yaw };
}


/** Glazing that belongs to the hull rather than to the superstructure. */
const HULL_GLAZING = new Set<Glazing>(['hull', 'porthole', 'underwater']);
/** Half the exterior wall thickness: the outer face of an exterior wall (architecture EXT_WALL / 2). */
export const FACADE_FACE = 0.08;

/**
 * Exterior facade. Marks the walls between an enclosed room and the outside,
 * gives the deck one continuous glazing band (from the lowest sill to the
 * highest head of its exterior windows, so the dark bands line up across the
 * whole superstructure as they do on real yachts, glass over structure where
 * there is no window behind) and rakes forward-facing walls where the design
 * calls for it and there is deck in front to carry the plinth.
 */
function computeFacade(deck: CompiledDeck, hull: HullModel, rakeDeg: number): void {
  const rooms = new Map(deck.rooms.map((r) => [r.id, r]));
  const hullDeck = deck.def.outline.kind === 'hull';
  const exterior: WallSegment[] = [];
  let bottom = Infinity;
  let top = -Infinity;
  let ceiling = Infinity;
  for (const seg of deck.walls) {
    delete seg.facade;
    if (seg.kind !== 'wall') continue;
    const left = seg.left ? rooms.get(seg.left) : undefined;
    const right = seg.right ? rooms.get(seg.right) : undefined;
    const leftIn = Boolean(left?.enclosed);
    if (leftIn === Boolean(right?.enclosed)) continue;
    const inside = leftIn ? left! : right!;
    const outsideRoom = leftIn ? right : left;
    if (hullDeck && !outsideRoom) {
      // Walls against the hull side are only seen from outside where they rise clear of the sheer.
      const mid = pointOnSegment(seg, seg.length / 2);
      if (deck.floorY + seg.height < hull.sheerAtX(mid[0]) + 0.3) continue;
    }
    seg.facade = { outward: leftIn ? -1 : 1, rake: 0 };
    exterior.push(seg);
    ceiling = Math.min(ceiling, inside.ceilingY - inside.floorY);
    for (const o of seg.openings) {
      if (o.kind !== 'window' || (o.glazing && HULL_GLAZING.has(o.glazing))) continue;
      bottom = Math.min(bottom, o.sill);
      top = Math.max(top, o.head);
    }
  }
  if (!Number.isFinite(bottom) || !exterior.length) {
    for (const seg of exterior) delete seg.facade;
    deck.facade = null;
    return;
  }
  const band: DeckFacade = { bottom: Math.max(0.08, bottom), top: Math.min(top, ceiling - 0.08) };
  deck.facade = band;
  const tanA = Math.tan((rakeDeg * Math.PI) / 180);
  if (Math.abs(tanA) < 1e-3) return;
  for (const seg of exterior) {
    const f = seg.facade!;
    const out: Vec2 = [seg.normal[0] * f.outward, seg.normal[1] * f.outward];
    if (out[0] < 0.6) continue;
    if (seg.openings.some((o) => o.kind === 'door' || o.kind === 'stair')) continue;
    const full = Math.max(-0.42, Math.min(0.5, tanA * (band.top - band.bottom)));
    let rake = full;
    if (full > 0) {
      // The plinth under a swept windscreen stands on the open deck in front:
      // rake only as far as still leaves a full walkway (1.2 m) clear of it,
      // including at the corners where visitors walk round to the bow.
      const clearFor = (r: number) =>
        [0.02, 0.15, 0.5, 0.85, 0.98].every((t) => {
          const p = pointOnSegment(seg, seg.length * t);
          const d = FACADE_FACE + r + 1.2;
          const probe = roomAt(deck.rooms, [p[0] + out[0] * d, p[1] + out[1] * d]);
          return probe !== null && !probe.enclosed;
        });
      rake = [full, full * 0.6, full * 0.3].find(clearFor) ?? 0;
    }
    f.rake = rake;
  }
}

function buildDeckCollision(deck: CompiledDeck, stairs: CompiledStair[]): void {
  const segs: CollisionSegment[] = [];
  for (const wall of deck.walls) {
    for (const [t0, t1] of solidIntervals(wall)) {
      segs.push({ a: pointOnSegment(wall, t0), b: pointOnSegment(wall, t1), kind: wall.kind === 'wall' ? 'wall' : 'boundary' });
    }
    // A raked windscreen's plinth stands proud of the wall: keep visitors outside it.
    const f = wall.facade;
    if (f && f.rake > 0) {
      const d = FACADE_FACE + f.rake;
      const o: Vec2 = [wall.normal[0] * f.outward * d, wall.normal[1] * f.outward * d];
      segs.push({ a: [wall.a[0] + o[0], wall.a[1] + o[1]], b: [wall.b[0] + o[0], wall.b[1] + o[1]], kind: 'wall' });
    }
  }
  for (const door of deck.doors) {
    if (!door.blocked) continue;
    const half = door.width / 2;
    segs.push({
      a: [door.center[0] - door.dir[0] * half, door.center[1] - door.dir[1] * half],
      b: [door.center[0] + door.dir[0] * half, door.center[1] + door.dir[1] * half],
      kind: 'wall',
    });
  }
  for (const stair of stairs) {
    if (stair.lower === deck.id) {
      segs.push({ a: stair.sideEdges[0][0], b: stair.sideEdges[0][1], kind: 'stair' });
      segs.push({ a: stair.sideEdges[1][0], b: stair.sideEdges[1][1], kind: 'stair' });
      segs.push({ a: stair.topEdge[0], b: stair.topEdge[1], kind: 'stair' });
    }
    if (stair.upper === deck.id) {
      segs.push({ a: stair.sideEdges[0][0], b: stair.sideEdges[0][1], kind: 'stair' });
      segs.push({ a: stair.sideEdges[1][0], b: stair.sideEdges[1][1], kind: 'stair' });
      segs.push({ a: stair.bottomEdge[0], b: stair.bottomEdge[1], kind: 'stair' });
    }
  }
  const solids: Vec2[][] = [];
  for (const item of deck.furniture) {
    if (!item.collide || item.h < 0.2) continue;
    const c = footprintCorners(item);
    solids.push(c);
    for (let i = 0; i < 4; i++) segs.push({ a: c[i]!, b: c[(i + 1) % 4]!, kind: 'furniture' });
  }
  for (const f of deck.features) {
    for (const poly of featurePolygons(f)) {
      solids.push(poly);
      for (let i = 0; i < poly.length; i++) segs.push({ a: poly[i]!, b: poly[(i + 1) % poly.length]!, kind: 'feature' });
    }
  }
  deck.collision = segs;
  deck.solids = solids;
}

function resolveSpawns(deck: CompiledDeck, stairs: CompiledStair[]): void {
  const holes = stairs.filter((s) => s.lower === deck.id || s.upper === deck.id).map((s) => s.rect);
  for (const room of deck.rooms) room.spawn = resolveSpawn(room, deck, holes);
}

/**
 * Verifies with the navigation graph that every room can be reached from the
 * main open deck; if a room is cut off, removes the furniture item nearest to
 * its doors (in the room or a neighbour) and tries again.
 */
function healConnectivity(decks: CompiledDeck[], stairs: CompiledStair[], slug: string): void {
  const shim = { slug, decks, stairs } as unknown as CompiledYacht;
  for (let iteration = 0; iteration < 40; iteration++) {
    const graph = buildNavGraph(shim);
    const rooms = decks.flatMap((d) => d.rooms.map((r) => ({ deck: d, room: r })));
    const root =
      rooms.find((e) => ['aft-deck', 'cockpit', 'pool-deck'].includes(e.room.kind)) ?? rooms.find((e) => !e.room.enclosed) ?? rooms[0];
    if (!root) return;
    const reach = reachableSet(graph, { deckId: root.deck.id, x: root.room.spawn.at[0], z: root.room.spawn.at[1] });
    const blocked = rooms.filter((e) => !isReachable(graph, reach, { deckId: e.deck.id, x: e.room.spawn.at[0], z: e.room.spawn.at[1] }));
    if (!blocked.length) return;
    let changed = false;
    for (const { deck, room } of blocked) {
      const doors = deck.doors.filter((d) => d.left === room.id || d.right === room.id);
      const neighbours = new Set<string>([room.id, ...doors.flatMap((d) => [d.left, d.right]).filter((x): x is string => Boolean(x))]);
      const anchors: Vec2[] = doors.length ? doors.map((d) => d.center) : [room.centroid];
      let best: { index: number; dist: number } | null = null;
      deck.furniture.forEach((item, index) => {
        if (!neighbours.has(item.roomId) || !item.collide) return;
        const dist = Math.min(...anchors.map((a) => Math.hypot(item.x - a[0], item.z - a[1]) - Math.max(item.w, item.d) / 2));
        if (!best || dist < best.dist) best = { index, dist };
      });
      const chosen = best as { index: number; dist: number } | null;
      if (chosen) {
        deck.furniture.splice(chosen.index, 1);
        changed = true;
      }
      buildDeckCollision(deck, stairs);
      resolveSpawns(deck, stairs);
    }
    if (!changed) return;
  }
}

/* ------------------------------------------------------------------ */
/* Compile                                                             */
/* ------------------------------------------------------------------ */

export function compileYacht(yacht: YachtDefinition, plan: DeckPlanData, options: CompileOptions = {}): CompiledYacht {
  const issues: LayoutIssue[] = [];
  const hull = getHullModel(yacht.hull);
  const sortedDecks = [...plan.decks].sort((a, b) => a.floorY - b.floorY);
  const decks = new Map<string, CompiledDeck>();

  sortedDecks.forEach((def, index) => {
    const outline = deckOutline(hull, def);
    const rooms = compileRooms(def, outline, issues);
    const walls = buildWalls(def.id, rooms, def.ceilingHeight);
    decks.set(def.id, {
      id: def.id,
      index,
      def,
      name: def.name,
      short: def.short,
      floorY: def.floorY,
      ceilingHeight: def.ceilingHeight,
      outline,
      rooms,
      walls,
      doors: [],
      holes: [],
      furniture: [],
      collision: [],
      solids: [],
      features: def.features ?? [],
      bounds: polygonBounds(outline),
      facade: null,
    });
  });

  // Doors.
  for (const deck of decks.values()) {
    const roomMap = new Map(deck.rooms.map((r) => [r.id, r]));
    for (const def of deck.def.doors) {
      const seg = Math.abs(def.at[1]) >= 50 ? findSideSegment(deck.walls, def.at[0], Math.sign(def.at[1])) : findSegment(deck.walls, def.at);
      if (!seg) {
        issues.push({ severity: 'error', code: 'door-unplaced', message: `Door ${def.id} on ${deck.id} is not on a wall` });
        continue;
      }
      const width = def.width ?? DOOR_WIDTH[def.kind];
      const height = def.head ?? Math.min(DOOR_HEIGHT, seg.height - 0.15);
      const sill = def.sill ?? 0;
      const at: Vec2 = Math.abs(def.at[1]) >= 50 ? pointOnSegment(seg, segmentParam(seg, [def.at[0], 0])) : def.at;
      const [t0, t1] = addOpening(seg, segmentParam(seg, at), width, { kind: 'door', sill, head: height, doorId: def.id });
      const center = pointOnSegment(seg, (t0 + t1) / 2);
      const probe = (sign: number) => roomAt(deck.rooms, [center[0] + seg.normal[0] * 0.35 * sign, center[1] + seg.normal[1] * 0.35 * sign]);
      const leftRoom = probe(1);
      const rightRoom = probe(-1);
      const other = leftRoom && rightRoom ? `${leftRoom.name} · ${rightRoom.name}` : (leftRoom ?? rightRoom)?.name ?? 'Exterior';
      deck.doors.push({
        id: def.id,
        deckId: deck.id,
        kind: def.kind,
        segmentId: seg.id,
        center,
        dir: seg.dir,
        normal: seg.normal,
        width: t1 - t0,
        height,
        left: leftRoom?.id ?? null,
        right: rightRoom?.id ?? null,
        blocked: !leftRoom || !rightRoom,
        label: other,
        auto: false,
      });
    }
    void roomMap;
  }

  // Stairs.
  const stairs: CompiledStair[] = [];
  for (const def of plan.stairs) {
    const stair = compileStair(def, decks, issues);
    if (!stair) continue;
    stairs.push(stair);
    const lower = decks.get(stair.lower)!;
    const upper = decks.get(stair.upper)!;
    upper.holes.push(stair.rect);
    const cut = (deck: CompiledDeck, edge: [Vec2, Vec2]) => {
      const mid: Vec2 = [(edge[0][0] + edge[1][0]) / 2, (edge[0][1] + edge[1][1]) / 2];
      const seg = findSegment(deck.walls, mid, 0.12);
      if (seg) addOpening(seg, segmentParam(seg, mid), stair.width, { kind: 'stair', sill: 0, head: DOOR_HEIGHT });
    };
    cut(lower, stair.bottomEdge);
    cut(upper, stair.topEdge);
    // Remove wall or railing segments that cross the stair footprint itself.
    for (const deck of [lower, upper]) {
      for (const seg of deck.walls) {
        const range = clipSegmentToRect(seg.a, seg.b, stair.rect, 0.02);
        if (!range) continue;
        const [t0, t1] = range;
        if ((t1 - t0) * seg.length < 0.05) continue;
        seg.openings.push({ t0: t0 * seg.length, t1: t1 * seg.length, kind: 'stair', sill: 0, head: DOOR_HEIGHT });
      }
    }
  }

  // Windows (after doors so they avoid door openings).
  for (const deck of decks.values()) {
    const roomMap = new Map(deck.rooms.map((r) => [r.id, r]));
    for (const seg of deck.walls) if (seg.kind === 'wall') addWindows(seg, roomMap);
    computeFacade(deck, hull, yacht.exterior.frontRake ?? 0);
  }

  // Furniture.
  for (const deck of decks.values()) {
    for (const room of deck.rooms) {
      const keepOut: PlanRect[] = [];
      const doorSides = new Set<Side>();
      const [ix0, ix1, iz0, iz1] = room.inner;
      for (const door of deck.doors) {
        if (door.left !== room.id && door.right !== room.id) continue;
        const half = door.width / 2 + 0.1;
        const depth = 1.0;
        const pts: Vec2[] = [
          [door.center[0] - door.dir[0] * half - door.normal[0] * depth, door.center[1] - door.dir[1] * half - door.normal[1] * depth],
          [door.center[0] + door.dir[0] * half + door.normal[0] * depth, door.center[1] + door.dir[1] * half + door.normal[1] * depth],
          [door.center[0] - door.dir[0] * half + door.normal[0] * depth, door.center[1] - door.dir[1] * half + door.normal[1] * depth],
          [door.center[0] + door.dir[0] * half - door.normal[0] * depth, door.center[1] + door.dir[1] * half - door.normal[1] * depth],
        ];
        keepOut.push(polygonBounds(pts));
        const c = door.center;
        const tol = 0.35;
        if (Math.abs(c[0] - ix0) < tol) doorSides.add('x0');
        if (Math.abs(c[0] - ix1) < tol) doorSides.add('x1');
        if (Math.abs(c[1] - iz0) < tol) doorSides.add('z0');
        if (Math.abs(c[1] - iz1) < tol) doorSides.add('z1');
      }
      for (const stair of stairs) {
        if (stair.lower !== deck.id && stair.upper !== deck.id) continue;
        const [sx0, sx1, sz0, sz1] = stair.rect;
        keepOut.push([sx0 - 0.12, sx1 + 0.12, sz0 - 0.12, sz1 + 0.12]);
        // Landing zone in front of the entry edge used on this deck.
        const edge = stair.lower === deck.id ? stair.bottomEdge : stair.topEdge;
        const outward: Vec2 = stair.lower === deck.id ? [-stair.axis[0], -stair.axis[1]] : stair.axis;
        const land: Vec2[] = [
          edge[0],
          edge[1],
          [edge[0][0] + outward[0] * 1.2, edge[0][1] + outward[1] * 1.2],
          [edge[1][0] + outward[0] * 1.2, edge[1][1] + outward[1] * 1.2],
        ];
        const lb = polygonBounds(land);
        keepOut.push([lb[0] - 0.75, lb[1] + 0.75, lb[2] - 0.75, lb[3] + 0.75]);
      }
      // Openings in walls (stairs) also need clearance.
      for (const seg of deck.walls) {
        if (seg.left !== room.id && seg.right !== room.id) continue;
        for (const o of seg.openings) {
          if (o.kind !== 'stair') continue;
          const c = pointOnSegment(seg, (o.t0 + o.t1) / 2);
          keepOut.push([c[0] - 1.1, c[0] + 1.1, c[1] - 1.1, c[1] + 1.1]);
        }
      }
      for (const f of deck.features) {
        const k = featureKeepOut(f);
        if (k) keepOut.push(k);
      }
      // Open rooms flow into neighbouring open areas: keep those edges clear
      // and never treat them as walls to furnish against.
      if (!room.enclosed) {
        const probe = 0.35;
        const sides: { side: Side; pts: Vec2[]; strip: PlanRect }[] = [
          { side: 'x0', pts: [0.25, 0.5, 0.75].map((t) => [ix0 - probe, iz0 + (iz1 - iz0) * t] as Vec2), strip: [ix0 - 0.2, ix0 + 1.3, iz0, iz1] },
          { side: 'x1', pts: [0.25, 0.5, 0.75].map((t) => [ix1 + probe, iz0 + (iz1 - iz0) * t] as Vec2), strip: [ix1 - 1.3, ix1 + 0.2, iz0, iz1] },
          { side: 'z0', pts: [0.25, 0.5, 0.75].map((t) => [ix0 + (ix1 - ix0) * t, iz0 - probe] as Vec2), strip: [ix0, ix1, iz0 - 0.2, iz0 + 1.3] },
          { side: 'z1', pts: [0.25, 0.5, 0.75].map((t) => [ix0 + (ix1 - ix0) * t, iz1 + probe] as Vec2), strip: [ix0, ix1, iz1 - 1.3, iz1 + 0.2] },
        ];
        for (const sd of sides) {
          const neighbours = sd.pts.map((pt) => roomAt(deck.rooms, pt)).filter((r) => r && r.id !== room.id);
          if (neighbours.length >= 2) {
            doorSides.add(sd.side);
            keepOut.push(sd.strip);
          }
        }
      }
      const ctx: FurnishContext = { keepOut, doorSides, glazedSides: glazedSides(room, deck), style: plan.interiorStyle, lite: options.lite ?? false };
      deck.furniture.push(...furnishRoom(room, ctx));
    }
  }

  // Collision segments and spawn points.
  for (const deck of decks.values()) buildDeckCollision(deck, stairs);
  for (const deck of decks.values()) resolveSpawns(deck, stairs);

  // Self-healing furnishing: guarantee every room is reachable.
  healConnectivity([...decks.values()], stairs, plan.slug);

  // Hull windows.
  const hullWindows: HullWindow[] = [];
  for (const deck of decks.values()) {
    if (deck.def.outline.kind !== 'hull') continue;
    for (const wall of deck.walls) {
      for (const o of wall.openings) {
        if (o.kind !== 'window' || !o.glazing || !['hull', 'porthole', 'underwater'].includes(o.glazing)) continue;
        if (Math.abs(wall.dir[0]) < 0.55) continue;
        const a = pointOnSegment(wall, o.t0);
        const b = pointOnSegment(wall, o.t1);
        const zMid = (a[1] + b[1]) / 2;
        hullWindows.push({
          id: `${wall.id}-${o.t0.toFixed(2)}`,
          roomId: (wall.left ?? wall.right)!,
          side: zMid < 0 ? 'port' : 'starboard',
          x0: Math.min(a[0], b[0]),
          x1: Math.max(a[0], b[0]),
          y0: deck.floorY + o.sill,
          y1: deck.floorY + o.head,
          glazing: o.glazing,
        });
      }
    }
  }

  hullWindows.sort((a, b) => (a.roomId + a.side).localeCompare(b.roomId + b.side) || a.x0 - b.x0);
  const mergedWindows: HullWindow[] = [];
  for (const w of hullWindows) {
    const last = mergedWindows[mergedWindows.length - 1];
    if (
      last &&
      last.roomId === w.roomId &&
      last.side === w.side &&
      last.glazing === w.glazing &&
      w.glazing !== 'porthole' &&
      w.x0 - last.x1 < 0.35
    ) {
      last.x1 = Math.max(last.x1, w.x1);
    } else {
      mergedWindows.push({ ...w });
    }
  }
  hullWindows.length = 0;
  hullWindows.push(...mergedWindows);

  const deckList = [...decks.values()];
  const interactables = buildInteractables(deckList, plan, hull);

  let xMin = hull.xAft - 2;
  let xMax = hull.xFore;
  let yMax = 0;
  let zMax = yacht.hull.beam / 2;
  for (const d of deckList) {
    xMin = Math.min(xMin, d.bounds[0]);
    xMax = Math.max(xMax, d.bounds[1]);
    zMax = Math.max(zMax, Math.abs(d.bounds[2]), Math.abs(d.bounds[3]));
    yMax = Math.max(yMax, d.floorY + (d.rooms.some((r) => r.enclosed) ? d.ceilingHeight : 1.2));
  }
  for (const d of deckList)
    for (const f of d.features) if (f.kind === 'mast') yMax = Math.max(yMax, d.floorY + f.height);

  const compiled: CompiledYacht = {
    slug: plan.slug,
    hull,
    decks: deckList,
    stairs,
    hullWindows,
    openings: plan.openings,
    interactables,
    highlightTour: plan.highlightTour,
    issues,
    bounds: [xMin, xMax, -yacht.hull.draft - 0.6, yMax, -zMax, zMax],
  };
  issues.push(...validateLayout(compiled));
  return compiled;
}

function buildInteractables(decks: CompiledDeck[], plan: DeckPlanData, hull: HullModel): Interactable[] {
  const list: Interactable[] = [];
  for (const deck of decks) {
    const y = deck.floorY;
    for (const door of deck.doors) {
      if (door.kind === 'opening' || door.blocked) continue;
      list.push({
        id: door.id,
        kind: 'door',
        label: door.label,
        deckId: deck.id,
        roomId: door.left ?? door.right,
        position: [door.center[0], y + 1.1, door.center[1]],
        radius: 1.7,
        targetId: door.id,
      });
    }
    for (const room of deck.rooms) {
      if (!room.enclosed) continue;
      const door = deck.doors.find((d) => d.left === room.id || d.right === room.id);
      const anchor: Vec2 = door
        ? [door.center[0] + door.normal[0] * (door.left === room.id ? 0.6 : -0.6), door.center[1] + door.normal[1] * (door.left === room.id ? 0.6 : -0.6)]
        : room.spawn.at;
      list.push({
        id: `${room.id}-lights`,
        kind: 'light',
        label: `${room.name} lighting`,
        deckId: deck.id,
        roomId: room.id,
        position: [anchor[0], y + 1.25, anchor[1]],
        radius: 2.2,
        targetId: room.id,
      });
      if (room.def.curtains) {
        list.push({
          id: `${room.id}-curtains`,
          kind: 'curtains',
          label: `${room.name} curtains`,
          deckId: deck.id,
          roomId: room.id,
          position: [room.centroid[0], y + 1.3, room.centroid[1]],
          radius: Math.max(2.6, Math.sqrt(room.area) * 0.7),
          targetId: room.id,
        });
      }
    }
    for (const item of deck.furniture) {
      if (!item.interactive) continue;
      const kind =
        item.type === 'helm-console'
          ? 'console'
          : item.type === 'tv' || item.type === 'sideboard' || item.type === 'cinema-screen'
            ? 'screen'
            : item.type === 'lounger'
              ? 'loungers'
              : 'table';
      const room = deck.rooms.find((r) => r.id === item.roomId);
      const labels: Record<string, string> = {
        console: 'Navigation console',
        screen: item.type === 'cinema-screen' ? 'Cinema screen' : 'Entertainment display',
        loungers: 'Sun lounger backrests',
        table: 'Convertible table',
      };
      list.push({
        id: item.interactive,
        kind,
        label: `${labels[kind]} · ${room?.name ?? ''}`.trim(),
        deckId: deck.id,
        roomId: item.roomId,
        position: [item.x, y + Math.min(1.2, item.h + 0.2), item.z],
        radius: kind === 'screen' ? 3.2 : 2.2,
        targetId: item.interactive,
      });
    }
    for (const f of deck.features) {
      if (f.kind === 'pool') {
        list.push({
          id: `${f.id}-light`,
          kind: 'pool-light',
          label: `${f.label} lighting`,
          deckId: deck.id,
          roomId: roomAt(deck.rooms, [(f.rect[0] + f.rect[1]) / 2, (f.rect[2] + f.rect[3]) / 2])?.id ?? null,
          position: [(f.rect[0] + f.rect[1]) / 2, y + 0.8, (f.rect[2] + f.rect[3]) / 2],
          radius: Math.max(f.rect[1] - f.rect[0], f.rect[3] - f.rect[2]) / 2 + 1.8,
          targetId: f.id,
        });
      }
      if (f.kind === 'jacuzzi') {
        list.push({
          id: `${f.id}-spa`,
          kind: 'jacuzzi',
          label: `${f.label} jets and lighting`,
          deckId: deck.id,
          roomId: roomAt(deck.rooms, f.center)?.id ?? null,
          position: [f.center[0], y + 0.8, f.center[1]],
          radius: f.radius + 1.8,
          targetId: f.id,
        });
      }
    }
  }
  for (const opening of plan.openings) {
    const midSpan = (opening.span[0] + opening.span[1]) / 2;
    const midY = (opening.y[0] + opening.y[1]) / 2;
    let pos: [number, number, number];
    if (opening.side === 'transom') pos = [hull.xAft + 0.6, midY, midSpan];
    else {
      const z = hull.halfWidthAt(midSpan, midY) * (opening.side === 'port' ? -1 : 1);
      pos = [midSpan, midY, z * 0.8];
    }
    // Find the deck whose floor is closest below the opening so walkers can reach it.
    const deck = [...decks].sort((a, b) => Math.abs(a.floorY - opening.y[0]) - Math.abs(b.floorY - opening.y[0]))[0]!;
    list.push({
      id: opening.id,
      kind: 'opening',
      label: opening.label,
      deckId: deck.id,
      roomId: roomAt(deck.rooms, [pos[0], pos[2]])?.id ?? null,
      position: pos,
      radius: 4,
      targetId: opening.id,
    });
  }
  return list;
}
