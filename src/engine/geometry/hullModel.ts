/**
 * Parametric hull model.
 *
 * The hull surface is defined by a two-parameter family of points P(s, u):
 *   s ∈ [0, 1] runs along the hull from the transom (0) to the stem (1)
 *   u ∈ [0, 1] runs around a section from the keel centreline (0) to the sheer (1)
 *
 * Each station's section is a smooth curve blended between a midship template
 * (planing / semi-displacement / displacement) and a flared V-shaped bow
 * template. Sheer, keel and beam are smooth parametric curves. The bow stem and
 * the transom are shaped by rake terms that skew stations near the ends.
 *
 * The model is pure TypeScript so that deck plans, layout validation and
 * collision boundaries can be computed on the server and in unit tests.
 */
import type { HullParams, Polygon, Vec2 } from '@/types/spatial';
import { clamp, convexHull, ensureCCW, insetConvex, lerp, saturate, simplifyPolygon, smoothstep } from '../core/math';

type SectionTemplate = readonly (readonly [number, number])[];

const MID_TEMPLATES: Record<HullParams['style'], SectionTemplate> = {
  planing: [
    [0, 0],
    [0.4, 0.085],
    [0.8, 0.19],
    [0.925, 0.24],
    [0.968, 0.33],
    [0.992, 0.6],
    [1, 1],
  ],
  'semi-displacement': [
    [0, 0],
    [0.45, 0.05],
    [0.78, 0.12],
    [0.93, 0.24],
    [0.985, 0.42],
    [1, 0.7],
    [1, 1],
  ],
  displacement: [
    [0, 0],
    [0.5, 0.015],
    [0.79, 0.06],
    [0.935, 0.17],
    [0.99, 0.36],
    [1, 0.66],
    [1, 1],
  ],
};

const TEMPLATE_POINTS = 7;
const DENSE_SECTION = 48;
const DENSE_STATIONS = 160;

export interface HullSample {
  x: number;
  y: number;
  z: number;
}

export class HullModel {
  readonly params: HullParams;
  readonly xAft: number;
  readonly xFore: number;
  private readonly stationCache = new Map<number, Float64Array>();
  private readonly levelCache = new Map<number, Vec2[]>();

  constructor(params: HullParams) {
    this.params = params;
    this.xAft = -params.length / 2;
    this.xFore = params.length / 2;
  }

  /** Height of the sheer line (top of the hull) at station s. */
  sheerY(s: number): number {
    const p = this.params;
    return (
      p.freeboard + p.sheerAft * (1 - smoothstep(0, 0.5, s)) + p.sheerFwd * Math.pow(smoothstep(0.4, 1, s), 1.5)
    );
  }

  /** Height of the keel line at station s. */
  keelY(s: number): number {
    const p = this.params;
    const forefootStart = p.bow === 'raked' ? 0.68 : p.bow === 'plumb' ? 0.8 : 0.86;
    const aftToMid = lerp(p.keelAft, -p.draft, smoothstep(0, 0.35, s));
    if (s <= forefootStart) return aftToMid;
    const t = (s - forefootStart) / (1 - forefootStart);
    const shape = p.bow === 'raked' ? Math.pow(t, 1.6) : Math.pow(t, 2.6);
    return lerp(-p.draft, p.stemFootHeight, shape);
  }

  /** Maximum half-beam of the section at station s (at the sheer). */
  halfBeam(s: number): number {
    const p = this.params;
    let hb = (p.beam / 2) * lerp(p.transomBeam, 1, smoothstep(0, 0.42, s));
    if (s > p.entry) {
      const t = (s - p.entry) / (1 - p.entry);
      const power = 1.6 + 1.3 * p.bowFullness;
      hb *= Math.pow(Math.max(0, 1 - Math.pow(t, power)), 0.92);
    }
    return Math.max(0, hb);
  }

  /** Blend factor between the midship template (0) and the bow template (1). */
  private bowBlend(s: number): number {
    return Math.pow(smoothstep(this.params.entry - 0.2, 1.02, s), 1.15);
  }

  private templatePoint(index: number, s: number): [number, number] {
    const p = this.params;
    const mid = MID_TEMPLATES[p.style][index]!;
    const yf = index / (TEMPLATE_POINTS - 1);
    const bow: [number, number] = [Math.pow(yf, 1 + p.flare * 0.9), yf];
    const b = this.bowBlend(s);
    let zf = lerp(mid[0], bow[0], b);
    const y = lerp(mid[1], bow[1], b);
    if (p.tumblehome > 0 && y > 0.55) zf *= 1 - p.tumblehome * 0.06 * smoothstep(0.55, 1, y);
    return [zf, y];
  }

  /**
   * Dense normalised section samples for a station:
   * [zf0, yf0, zf1, yf1, ...], uniformly spaced by metric arc length.
   */
  private section(s: number): Float64Array {
    const key = Math.round(s * 4000);
    const cached = this.stationCache.get(key);
    if (cached) return cached;

    const ctrl: [number, number][] = [];
    for (let i = 0; i < TEMPLATE_POINTS; i++) ctrl.push(this.templatePoint(i, s));

    // Catmull-Rom through the control points.
    const raw: [number, number][] = [];
    const steps = 96;
    for (let k = 0; k <= steps; k++) {
      const t = (k / steps) * (TEMPLATE_POINTS - 1);
      const i = Math.min(TEMPLATE_POINTS - 2, Math.floor(t));
      const f = t - i;
      const p0 = ctrl[Math.max(0, i - 1)]!;
      const p1 = ctrl[i]!;
      const p2 = ctrl[i + 1]!;
      const p3 = ctrl[Math.min(TEMPLATE_POINTS - 1, i + 2)]!;
      raw.push([catmull(p0[0], p1[0], p2[0], p3[0], f), catmull(p0[1], p1[1], p2[1], p3[1], f)]);
    }
    // Enforce monotonic height and non-negative width.
    for (let k = 1; k < raw.length; k++) {
      raw[k]![1] = Math.max(raw[k]![1], raw[k - 1]![1]);
      raw[k]![0] = Math.max(0, raw[k]![0]);
    }

    // Arc-length reparametrisation in metric space.
    const hb = Math.max(this.halfBeam(s), 0.05);
    const depth = Math.max(this.sheerY(s) - this.keelY(s), 0.05);
    const cum: number[] = [0];
    for (let k = 1; k < raw.length; k++) {
      const dz = (raw[k]![0] - raw[k - 1]![0]) * hb;
      const dy = (raw[k]![1] - raw[k - 1]![1]) * depth;
      cum.push(cum[k - 1]! + Math.hypot(dz, dy));
    }
    const total = cum[cum.length - 1]! || 1;
    const out = new Float64Array((DENSE_SECTION + 1) * 2);
    let seg = 0;
    for (let j = 0; j <= DENSE_SECTION; j++) {
      const target = (j / DENSE_SECTION) * total;
      while (seg < cum.length - 2 && cum[seg + 1]! < target) seg++;
      const a = cum[seg]!;
      const b = cum[seg + 1]!;
      const f = b > a ? (target - a) / (b - a) : 0;
      out[j * 2] = lerp(raw[seg]![0], raw[seg + 1]![0], f);
      out[j * 2 + 1] = lerp(raw[seg]![1], raw[seg + 1]![1], f);
    }
    out[0] = 0;
    out[1] = 0;
    out[DENSE_SECTION * 2] = ctrl[TEMPLATE_POINTS - 1]![0];
    out[DENSE_SECTION * 2 + 1] = 1;
    this.stationCache.set(key, out);
    return out;
  }

  /** Normalised section coordinates (zf, yf) at station s, arc-length parameter u. */
  sectionAt(s: number, u: number): [number, number] {
    const sec = this.section(s);
    const t = clamp(u, 0, 1) * DENSE_SECTION;
    const i = Math.min(DENSE_SECTION - 1, Math.floor(t));
    const f = t - i;
    return [lerp(sec[i * 2]!, sec[(i + 1) * 2]!, f), lerp(sec[i * 2 + 1]!, sec[(i + 1) * 2 + 1]!, f)];
  }

  /** Longitudinal position of the surface point (s, u) given its normalised height yf. */
  private xAt(s: number, yf: number): number {
    const p = this.params;
    const base = this.xAft + s * p.length;
    const stemExp = p.bow === 'raked' ? 1.3 : 1.8;
    const rake = -p.bowRake * Math.pow(1 - yf, stemExp) * Math.pow(smoothstep(p.entry, 1, s), 1.5);
    const transom = p.transomRake * (1 - yf) * Math.pow(1 - s, 4);
    return base + rake + transom;
  }

  /** Surface point on the starboard side (z ≥ 0). Mirror z for port. */
  point(s: number, u: number): HullSample {
    const [zf, yf] = this.sectionAt(s, u);
    const keel = this.keelY(s);
    const sheer = this.sheerY(s);
    return {
      x: this.xAt(s, yf),
      y: keel + (sheer - keel) * yf,
      z: this.halfBeam(s) * zf,
    };
  }

  /** Finds the section parameter u at which the section of station s reaches height y. */
  uAtHeight(s: number, y: number): number | null {
    const keel = this.keelY(s);
    const sheer = this.sheerY(s);
    if (y < keel) return null;
    if (y >= sheer) return 1;
    const target = (y - keel) / (sheer - keel);
    const sec = this.section(s);
    for (let j = 0; j < DENSE_SECTION; j++) {
      const y0 = sec[j * 2 + 1]!;
      const y1 = sec[(j + 1) * 2 + 1]!;
      if (target >= y0 && target <= y1) {
        const f = y1 > y0 ? (target - y0) / (y1 - y0) : 0;
        return (j + f) / DENSE_SECTION;
      }
    }
    return 1;
  }

  /**
   * Plan-view level line at height y: points (x, z ≥ 0) from the transom to the
   * stem. Above the sheer the sheer line is used.
   */
  levelLine(y: number): Vec2[] {
    const key = Math.round(y * 100);
    const cached = this.levelCache.get(key);
    if (cached) return cached;
    const pts: Vec2[] = [];
    for (let i = 0; i <= DENSE_STATIONS; i++) {
      const s = i / DENSE_STATIONS;
      const u = this.uAtHeight(s, y);
      if (u === null) continue;
      const p = this.point(s, u);
      pts.push([p.x, i === DENSE_STATIONS ? 0 : p.z]);
    }
    // Guarantee monotonically increasing x for robust interpolation.
    const mono: Vec2[] = [];
    for (const p of pts) {
      const last = mono[mono.length - 1];
      if (!last || p[0] > last[0] + 1e-5) mono.push(p);
    }
    this.levelCache.set(key, mono);
    return mono;
  }

  /** Half-width of the hull at plan position x and height y (0 if outside). */
  halfWidthAt(x: number, y: number): number {
    const line = this.levelLine(y);
    if (line.length < 2) return 0;
    if (x < line[0]![0] || x > line[line.length - 1]![0]) return 0;
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!;
      const b = line[i + 1]!;
      if (x >= a[0] && x <= b[0]) return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1));
    }
    return 0;
  }

  /** Extent of the hull along x at height y. */
  extentAt(y: number): [number, number] {
    const line = this.levelLine(y);
    if (line.length === 0) return [0, 0];
    return [line[0]![0], line[line.length - 1]![0]];
  }

  /** Height of the sheer at a plan x position. */
  sheerAtX(x: number): number {
    const s = saturate((x - this.xAft) / this.params.length);
    return this.sheerY(s);
  }

  /** Station s for a given plan x near the top of the hull. */
  stationAtX(x: number): number {
    return saturate((x - this.xAft) / this.params.length);
  }

  /**
   * Closed plan outline of the hull at height y, inset by `inset` metres
   * (positive shrinks). Returns a CCW polygon in (x, z).
   */
  outline(y: number, inset = 0, resolution = 48): Vec2[] {
    const line = this.levelLine(y);
    if (line.length < 2) return [];
    const x0 = line[0]![0];
    const x1 = line[line.length - 1]![0];
    const half: Vec2[] = [];
    for (let i = 0; i <= resolution; i++) {
      // Denser sampling toward the bow where curvature is highest.
      const t = 1 - Math.pow(1 - i / resolution, 1.6);
      const x = lerp(x0, x1, t);
      half.push([x, this.halfWidthAt(x, y)]);
    }
    const starboard = half;
    const port = half
      .slice(0, -1)
      .filter((p) => p[1] > 1e-4)
      .reverse()
      .map(([x, z]) => [x, -z] as Vec2);
    // Level lines are convex in plan; take the hull to remove numerical wiggles.
    const poly = ensureCCW(convexHull(simplifyPolygon([...starboard, ...port], 1e-4)));
    return inset > 0 ? insetConvex(poly, inset) : poly;
  }

  /** Approximate waterline ellipse (centre x, half-length, half-beam) for water shading. */
  waterlineEllipse(): { cx: number; halfLength: number; halfBeam: number } {
    const [x0, x1] = this.extentAt(0.02);
    let hb = 0;
    for (let i = 0; i <= 20; i++) hb = Math.max(hb, this.halfWidthAt(lerp(x0, x1, i / 20), 0.02));
    return { cx: (x0 + x1) / 2, halfLength: (x1 - x0) / 2, halfBeam: hb };
  }

  /** Polygon of the hull side profile (x, y) for elevations: sheer from aft to fore then keel back. */
  profile(resolution = 64): { sheer: Vec2[]; keel: Vec2[]; stem: Vec2[]; transom: Vec2[] } {
    const sheer: Vec2[] = [];
    const keel: Vec2[] = [];
    for (let i = 0; i <= resolution; i++) {
      const s = i / resolution;
      const top = this.point(s, 1);
      const bottom = this.point(s, 0);
      sheer.push([top.x, top.y]);
      keel.push([bottom.x, bottom.y]);
    }
    const stem: Vec2[] = [];
    const transom: Vec2[] = [];
    for (let j = 0; j <= 16; j++) {
      const u = j / 16;
      const ps = this.point(1, u);
      stem.push([ps.x, ps.y]);
      const pt = this.point(0, u);
      transom.push([pt.x, pt.y]);
    }
    return { sheer, keel, stem, transom };
  }
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

const modelCache = new Map<string, HullModel>();

/** Returns a cached hull model for a parameter set (keyed by JSON). */
export function getHullModel(params: HullParams): HullModel {
  const key = JSON.stringify(params);
  let model = modelCache.get(key);
  if (!model) {
    model = new HullModel(params);
    modelCache.set(key, model);
  }
  return model;
}

export type { Polygon };
