/**
 * Multi-deck navigation grid with A* pathfinding. Used for tap-to-navigate,
 * teleport-free guided tours and reachability validation. Runs in a Web
 * Worker in the browser (navigation.worker.ts) and directly in tests.
 */
import type { Vec2 } from '@/types/spatial';
import { closestPointOnSegment, pointInPolygon } from '../core/math';
import type { CompiledYacht } from '../interiors/types';
import { PLAYER_RADIUS, stairProgress } from './collision';

export const NAV_CELL = 0.2;

interface DeckGrid {
  deckId: string;
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  walkable: Uint8Array;
  offset: number;
}

interface StairLink {
  stairId: string;
  a: number;
  b: number;
  cost: number;
  /** Waypoints traversing the stair from a to b. */
  forward: NavPoint[];
}

export interface NavPoint {
  deckId: string;
  x: number;
  z: number;
}

export interface NavGraph {
  grids: DeckGrid[];
  links: StairLink[];
  total: number;
}

function cellCenter(g: DeckGrid, i: number, j: number): Vec2 {
  return [g.x0 + (i + 0.5) * NAV_CELL, g.z0 + (j + 0.5) * NAV_CELL];
}

export function buildNavGraph(yacht: CompiledYacht, clearance = PLAYER_RADIUS - 0.08): NavGraph {
  const grids: DeckGrid[] = [];
  let offset = 0;
  for (const deck of yacht.decks) {
    const [bx0, bx1, bz0, bz1] = deck.bounds;
    const x0 = bx0 - NAV_CELL;
    const z0 = bz0 - NAV_CELL;
    const nx = Math.ceil((bx1 - bx0) / NAV_CELL) + 2;
    const nz = Math.ceil((bz1 - bz0) / NAV_CELL) + 2;
    const walkable = new Uint8Array(nx * nz);
    const cellRange = (a: number, b: number, origin: number, n: number): [number, number] => [
      Math.max(0, Math.floor((a - origin) / NAV_CELL)),
      Math.min(n - 1, Math.floor((b - origin) / NAV_CELL)),
    ];
    // 1. Rasterise rooms.
    for (const room of deck.rooms) {
      const [rx0, rx1, rz0, rz1] = room.bounds;
      const [i0, i1] = cellRange(rx0, rx1, x0, nx);
      const [j0, j1] = cellRange(rz0, rz1, z0, nz);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const p: Vec2 = [x0 + (i + 0.5) * NAV_CELL, z0 + (j + 0.5) * NAV_CELL];
          if (pointInPolygon(p, room.polygon)) walkable[j * nx + i] = 1;
        }
      }
    }
    // 2. Remove stair footprints (traversed through explicit links).
    for (const stair of yacht.stairs) {
      if (stair.lower !== deck.id && stair.upper !== deck.id) continue;
      const [sx0, sx1, sz0, sz1] = stair.rect;
      const [i0, i1] = cellRange(sx0, sx1, x0, nx);
      const [j0, j1] = cellRange(sz0, sz1, z0, nz);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const p: Vec2 = [x0 + (i + 0.5) * NAV_CELL, z0 + (j + 0.5) * NAV_CELL];
        if (p[0] > sx0 && p[0] < sx1 && p[1] > sz0 && p[1] < sz1) walkable[j * nx + i] = 0;
      }
    }
    // 3. Furniture and feature footprints are solid.
    for (const solid of deck.solids) {
      const xs = solid.map((q) => q[0]);
      const zs = solid.map((q) => q[1]);
      const [i0, i1] = cellRange(Math.min(...xs), Math.max(...xs), x0, nx);
      const [j0, j1] = cellRange(Math.min(...zs), Math.max(...zs), z0, nz);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (pointInPolygon([x0 + (i + 0.5) * NAV_CELL, z0 + (j + 0.5) * NAV_CELL], solid)) walkable[j * nx + i] = 0;
      }
    }
    // 4. Carve clearance around every collision segment (rasterised capsules).
    for (const sgm of deck.collision) {
      const [i0, i1] = cellRange(Math.min(sgm.a[0], sgm.b[0]) - clearance, Math.max(sgm.a[0], sgm.b[0]) + clearance, x0, nx);
      const [j0, j1] = cellRange(Math.min(sgm.a[1], sgm.b[1]) - clearance, Math.max(sgm.a[1], sgm.b[1]) + clearance, z0, nz);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const k = j * nx + i;
          if (!walkable[k]) continue;
          const p: Vec2 = [x0 + (i + 0.5) * NAV_CELL, z0 + (j + 0.5) * NAV_CELL];
          const { point } = closestPointOnSegment(p, sgm.a, sgm.b);
          if (Math.hypot(p[0] - point[0], p[1] - point[1]) < clearance) walkable[k] = 0;
        }
      }
    }
    grids.push({ deckId: deck.id, x0, z0, nx, nz, walkable, offset });
    offset += nx * nz;
  }

  const gridOf = new Map(grids.map((g) => [g.deckId, g]));
  const links: StairLink[] = [];
  for (const stair of yacht.stairs) {
    const lower = gridOf.get(stair.lower);
    const upper = gridOf.get(stair.upper);
    if (!lower || !upper) continue;
    const bm: Vec2 = [(stair.bottomEdge[0][0] + stair.bottomEdge[1][0]) / 2, (stair.bottomEdge[0][1] + stair.bottomEdge[1][1]) / 2];
    const tm: Vec2 = [(stair.topEdge[0][0] + stair.topEdge[1][0]) / 2, (stair.topEdge[0][1] + stair.topEdge[1][1]) / 2];
    const below: Vec2 = [bm[0] - stair.axis[0] * 0.45, bm[1] - stair.axis[1] * 0.45];
    const above: Vec2 = [tm[0] + stair.axis[0] * 0.45, tm[1] + stair.axis[1] * 0.45];
    const a = nearestWalkable(lower, below, 4);
    const b = nearestWalkable(upper, above, 4);
    if (a === null || b === null) continue;
    links.push({
      stairId: stair.id,
      a: lower.offset + a,
      b: upper.offset + b,
      cost: stair.run + stair.rise,
      forward: [
        { deckId: stair.lower, x: below[0], z: below[1] },
        { deckId: stair.lower, x: bm[0] + stair.axis[0] * 0.15, z: bm[1] + stair.axis[1] * 0.15 },
        { deckId: stair.upper, x: tm[0] - stair.axis[0] * 0.15, z: tm[1] - stair.axis[1] * 0.15 },
        { deckId: stair.upper, x: above[0], z: above[1] },
      ],
    });
  }
  return { grids, links, total: offset };
}

function nearestWalkable(g: DeckGrid, p: Vec2, maxRadiusCells: number): number | null {
  const ci = Math.floor((p[0] - g.x0) / NAV_CELL);
  const cj = Math.floor((p[1] - g.z0) / NAV_CELL);
  for (let r = 0; r <= maxRadiusCells; r++) {
    let best: number | null = null;
    let bestD = Infinity;
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue;
        if (!g.walkable[j * g.nx + i]) continue;
        const c = cellCenter(g, i, j);
        const d = Math.hypot(c[0] - p[0], c[1] - p[1]);
        if (d < bestD) {
          bestD = d;
          best = j * g.nx + i;
        }
      }
    }
    if (best !== null) return best;
  }
  return null;
}

function locate(graph: NavGraph, node: number): { g: DeckGrid; i: number; j: number } {
  for (const g of graph.grids) {
    if (node >= g.offset && node < g.offset + g.nx * g.nz) {
      const local = node - g.offset;
      return { g, i: local % g.nx, j: Math.floor(local / g.nx) };
    }
  }
  throw new Error('Invalid navigation node');
}

class MinHeap {
  private readonly items: number[] = [];
  private readonly prio: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, p: number) {
    this.items.push(item);
    this.prio.push(p);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.prio[parent]! <= this.prio[i]!) break;
      [this.items[i], this.items[parent]] = [this.items[parent]!, this.items[i]!];
      [this.prio[i], this.prio[parent]] = [this.prio[parent]!, this.prio[i]!];
      i = parent;
    }
  }
  pop(): number {
    const top = this.items[0]!;
    const lastItem = this.items.pop()!;
    const lastPrio = this.prio.pop()!;
    if (this.items.length) {
      this.items[0] = lastItem;
      this.prio[0] = lastPrio;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && this.prio[l]! < this.prio[m]!) m = l;
        if (r < this.items.length && this.prio[r]! < this.prio[m]!) m = r;
        if (m === i) break;
        [this.items[i], this.items[m]] = [this.items[m]!, this.items[i]!];
        [this.prio[i], this.prio[m]] = [this.prio[m]!, this.prio[i]!];
        i = m;
      }
    }
    return top;
  }
}

function hasLineOfSight(g: DeckGrid, a: Vec2, b: Vec2): boolean {
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const steps = Math.ceil(dist / (NAV_CELL * 0.5));
  for (let k = 1; k < steps; k++) {
    const t = k / steps;
    const x = a[0] + (b[0] - a[0]) * t;
    const z = a[1] + (b[1] - a[1]) * t;
    const i = Math.floor((x - g.x0) / NAV_CELL);
    const j = Math.floor((z - g.z0) / NAV_CELL);
    if (i < 0 || j < 0 || i >= g.nx || j >= g.nz || !g.walkable[j * g.nx + i]) return false;
  }
  return true;
}

/** Finds a path between two positions; returns null when unreachable. */
export function findPath(graph: NavGraph, from: NavPoint, to: NavPoint): NavPoint[] | null {
  const gFrom = graph.grids.find((g) => g.deckId === from.deckId);
  const gTo = graph.grids.find((g) => g.deckId === to.deckId);
  if (!gFrom || !gTo) return null;
  const sLocal = nearestWalkable(gFrom, [from.x, from.z], 6);
  const tLocal = nearestWalkable(gTo, [to.x, to.z], 8);
  if (sLocal === null || tLocal === null) return null;
  const start = gFrom.offset + sLocal;
  const goal = gTo.offset + tLocal;
  const goalPos = locate(graph, goal);
  const goalC = cellCenter(goalPos.g, goalPos.i, goalPos.j);
  const linkMap = new Map<number, StairLink[]>();
  for (const l of graph.links) {
    linkMap.set(l.a, [...(linkMap.get(l.a) ?? []), l]);
    linkMap.set(l.b, [...(linkMap.get(l.b) ?? []), l]);
  }
  const gScore = new Float32Array(graph.total).fill(Infinity);
  const came = new Int32Array(graph.total).fill(-1);
  const viaLink = new Map<number, StairLink>();
  const open = new MinHeap();
  const closed = new Uint8Array(graph.total);
  gScore[start] = 0;
  open.push(start, 0);
  while (open.size) {
    const cur = open.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) break;
    const { g, i, j } = locate(graph, cur);
    const c = cellCenter(g, i, j);
    const base = gScore[cur]!;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= g.nx || nj >= g.nz) continue;
        if (!g.walkable[nj * g.nx + ni]) continue;
        // Prevent diagonal corner cutting.
        if (di && dj && (!g.walkable[j * g.nx + ni] || !g.walkable[nj * g.nx + i])) continue;
        const n = g.offset + nj * g.nx + ni;
        const cost = base + (di && dj ? 1.4142 : 1) * NAV_CELL;
        if (!closed[n] && cost < gScore[n]!) {
          gScore[n] = cost;
          came[n] = cur;
          const nc = cellCenter(g, ni, nj);
          open.push(n, cost + Math.hypot(nc[0] - goalC[0], nc[1] - goalC[1]));
        }
      }
    }
    for (const link of linkMap.get(cur) ?? []) {
      const n = link.a === cur ? link.b : link.a;
      const cost = base + link.cost;
      if (!closed[n] && cost < gScore[n]!) {
        gScore[n] = cost;
        came[n] = cur;
        viaLink.set(n, link);
        const p = locate(graph, n);
        const nc = cellCenter(p.g, p.i, p.j);
        open.push(n, cost + Math.hypot(nc[0] - goalC[0], nc[1] - goalC[1]));
      }
      void c;
    }
  }
  if (!Number.isFinite(gScore[goal]!)) return null;
  // Reconstruct.
  const nodes: number[] = [];
  for (let n = goal; n !== -1; n = came[n]!) nodes.push(n);
  nodes.reverse();
  const raw: NavPoint[] = [];
  for (let k = 0; k < nodes.length; k++) {
    const n = nodes[k]!;
    const link = viaLink.get(n);
    if (link && k > 0) {
      const forward = link.b === n ? link.forward : [...link.forward].reverse();
      raw.push(...forward);
    }
    const { g, i, j } = locate(graph, n);
    const c = cellCenter(g, i, j);
    raw.push({ deckId: g.deckId, x: c[0], z: c[1] });
  }
  raw[raw.length - 1] = { deckId: to.deckId, x: to.x, z: to.z };
  return smoothPath(graph, raw);
}

/** Removes intermediate points that have line of sight on the same deck. */
function smoothPath(graph: NavGraph, pts: NavPoint[]): NavPoint[] {
  if (pts.length <= 2) return pts;
  const out: NavPoint[] = [pts[0]!];
  let anchor = 0;
  for (let k = 2; k < pts.length; k++) {
    const a = pts[anchor]!;
    const b = pts[k]!;
    const g = graph.grids.find((x) => x.deckId === a.deckId)!;
    if (a.deckId !== b.deckId || !hasLineOfSight(g, [a.x, a.z], [b.x, b.z])) {
      out.push(pts[k - 1]!);
      anchor = k - 1;
    }
  }
  out.push(pts[pts.length - 1]!);
  return out;
}

export { stairProgress };

/** All nodes reachable from a start point (flood fill including stair links). */
export function reachableSet(graph: NavGraph, from: NavPoint): Uint8Array {
  const seen = new Uint8Array(graph.total);
  const g = graph.grids.find((x) => x.deckId === from.deckId);
  if (!g) return seen;
  const local = nearestWalkable(g, [from.x, from.z], 8);
  if (local === null) return seen;
  const linkMap = new Map<number, number[]>();
  for (const l of graph.links) {
    linkMap.set(l.a, [...(linkMap.get(l.a) ?? []), l.b]);
    linkMap.set(l.b, [...(linkMap.get(l.b) ?? []), l.a]);
  }
  const stack = [g.offset + local];
  seen[g.offset + local] = 1;
  while (stack.length) {
    const cur = stack.pop()!;
    const { g: grid, i, j } = locate(graph, cur);
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= grid.nx || nj >= grid.nz) continue;
      const n = grid.offset + nj * grid.nx + ni;
      if (!seen[n] && grid.walkable[nj * grid.nx + ni]) {
        seen[n] = 1;
        stack.push(n);
      }
    }
    for (const n of linkMap.get(cur) ?? []) {
      if (!seen[n]) {
        seen[n] = 1;
        stack.push(n);
      }
    }
  }
  return seen;
}

export function isReachable(graph: NavGraph, reach: Uint8Array, p: NavPoint): boolean {
  const g = graph.grids.find((x) => x.deckId === p.deckId);
  if (!g) return false;
  const local = nearestWalkable(g, [p.x, p.z], 8);
  return local !== null && reach[g.offset + local] === 1;
}
