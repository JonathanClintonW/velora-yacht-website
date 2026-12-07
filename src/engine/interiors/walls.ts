/**
 * Derives walls and deck-edge boundaries from room polygons.
 *
 * All room edges of a deck are grouped by the infinite line they lie on, split
 * at every breakpoint and classified by sampling both sides:
 *   - an enclosed room on either side           → wall (with doors/windows)
 *   - an open room on one side, nothing on other → boundary (railing / bulwark)
 *   - two different open rooms                   → seamless transition (no geometry)
 * Adjacent intervals with the same classification are merged back together.
 */
import type { Vec2 } from '@/types/spatial';
import { dist2, dot2, normalize2, pointInPolygon } from '../core/math';
import type { CompiledRoom, WallSegment } from './types';

interface LineGroup {
  dir: Vec2;
  offset: number;
  intervals: [number, number][];
}

const SAMPLE = 0.04;

export function roomAt(rooms: readonly CompiledRoom[], p: Vec2): CompiledRoom | null {
  for (const room of rooms) {
    const [x0, x1, z0, z1] = room.bounds;
    if (p[0] < x0 - 1e-6 || p[0] > x1 + 1e-6 || p[1] < z0 - 1e-6 || p[1] > z1 + 1e-6) continue;
    if (pointInPolygon(p, room.polygon)) return room;
  }
  return null;
}

export function buildWalls(deckId: string, rooms: readonly CompiledRoom[], defaultHeight: number): WallSegment[] {
  const groups = new Map<string, LineGroup>();

  for (const room of rooms) {
    const poly = room.polygon;
    for (let i = 0; i < poly.length; i++) {
      let a = poly[i]!;
      let b = poly[(i + 1) % poly.length]!;
      if (dist2(a, b) < 1e-3) continue;
      let dir = normalize2([b[0] - a[0], b[1] - a[1]]);
      if (dir[0] < -1e-9 || (Math.abs(dir[0]) <= 1e-9 && dir[1] < 0)) {
        [a, b] = [b, a];
        dir = [-dir[0], -dir[1]];
      }
      const offset = dir[0] * a[1] - dir[1] * a[0];
      const angleKey = Math.round(Math.atan2(dir[1], dir[0]) * 2000);
      const key = `${angleKey}:${Math.round(offset * 200)}`;
      let group = groups.get(key);
      if (!group) {
        group = { dir, offset, intervals: [] };
        groups.set(key, group);
      }
      const t0 = dot2(a, group.dir);
      const t1 = dot2(b, group.dir);
      group.intervals.push([Math.min(t0, t1), Math.max(t0, t1)]);
    }
  }

  const segments: WallSegment[] = [];
  let counter = 0;

  for (const group of groups.values()) {
    const { dir, offset } = group;
    const origin: Vec2 = [-dir[1] * offset, dir[0] * offset];
    const normal: Vec2 = [-dir[1], dir[0]];
    const breaks = Array.from(new Set(group.intervals.flat().map((t) => Math.round(t * 1000) / 1000))).sort(
      (x, y) => x - y,
    );

    type Piece = { t0: number; t1: number; left: CompiledRoom | null; right: CompiledRoom | null };
    const pieces: Piece[] = [];
    for (let i = 0; i < breaks.length - 1; i++) {
      const t0 = breaks[i]!;
      const t1 = breaks[i + 1]!;
      if (t1 - t0 < 0.005) continue;
      const tm = (t0 + t1) / 2;
      const covered = group.intervals.some(([a, b]) => a <= tm + 1e-6 && b >= tm - 1e-6);
      if (!covered) continue;
      const mid: Vec2 = [origin[0] + dir[0] * tm, origin[1] + dir[1] * tm];
      const left = roomAt(rooms, [mid[0] + normal[0] * SAMPLE, mid[1] + normal[1] * SAMPLE]);
      const right = roomAt(rooms, [mid[0] - normal[0] * SAMPLE, mid[1] - normal[1] * SAMPLE]);
      if (left === right) continue;
      const isWall = Boolean(left?.enclosed || right?.enclosed);
      const isBoundary = !isWall && (left === null || right === null);
      if (!isWall && !isBoundary) continue;
      const last = pieces[pieces.length - 1];
      if (last && Math.abs(last.t1 - t0) < 1e-4 && last.left === left && last.right === right) {
        last.t1 = t1;
      } else {
        pieces.push({ t0, t1, left, right });
      }
    }

    for (const piece of pieces) {
      const a: Vec2 = [origin[0] + dir[0] * piece.t0, origin[1] + dir[1] * piece.t0];
      const b: Vec2 = [origin[0] + dir[0] * piece.t1, origin[1] + dir[1] * piece.t1];
      const isWall = Boolean(piece.left?.enclosed || piece.right?.enclosed);
      const heights = [piece.left, piece.right]
        .filter((r): r is CompiledRoom => Boolean(r?.enclosed))
        .map((r) => r.ceilingY - r.floorY);
      segments.push({
        id: `${deckId}-w${counter++}`,
        deckId,
        a,
        b,
        dir,
        normal,
        length: piece.t1 - piece.t0,
        left: piece.left?.id ?? null,
        right: piece.right?.id ?? null,
        kind: isWall ? 'wall' : 'boundary',
        openings: [],
        height: heights.length ? Math.max(...heights) : defaultHeight,
      });
    }
  }
  return segments;
}

/** Position along a segment (metres from `a`) of the projection of p. */
export function segmentParam(seg: WallSegment, p: Vec2): number {
  return (p[0] - seg.a[0]) * seg.dir[0] + (p[1] - seg.a[1]) * seg.dir[1];
}

/** Perpendicular distance from p to the segment's line, or Infinity if outside its extent. */
export function distanceToWall(seg: WallSegment, p: Vec2, margin = 0): number {
  const t = segmentParam(seg, p);
  if (t < -margin || t > seg.length + margin) return Infinity;
  return Math.abs((p[0] - seg.a[0]) * seg.normal[0] + (p[1] - seg.a[1]) * seg.normal[1]);
}

/** Solid sub-intervals of a wall after removing the given openings. */
export function solidIntervals(seg: WallSegment, kinds: readonly string[] = ['door', 'stair']): [number, number][] {
  const cuts = seg.openings
    .filter((o) => kinds.includes(o.kind))
    .map((o) => [o.t0, o.t1] as [number, number])
    .sort((x, y) => x[0] - y[0]);
  const result: [number, number][] = [];
  let cursor = 0;
  for (const [t0, t1] of cuts) {
    if (t0 > cursor + 1e-3) result.push([cursor, t0]);
    cursor = Math.max(cursor, t1);
  }
  if (cursor < seg.length - 1e-3) result.push([cursor, seg.length]);
  return result;
}

export function pointOnSegment(seg: WallSegment, t: number): Vec2 {
  return [seg.a[0] + seg.dir[0] * t, seg.a[1] + seg.dir[1] * t];
}
