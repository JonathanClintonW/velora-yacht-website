/**
 * Dependency-free math and 2D geometry utilities shared by the engine,
 * the collision system, deck-plan generation and server components.
 */
import type { PlanRect, Polygon, Vec2 } from '@/types/spatial';

export const EPS = 1e-6;
export const TAU = Math.PI * 2;

export const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const saturate = (v: number): number => clamp(v, 0, 1);

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = saturate((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Frame-rate independent exponential damping. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/** Shortest signed angular difference b - a in radians. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  return current + angleDelta(current, target) * (1 - Math.exp(-lambda * dt));
}

/* ------------------------------------------------------------------ */
/* 2D vectors                                                          */
/* ------------------------------------------------------------------ */

export const add2 = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
export const sub2 = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
export const scale2 = (a: Vec2, s: number): Vec2 => [a[0] * s, a[1] * s];
export const dot2 = (a: Vec2, b: Vec2): number => a[0] * b[0] + a[1] * b[1];
export const cross2 = (a: Vec2, b: Vec2): number => a[0] * b[1] - a[1] * b[0];
export const len2 = (a: Vec2): number => Math.hypot(a[0], a[1]);
export const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function normalize2(a: Vec2): Vec2 {
  const l = len2(a);
  return l < EPS ? [0, 0] : [a[0] / l, a[1] / l];
}

export function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): { point: Vec2; t: number } {
  const ab = sub2(b, a);
  const denom = dot2(ab, ab);
  const t = denom < EPS ? 0 : clamp(dot2(sub2(p, a), ab) / denom, 0, 1);
  return { point: [a[0] + ab[0] * t, a[1] + ab[1] * t], t };
}

export function distanceToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  return dist2(p, closestPointOnSegment(p, a, b).point);
}

/* ------------------------------------------------------------------ */
/* Polygons                                                            */
/* ------------------------------------------------------------------ */

export function rectToPolygon(rect: PlanRect): Vec2[] {
  const [x0, x1, z0, z1] = rect;
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

export function polygonSignedArea(poly: Polygon): number {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2;
}

export const polygonArea = (poly: Polygon): number => Math.abs(polygonSignedArea(poly));

/** Returns a counter-clockwise copy (positive signed area in x/z plan space). */
export function ensureCCW(poly: Polygon): Vec2[] {
  const copy = poly.map((p) => [p[0], p[1]] as Vec2);
  return polygonSignedArea(copy) < 0 ? copy.reverse() : copy;
}

export function polygonCentroid(poly: Polygon): Vec2 {
  let cx = 0;
  let cz = 0;
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    const f = p[0] * q[1] - q[0] * p[1];
    cx += (p[0] + q[0]) * f;
    cz += (p[1] + q[1]) * f;
    a += f;
  }
  if (Math.abs(a) < EPS) {
    const sum = poly.reduce<Vec2>((acc, p) => add2(acc, p), [0, 0]);
    return scale2(sum, 1 / Math.max(1, poly.length));
  }
  return [cx / (3 * a), cz / (3 * a)];
}

export function polygonBounds(poly: Polygon): PlanRect {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const [x, z] of poly) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return [x0, x1, z0, z1];
}

/** Even-odd point-in-polygon test. Points exactly on an edge may return either value. */
export function pointInPolygon(p: Vec2, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Sutherland–Hodgman clipping of `subject` against a convex `clip` polygon.
 * Both polygons may have any winding.
 */
export function clipPolygonConvex(subject: Polygon, clip: Polygon): Vec2[] {
  const clipCCW = ensureCCW(clip);
  let output: Vec2[] = subject.map((p) => [p[0], p[1]] as Vec2);
  for (let i = 0; i < clipCCW.length && output.length > 0; i++) {
    const a = clipCCW[i]!;
    const b = clipCCW[(i + 1) % clipCCW.length]!;
    const input = output;
    output = [];
    const inside = (p: Vec2) => cross2(sub2(b, a), sub2(p, a)) >= -1e-9;
    for (let j = 0; j < input.length; j++) {
      const cur = input[j]!;
      const prev = input[(j + input.length - 1) % input.length]!;
      const curIn = inside(cur);
      const prevIn = inside(prev);
      if (curIn) {
        if (!prevIn) output.push(lineIntersection(prev, cur, a, b));
        output.push(cur);
      } else if (prevIn) {
        output.push(lineIntersection(prev, cur, a, b));
      }
    }
  }
  return simplifyPolygon(output);
}

function lineIntersection(p1: Vec2, p2: Vec2, p3: Vec2, p4: Vec2): Vec2 {
  const r = sub2(p2, p1);
  const s = sub2(p4, p3);
  const denom = cross2(r, s);
  if (Math.abs(denom) < EPS) return p2;
  const t = cross2(sub2(p3, p1), s) / denom;
  return [p1[0] + r[0] * t, p1[1] + r[1] * t];
}

/** Removes duplicate and collinear vertices. */
export function simplifyPolygon(poly: Polygon, tolerance = 1e-4): Vec2[] {
  const pts: Vec2[] = [];
  for (const p of poly) {
    const last = pts[pts.length - 1];
    if (!last || dist2(last, p) > tolerance) pts.push([p[0], p[1]]);
  }
  if (pts.length > 1 && dist2(pts[0]!, pts[pts.length - 1]!) <= tolerance) pts.pop();
  let changed = true;
  while (changed && pts.length > 3) {
    changed = false;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length]!;
      const b = pts[i]!;
      const c = pts[(i + 1) % pts.length]!;
      const area = Math.abs(cross2(sub2(b, a), sub2(c, a)));
      if (area < tolerance * Math.max(dist2(a, c), 1e-3)) {
        pts.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return pts;
}

/**
 * Offsets a convex (or mildly concave) CCW polygon. Positive distance grows the
 * polygon, negative shrinks it. Uses mitred joins with a miter limit.
 */
export function offsetPolygon(poly: Polygon, distance: number, miterLimit = 3): Vec2[] {
  const ccw = ensureCCW(poly);
  const n = ccw.length;
  const result: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = ccw[(i + n - 1) % n]!;
    const cur = ccw[i]!;
    const next = ccw[(i + 1) % n]!;
    // Outward normal for CCW polygon in (x, z): rotate edge direction clockwise.
    const n1 = normalize2([sub2(cur, prev)[1], -sub2(cur, prev)[0]]);
    const n2 = normalize2([sub2(next, cur)[1], -sub2(next, cur)[0]]);
    const bis = normalize2(add2(n1, n2));
    const cos = dot2(bis, n1);
    const len = Math.min(Math.abs(distance) / Math.max(cos, 1 / miterLimit), Math.abs(distance) * miterLimit);
    result.push(add2(cur, scale2(bis, Math.sign(distance) * len)));
  }
  return result;
}

/**
 * Robust inset of a convex polygon: intersection of every edge half-plane
 * shifted inward by `distance`. Never self-intersects, even at sharp tips.
 */
export function insetConvex(poly: Polygon, distance: number): Vec2[] {
  const ccw = ensureCCW(poly);
  let result: Vec2[] = ccw.map((p) => [p[0], p[1]] as Vec2);
  for (let i = 0; i < ccw.length && result.length > 2; i++) {
    const a = ccw[i]!;
    const b = ccw[(i + 1) % ccw.length]!;
    const dir = normalize2(sub2(b, a));
    if (len2(sub2(b, a)) < 1e-6) continue;
    // Inward normal for a CCW polygon is the left-hand perpendicular.
    const inward: Vec2 = [-dir[1], dir[0]];
    const offset = dot2(inward, a) + distance;
    const inside = (p: Vec2) => dot2(inward, p) >= offset - 1e-9;
    const input = result;
    result = [];
    for (let j = 0; j < input.length; j++) {
      const cur = input[j]!;
      const prev = input[(j + input.length - 1) % input.length]!;
      const curIn = inside(cur);
      const prevIn = inside(prev);
      if (curIn !== prevIn) {
        const dp = dot2(inward, prev) - offset;
        const dc = dot2(inward, cur) - offset;
        const t = dp / (dp - dc);
        result.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t]);
      }
      if (curIn) result.push(cur);
    }
  }
  return simplifyPolygon(result, 1e-4);
}

/** Andrew's monotone chain convex hull. */
export function convexHull(points: readonly Vec2[]): Vec2[] {
  const pts = [...points].sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]));
  if (pts.length < 3) return pts.map((p) => [p[0], p[1]] as Vec2);
  const crossO = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Vec2[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && crossO(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]!;
    while (upper.length >= 2 && crossO(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

/** Overlap area of two axis-aligned rectangles. */
export function rectOverlap(a: PlanRect, b: PlanRect): number {
  const w = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  const d = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
  return w > 0 && d > 0 ? w * d : 0;
}
