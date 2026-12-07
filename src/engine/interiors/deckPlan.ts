/**
 * Serializable deck-plan model derived from the compiled yacht. The very same
 * compiled data builds the 3D interiors, so plans and walkthrough stay in sync.
 */
import type { ExteriorFeature, PlanRect, RoomKind, StairAscent, Vec2 } from '@/types/spatial';
import { polygonBounds } from '../core/math';
import { footprintCorners } from './furnish';
import type { CompiledYacht, FurnitureType } from './types';
import { pointOnSegment, solidIntervals } from './walls';

export interface PlanRoom {
  id: string;
  name: string;
  kind: RoomKind;
  enclosed: boolean;
  polygon: Vec2[];
  centroid: Vec2;
  area: number;
  description: string;
  features: string[];
  highlight: boolean;
  spawn: Vec2;
}

export interface PlanLine {
  a: Vec2;
  b: Vec2;
}

export interface PlanDoor {
  id: string;
  center: Vec2;
  dir: Vec2;
  normal: Vec2;
  width: number;
  kind: string;
  auto: boolean;
}

export interface PlanStair {
  id: string;
  name: string;
  rect: PlanRect;
  ascent: StairAscent;
  /** 'up' when this deck is the lower end of the stair. */
  role: 'up' | 'down';
  steps: number;
  targetDeck: string;
}

export interface PlanFurniture {
  type: FurnitureType;
  corners: Vec2[];
  x: number;
  z: number;
  rot: number;
  w: number;
  d: number;
}

export interface PlanDeck {
  id: string;
  name: string;
  short: string;
  floorY: number;
  outline: Vec2[];
  rooms: PlanRoom[];
  walls: PlanLine[];
  rails: PlanLine[];
  windows: PlanLine[];
  doors: PlanDoor[];
  stairs: PlanStair[];
  furniture: PlanFurniture[];
  features: ExteriorFeature[];
}

export interface PlanModel {
  slug: string;
  decks: PlanDeck[];
  /** Shared bounds of every deck so all plans render at the same scale. */
  bounds: PlanRect;
}

const round = (v: number) => Math.round(v * 1000) / 1000;
const rp = (p: Vec2): Vec2 => [round(p[0]), round(p[1])];

export function buildPlanModel(yacht: CompiledYacht): PlanModel {
  const decks: PlanDeck[] = yacht.decks.map((deck) => {
    const walls: PlanLine[] = [];
    const rails: PlanLine[] = [];
    const windows: PlanLine[] = [];
    for (const seg of deck.walls) {
      for (const [t0, t1] of solidIntervals(seg)) {
        const line = { a: rp(pointOnSegment(seg, t0)), b: rp(pointOnSegment(seg, t1)) };
        (seg.kind === 'wall' ? walls : rails).push(line);
      }
      for (const o of seg.openings) {
        if (o.kind !== 'window') continue;
        windows.push({ a: rp(pointOnSegment(seg, o.t0)), b: rp(pointOnSegment(seg, o.t1)) });
      }
    }
    const stairs: PlanStair[] = yacht.stairs
      .filter((s) => s.lower === deck.id || s.upper === deck.id)
      .map((s) => ({
        id: s.id,
        name: s.name,
        rect: s.rect,
        ascent: s.def.ascent,
        role: s.lower === deck.id ? 'up' : 'down',
        steps: s.steps,
        targetDeck: s.lower === deck.id ? s.upper : s.lower,
      }));
    return {
      id: deck.id,
      name: deck.name,
      short: deck.short,
      floorY: deck.floorY,
      outline: deck.outline.map(rp),
      rooms: deck.rooms.map((r) => ({
        id: r.id,
        name: r.name,
        kind: r.kind,
        enclosed: r.enclosed,
        polygon: r.polygon.map(rp),
        centroid: rp(r.centroid),
        area: round(r.area),
        description: r.def.description,
        features: r.def.features ?? [],
        highlight: Boolean(r.def.highlight),
        spawn: rp(r.spawn.at),
      })),
      walls,
      rails,
      windows,
      doors: deck.doors.map((d) => ({
        id: d.id,
        center: rp(d.center),
        dir: rp(d.dir),
        normal: rp(d.normal),
        width: round(d.width),
        kind: d.kind,
        auto: d.auto,
      })),
      stairs,
      furniture: deck.furniture.map((f) => ({
        type: f.type,
        corners: footprintCorners(f).map(rp),
        x: round(f.x),
        z: round(f.z),
        rot: round(f.rot),
        w: round(f.w),
        d: round(f.d),
      })),
      features: deck.features,
    };
  });
  const all = decks.flatMap((d) => d.outline);
  const [x0, x1, z0, z1] = polygonBounds(all);
  return { slug: yacht.slug, decks, bounds: [x0, x1, z0, z1] };
}
