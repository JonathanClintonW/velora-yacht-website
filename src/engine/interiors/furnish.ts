/**
 * Automatic furnishing recipes.
 *
 * Each room kind has a recipe that places furniture against the walls of the
 * room's usable inner rectangle. Placement respects keep-out zones in front of
 * doors, stair landings and exterior features, so walkthrough navigation stays
 * possible (verified by the reachability tests).
 *
 * Plan rotation convention matches three.js `rotation.y`: an item with rot θ
 * faces the plan direction (cos θ, −sin θ). Local x is depth (w), local z is
 * width (d).
 */
import type { InteriorStyle, PlanRect, Vec2 } from '@/types/spatial';
import { pointInPolygon, rectOverlap } from '../core/math';
import type { CompiledRoom, FurnitureItem, FurnitureType } from './types';

type Side = 'x0' | 'x1' | 'z0' | 'z1';

const FACING: Record<Side, number> = {
  x0: 0, // against aft wall, facing bow
  x1: Math.PI, // against forward wall, facing aft
  z0: -Math.PI / 2, // against port wall, facing starboard
  z1: Math.PI / 2, // against starboard wall, facing port
};

export interface FurnishContext {
  /** Keep-out rectangles (door clearances, stair landings, features). */
  keepOut: PlanRect[];
  /** Sides of the inner rect that contain a door. */
  doorSides: Set<Side>;
  /** Sides that are mostly large windows: no tall pieces or wall-hung screens there. */
  glazedSides: Set<Side>;
  style: InteriorStyle;
  lite: boolean;
}

export function footprintAabb(cx: number, cz: number, rot: number, w: number, d: number): PlanRect {
  const c = Math.abs(Math.cos(rot));
  const s = Math.abs(Math.sin(rot));
  const hx = (c * w + s * d) / 2;
  const hz = (s * w + c * d) / 2;
  return [cx - hx, cx + hx, cz - hz, cz + hz];
}

export function footprintCorners(item: Pick<FurnitureItem, 'x' | 'z' | 'rot' | 'w' | 'd'>): Vec2[] {
  const c = Math.cos(item.rot);
  const s = Math.sin(item.rot);
  const fx: Vec2 = [c, -s];
  const fz: Vec2 = [s, c];
  const hw = item.w / 2;
  const hd = item.d / 2;
  return [
    [item.x - fx[0] * hw - fz[0] * hd, item.z - fx[1] * hw - fz[1] * hd],
    [item.x + fx[0] * hw - fz[0] * hd, item.z + fx[1] * hw - fz[1] * hd],
    [item.x + fx[0] * hw + fz[0] * hd, item.z + fx[1] * hw + fz[1] * hd],
    [item.x - fx[0] * hw + fz[0] * hd, item.z - fx[1] * hw + fz[1] * hd],
  ];
}

const HEIGHTS: Partial<Record<FurnitureType, number>> = {
  'bed-double': 0.65,
  'bed-single': 0.6,
  'bed-king': 0.7,
  bunk: 1.75,
  nightstand: 0.5,
  wardrobe: 2.05,
  desk: 0.76,
  chair: 0.85,
  armchair: 0.8,
  sofa: 0.78,
  'sofa-l': 0.78,
  'sofa-u': 0.78,
  'coffee-table': 0.4,
  'dining-table': 0.75,
  'dining-chair': 0.9,
  sideboard: 0.8,
  tv: 1.4,
  'cinema-screen': 2.0,
  recliner: 0.95,
  counter: 0.92,
  island: 0.92,
  fridge: 2.0,
  vanity: 0.88,
  shower: 2.05,
  toilet: 0.75,
  bathtub: 0.58,
  'helm-console': 1.1,
  'helm-seat': 1.15,
  'chart-table': 0.9,
  treadmill: 1.35,
  'weight-bench': 0.5,
  'weight-rack': 1.4,
  'massage-table': 0.75,
  sauna: 2.1,
  lounger: 0.42,
  sunpad: 0.45,
  'bar-counter': 1.08,
  'bar-stool': 0.78,
  plant: 1.3,
  sculpture: 1.5,
  rug: 0.01,
  telescope: 1.5,
  shelving: 2.0,
  workbench: 0.95,
  'outdoor-sofa': 0.72,
  'outdoor-table': 0.72,
  'console-table': 0.82,
  piano: 1.0,
  bench: 0.46,
};

const NON_COLLIDING = new Set<FurnitureType>(['rug']);

class Placer {
  readonly items: FurnitureItem[] = [];
  private readonly blocked: PlanRect[];
  private counter = 0;

  constructor(
    private readonly room: CompiledRoom,
    ctx: FurnishContext,
    private readonly outdoor: boolean,
  ) {
    this.blocked = [...ctx.keepOut];
  }

  get inner(): PlanRect {
    return this.room.inner;
  }

  fits(rect: PlanRect, ignoreBlocked = false): boolean {
    const [x0, x1, z0, z1] = rect;
    const corners: Vec2[] = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ];
    if (!corners.every((p) => pointInPolygon(p, this.room.polygon))) return false;
    if (ignoreBlocked) return true;
    return !this.blocked.some((b) => rectOverlap(b, rect) > 0.0004);
  }

  place(
    type: FurnitureType,
    x: number,
    z: number,
    rot: number,
    w: number,
    d: number,
    opts: { interactive?: string; overlap?: boolean; margin?: number } = {},
  ): FurnitureItem | null {
    const aabb = footprintAabb(x, z, rot, w, d);
    const collides = !NON_COLLIDING.has(type);
    if (!this.fits(aabb, opts.overlap || !collides)) return null;
    const item: FurnitureItem = {
      id: `${this.room.id}-f${this.counter++}`,
      roomId: this.room.id,
      type,
      x,
      z,
      rot,
      w,
      d,
      h: HEIGHTS[type] ?? 0.8,
      collide: collides,
      interactive: opts.interactive,
      outdoor: this.outdoor,
    };
    this.items.push(item);
    if (collides) {
      const m = opts.margin ?? 0.08;
      this.blocked.push([aabb[0] - m, aabb[1] + m, aabb[2] - m, aabb[3] + m]);
    }
    return item;
  }

  /** Place an item with its back against a side of the inner rect at fraction `along` of that wall. */
  against(
    side: Side,
    along: number,
    type: FurnitureType,
    w: number,
    d: number,
    opts: { gap?: number; interactive?: string; offset?: number } = {},
  ): FurnitureItem | null {
    const [x0, x1, z0, z1] = this.inner;
    const gap = opts.gap ?? 0.02;
    const off = opts.offset ?? 0;
    const rot = FACING[side];
    let x: number;
    let z: number;
    if (side === 'x0' || side === 'x1') {
      const span = z1 - z0 - d;
      if (span < -1e-6) return null;
      z = z0 + d / 2 + span * along;
      x = side === 'x0' ? x0 + w / 2 + gap + off : x1 - w / 2 - gap - off;
    } else {
      const span = x1 - x0 - d;
      if (span < -1e-6) return null;
      x = x0 + d / 2 + span * along;
      z = side === 'z0' ? z0 + w / 2 + gap + off : z1 - w / 2 - gap - off;
    }
    return this.place(type, x, z, rot, w, d, { interactive: opts.interactive });
  }

  /** Try several positions along a wall until one fits. */
  againstAny(
    side: Side,
    type: FurnitureType,
    w: number,
    d: number,
    opts: { gap?: number; interactive?: string; offset?: number; prefer?: number } = {},
  ): FurnitureItem | null {
    const prefer = opts.prefer ?? 0.5;
    const candidates = [prefer, 0.5, 0.25, 0.75, 0, 1, 0.1, 0.9, 0.4, 0.6, 0.15, 0.85, 0.33, 0.66];
    for (const along of candidates) {
      const item = this.against(side, along, type, w, d, opts);
      if (item) return item;
    }
    return null;
  }

  /** Free-standing item at an absolute position. */
  at(type: FurnitureType, x: number, z: number, rot: number, w: number, d: number, interactive?: string) {
    return this.place(type, x, z, rot, w, d, { interactive });
  }

  /** Like againstAny, shrinking the item's width from dMax to dMin until it fits. */
  againstShrink(side: Side, type: FurnitureType, w: number, dMax: number, dMin: number, opts: { prefer?: number; interactive?: string } = {}) {
    for (let d = dMax; d >= dMin - 1e-6; d -= Math.max(0.2, (dMax - dMin) / 5)) {
      const item = this.againstAny(side, type, w, d, opts);
      if (item) return item;
    }
    return null;
  }

  sideLength(side: Side): number {
    const [x0, x1, z0, z1] = this.inner;
    return side === 'x0' || side === 'x1' ? z1 - z0 : x1 - x0;
  }
}

function opposite(side: Side): Side {
  return side === 'x0' ? 'x1' : side === 'x1' ? 'x0' : side === 'z0' ? 'z1' : 'z0';
}

/** Sides ordered from most to least suitable for a primary piece (long, no door). */
function rankSides(placer: Placer, ctx: FurnishContext, prefer?: Side[]): Side[] {
  const sides: Side[] = ['x0', 'x1', 'z0', 'z1'];
  return sides
    .map((s) => ({
      s,
      score:
        placer.sideLength(s) -
        (ctx.doorSides.has(s) ? 50 : 0) -
        (ctx.doorSides.has(opposite(s)) ? 0.4 : 0) +
        (prefer?.includes(s) ? 1.5 : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .map((e) => e.s);
}

/** Same order, with glazed sides moved to the end (for tall or wall-hung pieces). */
function solidFirst(sides: Side[], ctx: FurnishContext): Side[] {
  return [...sides.filter((s) => !ctx.glazedSides.has(s)), ...sides.filter((s) => ctx.glazedSides.has(s))];
}

/** Moves along a wall's facing direction from a placed item. */
/** Inward unit normal of an inner-rect side. */
const INWARD: Record<Side, Vec2> = { x0: [1, 0], x1: [-1, 0], z0: [0, 1], z1: [0, -1] };

/**
 * Two lounge chairs either side of a small table, near a (glazed) side and
 * turned toward it so both look out at the view.
 */
function loungeGroup(p: Placer, side: Side): void {
  const [x0, x1, z0, z1] = p.inner;
  const n = INWARD[side];
  const t: Vec2 = [-n[1], n[0]];
  const wallX = side === 'x0' ? x0 : side === 'x1' ? x1 : (x0 + x1) / 2;
  const wallZ = side === 'z0' ? z0 : side === 'z1' ? z1 : (z0 + z1) / 2;
  for (const along of [0, 0.9, -0.9]) {
    const cx = wallX + n[0] * 1.0 + t[0] * along;
    const cz = wallZ + n[1] * 1.0 + t[1] * along;
    const table = p.at('coffee-table', cx, cz, 0, 0.6, 0.6);
    if (!table) continue;
    let chairs = 0;
    for (const s of [-1, 1]) {
      // Face the table, turned 0.5 rad toward the glass.
      const fx = -s * t[0] * Math.cos(0.5) - n[0] * Math.sin(0.5);
      const fz = -s * t[1] * Math.cos(0.5) - n[1] * Math.sin(0.5);
      if (p.at('armchair', cx + s * t[0] * 0.9, cz + s * t[1] * 0.9, Math.atan2(-fz, fx), 0.8, 0.8)) chairs++;
    }
    if (chairs) return;
    p.items.splice(p.items.indexOf(table), 1);
    return;
  }
}

function inFront(item: FurnitureItem, distance: number): Vec2 {
  return [item.x + Math.cos(item.rot) * distance, item.z - Math.sin(item.rot) * distance];
}

function alongAxis(item: FurnitureItem, distance: number): Vec2 {
  return [item.x + Math.sin(item.rot) * distance, item.z + Math.cos(item.rot) * distance];
}

export function furnishRoom(room: CompiledRoom, ctx: FurnishContext): FurnitureItem[] {
  if (room.def.furnish === false) return [];
  const outdoor = !room.enclosed;
  const p = new Placer(room, ctx, outdoor);
  const [x0, x1, z0, z1] = room.inner;
  const len = x1 - x0;
  const wid = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const grand = ctx.style === 'grand' || ctx.style === 'sculptural';
  const decor = !ctx.lite;

  const corners = () => {
    if (!decor) return;
    p.at('plant', x0 + 0.42, z0 + 0.42, 0, 0.6, 0.6);
    p.at('plant', x1 - 0.42, z1 - 0.42, 0, 0.6, 0.6);
  };

  switch (room.kind) {
    case 'master':
    case 'vip':
    case 'cabin':
    case 'crew': {
      const beds = room.def.beds ?? (room.kind === 'master' ? 'king' : room.kind === 'crew' ? 'bunk' : 'double');
      const sides = solidFirst(rankSides(p, ctx), ctx);
      let bedSide: Side | null = null;
      let bed: FurnitureItem | null = null;
      for (const side of sides) {
        if (beds === 'twin') {
          if (p.sideLength(side) < 2.5) continue;
          const a = p.against(side, 0.5, 'bed-single', 2.0, 0.9, { offset: 0 });
          if (!a) continue;
          // Second bed parallel, 0.7 m apart.
          const [ax, az] = alongAxis(a, 1.65);
          const b = p.at('bed-single', ax, az, a.rot, 2.0, 0.9) ?? p.at('bed-single', ...alongAxis(a, -1.65), a.rot, 2.0, 0.9);
          if (b) {
            bed = a;
            bedSide = side;
            break;
          }
          p.items.pop();
          continue;
        }
        const sizes: (readonly [FurnitureType, number, number])[] =
          beds === 'king'
            ? [['bed-king', 2.15, 1.95], ['bed-double', 2.05, 1.6]]
            : beds === 'bunk'
              ? [['bunk', 2.0, 0.78]]
              : [['bed-double', 2.05, 1.6]];
        for (const [type, w, d] of sizes) {
          for (const along of [0.5, 0.35, 0.65, 0.2, 0.8, 0, 1]) {
            bed = p.against(side, along, type, w, d);
            if (bed) break;
          }
          if (bed) break;
        }
        if (bed) {
          bedSide = side;
          break;
        }
      }
      if (!bed && beds !== 'twin' && beds !== 'bunk') {
        // Compact cabins (bow V-berths): a narrower double still fits.
        for (const side of sides) {
          bed =
            p.against(side, 0.5, 'bed-double', 1.95, 1.35) ??
            p.against(side, 0.3, 'bed-double', 1.95, 1.35) ??
            p.against(side, 0.5, 'bed-double', 1.8, 1.25) ??
            p.against(side, 1, 'bed-double', 1.75, 1.15) ??
            p.against(side, 0, 'bed-double', 1.75, 1.15);
          if (bed) {
            bedSide = side;
            break;
          }
        }
      }
      if (!bed || !bedSide) {
        // Very small cabins: fall back to a single bed anywhere.
        for (const side of sides) if (p.againstAny(side, 'bed-single', 1.95, 0.85)) break;
        break;
      }
      if (beds !== 'twin' && beds !== 'bunk') {
        // Clear of the bed's own 0.08 m placement margin.
        const half = bed.d / 2 + 0.24 + 0.1;
        const [lx, lz] = alongAxis(bed, half);
        const [rx, rz] = alongAxis(bed, -half);
        const back = inFront(bed, -(bed.w / 2 - 0.25));
        p.at('nightstand', lx + (back[0] - bed.x), lz + (back[1] - bed.z), bed.rot, 0.45, 0.48);
        p.at('nightstand', rx + (back[0] - bed.x), rz + (back[1] - bed.z), bed.rot, 0.45, 0.48);
      }
      if (decor && beds !== 'bunk') {
        const [rx, rz] = inFront(bed, 0.35);
        p.at('rug', rx, rz, bed.rot, bed.w + 0.6, Math.min(bed.d + 1.2, 3.2));
      }
      const others = solidFirst((['x0', 'x1', 'z0', 'z1'] as Side[]).filter((s) => s !== bedSide), ctx);
      for (const side of others) {
        if (ctx.glazedSides.has(side)) continue;
        if (p.againstAny(side, 'wardrobe', 0.6, Math.min(2.2, Math.max(1.1, p.sideLength(side) * 0.4)), { prefer: 0.1 }))
          break;
      }
      if (room.kind === 'master' || room.kind === 'vip') {
        const tvSide = opposite(bedSide);
        if (ctx.glazedSides.has(tvSide)) p.againstAny(tvSide, 'sideboard', 0.45, 1.5, { interactive: `${room.id}-screen` });
        else p.againstAny(tvSide, 'tv', 0.12, 1.3, { interactive: `${room.id}-screen` });
        for (const side of others) {
          if (p.againstAny(side, 'desk', 0.55, 1.2, { prefer: 0.85 })) break;
        }
        if (room.kind === 'master') {
          for (const side of others) if (p.againstAny(side, 'sofa', 0.85, 1.9, { prefer: 0.6 })) break;
          if (decor) {
            // Upholstered bench at the foot of the bed.
            const [bx, bz] = inFront(bed, bed.w / 2 + 0.34);
            p.at('bench', bx, bz, bed.rot, 0.45, Math.min(1.5, bed.d - 0.35));
            // A pair of lounge chairs and a side table by the glazing opposite the bed.
            const view = opposite(bedSide);
            if (ctx.glazedSides.has(view)) loungeGroup(p, view);
          }
        } else {
          for (const side of others) if (p.againstAny(side, 'armchair', 0.8, 0.8, { prefer: 0.8 })) break;
        }
      } else if (room.kind === 'crew') {
        for (const side of others) if (p.againstAny(side, 'desk', 0.5, 0.8)) break;
      }
      break;
    }

    case 'bath': {
      const sides = rankSides(p, ctx);
      const vSide = sides[0]!;
      p.againstAny(vSide, 'vanity', 0.55, Math.min(1.6, Math.max(0.9, p.sideLength(vSide) - 1.2)), { prefer: 0.5 });
      const area = len * wid;
      let tub = false;
      if (area > 7.5) {
        for (const side of sides.slice(1)) {
          if (p.againstAny(side, 'bathtub', 0.8, 1.75, { prefer: 0.5 })) {
            tub = true;
            break;
          }
        }
      }
      for (const side of sides.slice(tub ? 0 : 1)) if (p.againstAny(side, 'shower', 0.95, 0.95, { prefer: 1 })) break;
      for (const side of sides) if (p.againstAny(side, 'toilet', 0.7, 0.45, { prefer: 0 })) break;
      break;
    }

    case 'salon':
    case 'observation':
    case 'underwater-lounge':
    case 'owners-deck': {
      const sideWalls: Side[] = room.kind === 'observation' ? ['x0'] : ['z0', 'z1'];
      const sides = rankSides(p, ctx, sideWalls);
      if (room.kind === 'observation') {
        // Armchairs facing forward toward the panoramic windows.
        const rowX = x1 - 1.6;
        const count = Math.max(2, Math.min(5, Math.floor(wid / 1.4)));
        for (let i = 0; i < count; i++) {
          const z = z0 + (wid / count) * (i + 0.5);
          p.at('armchair', rowX, z, 0, 0.85, 0.85);
        }
        p.at('coffee-table', rowX - 1.1, cz, 0, 0.7, 1.4);
        if (decor) p.at('telescope', x1 - 0.5, z0 + 0.5, 0, 0.5, 0.5);
        p.againstAny('x0', 'sofa', 0.9, Math.min(3.2, wid - 1.2));
        corners();
        break;
      }
      const sofaSide = sides[0]!;
      const bigSofa = p.sideLength(sofaSide) > 4.2 && (sofaSide === 'z0' || sofaSide === 'z1') ? 'sofa-l' : 'sofa';
      const sofa =
        p.againstAny(sofaSide, bigSofa, bigSofa === 'sofa-l' ? 2.1 : 0.95, Math.min(3.4, p.sideLength(sofaSide) - 1.0)) ??
        p.againstAny(sides[1]!, 'sofa', 0.95, Math.min(2.6, p.sideLength(sides[1]!) - 1.0));
      if (sofa) {
        const depth = sofa.type === 'sofa-l' ? 1.55 : 1.05;
        const [tx, tz] = inFront(sofa, depth);
        p.at('coffee-table', tx, tz, sofa.rot, 0.75, 1.3, `${room.id}-table`);
        if (decor) {
          const [rx, rz] = inFront(sofa, depth);
          p.at('rug', rx, rz, sofa.rot, 2.6, 3.2);
        }
        const [ax, az] = inFront(sofa, depth + 1.35);
        const [a1x, a1z] = [ax + Math.sin(sofa.rot) * 0.65, az + Math.cos(sofa.rot) * 0.65];
        const [a2x, a2z] = [ax - Math.sin(sofa.rot) * 0.65, az - Math.cos(sofa.rot) * 0.65];
        p.at('armchair', a1x, a1z, sofa.rot + Math.PI, 0.82, 0.82);
        p.at('armchair', a2x, a2z, sofa.rot + Math.PI, 0.82, 0.82);
        const tvSide = opposite(sofaSide);
        if (room.kind !== 'underwater-lounge') p.againstAny(tvSide, 'sideboard', 0.5, 1.8, { interactive: `${room.id}-screen` });
      }
      if (grand && decor && room.kind === 'salon') {
        for (const side of sides.slice(1)) if (p.againstAny(side, 'piano', 1.5, 1.45, { prefer: 0.15 })) break;
      }
      if (decor) {
        for (const side of sides.slice(1)) if (p.againstAny(side, 'bar-counter', 0.65, 1.8, { prefer: 0.9 })) break;
        // Large saloons get a second conversation group by the glass.
        if (len * wid > 55) {
          const glazed = (['x0', 'x1', 'z0', 'z1'] as Side[]).filter((s) => ctx.glazedSides.has(s) && s !== sofaSide);
          for (const side of glazed) {
            const before = p.items.length;
            loungeGroup(p, side);
            if (p.items.length > before) break;
          }
        }
      }
      corners();
      break;
    }

    case 'dining': {
      const longX = len >= wid;
      const tableLen = Math.max(1.4, Math.min((longX ? len : wid) - 2.2, 4.2));
      const tableW = Math.max(0.9, Math.min((longX ? wid : len) - 2.0, 1.3));
      const rot = longX ? Math.PI / 2 : 0;
      const table = p.at('dining-table', cx, cz, rot, tableW, tableLen);
      if (table) {
        const seats = Math.max(2, Math.floor(tableLen / 0.68));
        for (let i = 0; i < seats; i++) {
          const t = -tableLen / 2 + (tableLen / seats) * (i + 0.5);
          if (longX) {
            p.at('dining-chair', cx + t, cz - tableW / 2 - 0.35, -Math.PI / 2, 0.5, 0.5);
            p.at('dining-chair', cx + t, cz + tableW / 2 + 0.35, Math.PI / 2, 0.5, 0.5);
          } else {
            p.at('dining-chair', cx - tableW / 2 - 0.35, cz + t, 0, 0.5, 0.5);
            p.at('dining-chair', cx + tableW / 2 + 0.35, cz + t, Math.PI, 0.5, 0.5);
          }
        }
        if (longX) {
          p.at('dining-chair', cx - tableLen / 2 - 0.4, cz, 0, 0.55, 0.55);
          p.at('dining-chair', cx + tableLen / 2 + 0.4, cz, Math.PI, 0.55, 0.55);
        }
      }
      const sides = rankSides(p, ctx);
      for (const side of sides) if (p.againstAny(side, 'sideboard', 0.5, 1.8)) break;
      corners();
      break;
    }

    case 'galley': {
      const sides = rankSides(p, ctx);
      const main = sides[0]!;
      let counter = p.againstShrink(main, 'counter', 0.6, Math.max(1.2, p.sideLength(main) - 0.4), 1.0);
      if (!counter) counter = p.againstShrink(sides[1]!, 'counter', 0.6, Math.max(1.2, p.sideLength(sides[1]!) - 0.4), 1.0);
      const adj: Side[] = main === 'x0' || main === 'x1' ? ['z0', 'z1'] : ['x0', 'x1'];
      for (const side of adj) {
        if (p.againstShrink(side, 'counter', 0.6, Math.max(1.0, p.sideLength(side) * 0.6), 0.8, { prefer: 0.2 })) break;
      }
      for (const side of [...adj, opposite(main)]) if (p.againstAny(side, 'fridge', 0.7, 0.75, { prefer: 0.95 })) break;
      if (wid > 3.4 && len > 3.6) {
        p.at('island', cx, cz, counter?.rot ?? 0, 0.95, Math.min(2.4, Math.max(len, wid) * 0.45));
      } else if (room.def.features?.some((f) => /dinette/i.test(f))) {
        const opp = opposite(main);
        const bench = p.againstAny(opp, 'sofa', 0.65, 1.6);
        if (bench) {
          const [tx, tz] = inFront(bench, 0.75);
          p.at('dining-table', tx, tz, bench.rot, 0.7, 1.1);
        }
      }
      break;
    }

    case 'bridge':
    case 'helm': {
      const consoleW = Math.min(wid - 0.4, 3.8);
      const helm = p.against('x1', 0.5, 'helm-console', 0.85, consoleW, { interactive: `${room.id}-console` }) ??
        p.againstAny('x1', 'helm-console', 0.85, Math.min(consoleW, 1.6), { interactive: `${room.id}-console` });
      if (helm) {
        const seatCount = consoleW > 2.6 ? 3 : consoleW > 1.6 ? 2 : 1;
        for (let i = 0; i < seatCount; i++) {
          const off = (i - (seatCount - 1) / 2) * 0.95;
          p.at('helm-seat', helm.x - 1.0, helm.z + off, 0, 0.65, 0.62);
        }
      }
      if (len > 3.6) {
        p.againstAny('x0', 'sofa', 0.8, Math.min(2.4, wid - 1.0));
        p.againstAny('z0', 'chart-table', 0.7, 1.0, { prefer: 0.7 });
      }
      break;
    }

    case 'cinema': {
      p.against('x1', 0.5, 'cinema-screen', 0.15, Math.min(wid - 0.4, 3.6), { interactive: `${room.id}-screen` });
      const rows = Math.max(1, Math.min(3, Math.floor((len - 2.2) / 1.25)));
      const perRow = Math.max(2, Math.min(5, Math.floor((wid - 0.6) / 0.95)));
      for (let r = 0; r < rows; r++) {
        const x = x1 - 2.4 - r * 1.25;
        for (let i = 0; i < perRow; i++) {
          const z = cz + (i - (perRow - 1) / 2) * 0.95;
          p.at('recliner', x, z, 0, 0.95, 0.85);
        }
      }
      break;
    }

    case 'gym': {
      const sides = rankSides(p, ctx);
      p.againstAny(sides[0]!, 'treadmill', 1.9, 0.85, { prefer: 0.25 });
      p.againstAny(sides[0]!, 'treadmill', 1.9, 0.85, { prefer: 0.75 });
      p.againstAny(sides[1]!, 'weight-rack', 0.55, 1.4);
      p.at('weight-bench', cx, cz, 0, 1.3, 0.5);
      if (decor) p.at('rug', cx, cz + Math.min(1.2, wid / 4), 0, 1.8, 0.7);
      break;
    }

    case 'spa': {
      const sides = rankSides(p, ctx);
      p.againstAny(sides[0]!, 'sauna', 1.8, 2.0, { prefer: 0.1 });
      p.at('massage-table', cx, cz, 0, 1.9, 0.75);
      for (const side of sides.slice(1)) if (p.againstAny(side, 'lounger', 1.9, 0.75, { prefer: 0.8 })) break;
      corners();
      break;
    }

    case 'beach-club': {
      const sides = rankSides(p, ctx, ['z0', 'z1']);
      for (const side of sides.filter((s) => s === 'z0' || s === 'z1')) {
        p.againstAny(side, 'outdoor-sofa', 0.9, Math.min(3.0, p.sideLength(side) * 0.5), { prefer: 0.7 });
      }
      p.againstAny('x1', 'bar-counter', 0.7, Math.min(2.6, wid - 1.2), { prefer: 0.5 });
      const bar = p.items.find((i) => i.type === 'bar-counter');
      if (bar) {
        for (let i = -1; i <= 1; i++) {
          const [sx, sz] = inFront(bar, 0.65);
          p.at('bar-stool', sx + Math.sin(bar.rot) * i * 0.7, sz + Math.cos(bar.rot) * i * 0.7, bar.rot + Math.PI, 0.45, 0.45);
        }
      }
      const count = Math.max(2, Math.min(4, Math.floor(wid / 1.1)));
      for (let i = 0; i < count; i++) p.at('lounger', x0 + 1.4, z0 + (wid / count) * (i + 0.5), Math.PI, 1.95, 0.75);
      corners();
      break;
    }

    case 'garage': {
      const sides = rankSides(p, ctx);
      p.againstAny(sides[0]!, 'workbench', 0.7, 1.8, { prefer: 0.9 });
      p.againstAny(sides[1]!, 'shelving', 0.5, 1.6, { prefer: 0.9 });
      break;
    }

    case 'storage': {
      for (const side of solidFirst(rankSides(p, ctx), ctx)) p.againstAny(side, 'shelving', 0.5, Math.min(2.0, p.sideLength(side) - 0.4));
      break;
    }

    case 'atrium':
    case 'lobby': {
      if (len > 3 && wid > 3) p.at('sculpture', cx, cz, 0, 0.9, 0.9);
      for (const side of rankSides(p, ctx)) if (p.againstAny(side, 'console-table', 0.45, 1.4)) break;
      corners();
      break;
    }

    case 'bar': {
      const side = rankSides(p, ctx)[0]!;
      const bar = p.againstAny(side, 'bar-counter', 0.7, Math.min(3.2, p.sideLength(side) - 0.8));
      if (bar) {
        const n = Math.max(2, Math.floor(bar.d / 0.65));
        for (let i = 0; i < n; i++) {
          const [sx, sz] = inFront(bar, 0.7);
          const off = (i - (n - 1) / 2) * 0.65;
          p.at('bar-stool', sx + Math.sin(bar.rot) * off, sz + Math.cos(bar.rot) * off, bar.rot + Math.PI, 0.45, 0.45);
        }
      }
      for (const s of rankSides(p, ctx).slice(1)) if (p.againstAny(s, 'sofa', 0.9, 2.2)) break;
      break;
    }

    case 'office': {
      const side = rankSides(p, ctx)[0]!;
      const desk = p.againstAny(side, 'desk', 0.75, 1.6);
      if (desk) {
        const [cx2, cz2] = inFront(desk, 0.75);
        p.at('chair', cx2, cz2, desk.rot + Math.PI, 0.55, 0.55);
      }
      for (const s of rankSides(p, ctx).slice(1)) if (p.againstAny(s, 'shelving', 0.4, 1.8)) break;
      for (const s of rankSides(p, ctx).slice(1)) if (p.againstAny(s, 'armchair', 0.8, 0.8)) break;
      break;
    }

    case 'cockpit':
    case 'aft-deck': {
      const sides = rankSides(p, ctx, ['x0', 'z0', 'z1']);
      const sofa = p.againstAny(sides[0]!, 'outdoor-sofa', 0.9, Math.min(3.6, p.sideLength(sides[0]!) - 0.8));
      if (sofa) {
        const [tx, tz] = inFront(sofa, 1.05);
        p.at('outdoor-table', tx, tz, sofa.rot, 0.85, Math.min(2.2, sofa.d - 0.4), `${room.id}-table`);
      }
      if (room.kind === 'cockpit') {
        for (const side of sides.slice(1)) if (p.againstAny(side, 'bar-counter', 0.6, 1.4)) break;
      }
      break;
    }

    case 'sundeck':
    case 'pool-deck':
    case 'flybridge':
    case 'foredeck': {
      if (room.kind === 'flybridge') {
        const helm = p.againstAny('x1', 'helm-console', 0.75, Math.min(1.8, wid - 0.6), {
          interactive: `${room.id}-console`,
          prefer: 0.5,
        });
        if (helm) p.at('helm-seat', helm.x - 0.95, helm.z, 0, 0.65, 1.2);
      }
      const sides = rankSides(p, ctx, ['z0', 'z1']);
      if (room.kind !== 'foredeck') {
        const sofa = p.againstAny(sides[0]!, 'outdoor-sofa', 0.9, Math.min(3.2, p.sideLength(sides[0]!) - 1.0));
        if (sofa) {
          const [tx, tz] = inFront(sofa, 1.05);
          p.at('outdoor-table', tx, tz, sofa.rot, 0.8, Math.min(1.8, sofa.d - 0.5), `${room.id}-table`);
        }
        if (room.kind === 'sundeck' || room.kind === 'flybridge') {
          for (const side of sides.slice(1)) if (p.againstAny(side, 'bar-counter', 0.65, 1.6, { prefer: 0.8 })) break;
        }
      }
      if (room.kind === 'sundeck' || room.kind === 'pool-deck') {
        const n = Math.max(2, Math.min(6, Math.floor(wid / 0.95)));
        const loungerX = room.kind === 'pool-deck' ? x0 + 1.2 : x0 + 1.15;
        for (let i = 0; i < n; i++) {
          p.at('lounger', loungerX, z0 + (wid / n) * (i + 0.5), Math.PI, 1.95, 0.72, i === 0 ? `${room.id}-loungers` : undefined);
        }
      }
      break;
    }

    default:
      break;
  }
  return p.items;
}

export type { Side };
