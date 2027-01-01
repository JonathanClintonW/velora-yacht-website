/**
 * Superstructure facade.
 *
 * Real yachts read as horizontal bands: a white plinth, a continuous band of
 * dark glass (black-fritted where there is structure rather than a window
 * behind it) and a white fascia under the deck above. This module dresses the
 * outer face of every exterior wall (see `computeFacade` in the compiler) with
 * that band, mitred exactly to its neighbours so corners close without gaps or
 * overlapping faces, and builds swept windscreens (a raked band on a plinth)
 * or reverse-raked bridge glass (with an overhanging brow) on forward walls.
 *
 * The band sits a few millimetres proud of the wall and only faces outward,
 * so from inside a cabin it is culled and the view through the windows is
 * unchanged.
 */
import * as THREE from 'three';
import type { Vec2 } from '@/types/spatial';
import { GeometryBucket } from '../geometry/kit';
import { FACADE_FACE } from '../interiors/compile';
import type { CompiledDeck, WallSegment } from '../interiors/types';
import { pointOnSegment } from '../interiors/walls';
import type { SurfaceKey } from '../materials/library';

/** Glass stands this far proud of the wall's outer face. */
const PROUD = 0.006;

interface EndPoints {
  /** Plan positions of the band's bottom and top edges at this end. */
  bottom: Vec2;
  top: Vec2;
}

const add = (p: Vec2, d: Vec2, s: number): Vec2 => [p[0] + d[0] * s, p[1] + d[1] * s];
const outwardOf = (seg: WallSegment): Vec2 => [seg.normal[0] * seg.facade!.outward, seg.normal[1] * seg.facade!.outward];
const bottomOffset = (seg: WallSegment) => FACADE_FACE + PROUD + Math.max(0, seg.facade!.rake);
const topOffset = (seg: WallSegment) => FACADE_FACE + PROUD + Math.max(0, -seg.facade!.rake);

/** Intersection of two plan lines p + s·d and q + u·e, or null when (nearly) parallel. */
function intersect(p: Vec2, d: Vec2, q: Vec2, e: Vec2): Vec2 | null {
  const den = d[0] * e[1] - d[1] * e[0];
  if (Math.abs(den) < 1e-3) return null;
  const s = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / den;
  return [p[0] + d[0] * s, p[1] + d[1] * s];
}

/** Exterior wall of the same deck that shares the endpoint `at` with `seg`. */
function neighbourAt(seg: WallSegment, at: Vec2, walls: WallSegment[]): WallSegment | null {
  for (const other of walls) {
    if (other === seg || !other.facade) continue;
    if (Math.hypot(other.a[0] - at[0], other.a[1] - at[1]) < 0.03 || Math.hypot(other.b[0] - at[0], other.b[1] - at[1]) < 0.03) return other;
  }
  return null;
}

/** Band edge positions at one end of a wall: mitred to the neighbour, flush with a collinear one, or capped. */
function endPoints(seg: WallSegment, end: 'a' | 'b', walls: WallSegment[]): EndPoints {
  const at = end === 'a' ? seg.a : seg.b;
  const out = outwardOf(seg);
  const bo = bottomOffset(seg);
  const to = topOffset(seg);
  const other = neighbourAt(seg, at, walls);
  if (other) {
    const oOut = outwardOf(other);
    const cross = seg.dir[0] * other.dir[1] - seg.dir[1] * other.dir[0];
    if (Math.abs(cross) < 0.05) return { bottom: add(at, out, bo), top: add(at, out, to) };
    const bottom = intersect(add(at, out, bo), seg.dir, add(at, oOut, bottomOffset(other)), other.dir);
    const top = intersect(add(at, out, to), seg.dir, add(at, oOut, topOffset(other)), other.dir);
    const near = (p: Vec2 | null) => p !== null && Math.hypot(p[0] - at[0], p[1] - at[1]) < 1.2;
    if (near(bottom) && near(top)) return { bottom: bottom!, top: top! };
  }
  // Free end: run past the corner of the wall box so the band covers it.
  const s = end === 'a' ? -1 : 1;
  const ext = FACADE_FACE + PROUD;
  return { bottom: add(add(at, out, bo), seg.dir, s * ext), top: add(add(at, out, to), seg.dir, s * ext) };
}

/** Quad from four 3D corners, wound to face `facing`. */
function quad(p: THREE.Vector3[], facing: THREE.Vector3, uv?: number[]): THREE.BufferGeometry {
  const n = new THREE.Vector3().subVectors(p[1]!, p[0]!).cross(new THREE.Vector3().subVectors(p[2]!, p[0]!));
  const flip = n.dot(facing) < 0;
  const order = flip ? [0, 3, 2, 1] : [0, 1, 2, 3];
  const pos: number[] = [];
  const uvs: number[] = [];
  for (const i of order) {
    pos.push(p[i]!.x, p[i]!.y, p[i]!.z);
    if (uv) uvs.push(uv[i * 2]!, uv[i * 2 + 1]!);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  return geo;
}

function triangle(p: THREE.Vector3[], facing: THREE.Vector3): THREE.BufferGeometry {
  const n = new THREE.Vector3().subVectors(p[1]!, p[0]!).cross(new THREE.Vector3().subVectors(p[2]!, p[0]!));
  const pts = n.dot(facing) < 0 ? [p[0]!, p[2]!, p[1]!] : p;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((v) => [v.x, v.y, v.z]), 3));
  geo.setIndex([0, 1, 2]);
  geo.computeVertexNormals();
  return geo;
}

const v3 = (p: Vec2, y: number) => new THREE.Vector3(p[0], y, p[1]);
const lerp2 = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function buildFacade(deck: CompiledDeck, bucket: GeometryBucket): void {
  const band = deck.facade;
  if (!band) return;
  const walls = deck.walls.filter((w) => w.facade);
  const y0 = deck.floorY + band.bottom;
  const y1 = deck.floorY + band.top;
  for (const seg of walls) {
    const f = seg.facade!;
    const out = outwardOf(seg);
    const facing = new THREE.Vector3(out[0], 0, out[1]);
    const A = endPoints(seg, 'a', walls);
    const B = endPoints(seg, 'b', walls);
    const L = seg.length;
    const wallTop = deck.floorY + seg.height;
    // Band edges at parameter t (0..L): the mitred end points at the ends, exact
    // offsets in between (the mitres lie on the same offset lines, so edges stay straight).
    const edge = (t: number) => ({
      b: t <= 1e-4 ? A.bottom : t >= L - 1e-4 ? B.bottom : add(pointOnSegment(seg, t), out, bottomOffset(seg)),
      t: t <= 1e-4 ? A.top : t >= L - 1e-4 ? B.top : add(pointOnSegment(seg, t), out, topOffset(seg)),
    });

    // Split the wall into intervals: doors and stairs cut the band below their head;
    // window intervals glow at night, blind ones are fritted glass that never does.
    const cuts = new Set<number>([0, L]);
    for (const o of seg.openings) {
      cuts.add(Math.max(0, Math.min(L, o.t0)));
      cuts.add(Math.max(0, Math.min(L, o.t1)));
    }
    const ts = [...cuts].sort((p, q) => p - q);
    for (let i = 0; i < ts.length - 1; i++) {
      const ta = ts[i]!;
      const tb = ts[i + 1]!;
      if (tb - ta < 0.004) continue;
      const tm = (ta + tb) / 2;
      const door = seg.openings.find((o) => (o.kind === 'door' || o.kind === 'stair') && o.t0 <= tm && o.t1 >= tm);
      const window = seg.openings.some((o) => o.kind === 'window' && o.t0 <= tm && o.t1 >= tm && o.head > band.bottom);
      const lo = door ? Math.max(y0, deck.floorY + door.head + 0.02) : y0;
      if (lo >= y1 - 0.02) continue;
      const ea = edge(ta);
      const eb = edge(tb);
      // Height fraction where the (possibly raked) band starts above a door head.
      const k = (lo - y0) / (y1 - y0);
      const ba = lerp2(ea.b, ea.t, k);
      const bb = lerp2(eb.b, eb.t, k);
      const surface: SurfaceKey = window ? 'glassOuter' : 'glassFrit';
      bucket.add(surface, quad([v3(ba, lo), v3(bb, lo), v3(eb.t, y1), v3(ea.t, y1)], facing, [ta, lo, tb, lo, tb, y1, ta, y1]));
    }

    // Swept windscreen: a white plinth under the leaning band.
    if (f.rake > 0.01) {
      const inner = (p: EndPoints): Vec2 => p.top;
      const floor = deck.floorY + 0.004;
      bucket.add('superstructure', quad([v3(A.bottom, floor), v3(B.bottom, floor), v3(B.bottom, y0), v3(A.bottom, y0)], facing));
      bucket.add('superstructure', quad([v3(inner(A), y0), v3(A.bottom, y0), v3(B.bottom, y0), v3(inner(B), y0)], new THREE.Vector3(0, 1, 0)));
      for (const [P, s] of [
        [A, -1],
        [B, 1],
      ] as const) {
        const side = new THREE.Vector3(seg.dir[0] * s, 0, seg.dir[1] * s);
        bucket.add('superstructure', quad([v3(inner(P), floor), v3(P.bottom, floor), v3(P.bottom, y0), v3(inner(P), y0)], side));
        // Close the wedge beside the leaning glass where no neighbour continues it.
        if (!neighbourAt(seg, s < 0 ? seg.a : seg.b, walls)) bucket.add('glassFrit', triangle([v3(inner(P), y0), v3(P.bottom, y0), v3(P.top, y1)], side));
      }
    }

    // Reverse rake: the brow above the forward-leaning glass.
    if (f.rake < -0.01) {
      const inner = (p: EndPoints): Vec2 => p.bottom;
      bucket.add('superstructure', quad([v3(A.top, y1), v3(B.top, y1), v3(B.top, wallTop), v3(A.top, wallTop)], facing));
      bucket.add('superstructure', quad([v3(inner(A), y1), v3(A.top, y1), v3(B.top, y1), v3(inner(B), y1)], new THREE.Vector3(0, -1, 0)));
      for (const [P, s] of [
        [A, -1],
        [B, 1],
      ] as const) {
        const side = new THREE.Vector3(seg.dir[0] * s, 0, seg.dir[1] * s);
        bucket.add('superstructure', quad([v3(inner(P), y1), v3(P.top, y1), v3(P.top, wallTop), v3(inner(P), wallTop)], side));
        if (!neighbourAt(seg, s < 0 ? seg.a : seg.b, walls)) bucket.add('glassFrit', triangle([v3(inner(P), y1), v3(P.top, y1), v3(P.bottom, y0)], side));
      }
    }
  }
}
