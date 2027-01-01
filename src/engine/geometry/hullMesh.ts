/**
 * Hull mesh generation from the parametric hull model.
 *
 * Produces a smooth two-sided shell (port and starboard grids sampled on
 * (station, section) parameters), a transom cap with optional beach-club
 * opening, hinged panels cut from the shell for garage/balcony doors, spray
 * and rub rails, and conformal glazing patches for hull windows.
 */
import * as THREE from 'three';
import type { HullOpening } from '@/types/spatial';
import { clamp, lerp, saturate } from '../core/math';
import type { HullWindow } from '../interiors/types';
import type { HullModel } from './hullModel';
import { tube } from './kit';

export interface HullPanel {
  opening: HullOpening;
  geometry: THREE.BufferGeometry;
  /** Hinge axis endpoints in hull space. */
  hingeA: THREE.Vector3;
  hingeB: THREE.Vector3;
  /** Rotation (radians) that opens the panel. */
  openAngle: number;
}

export interface HullMeshResult {
  shell: THREE.BufferGeometry;
  transom: THREE.BufferGeometry;
  panels: HullPanel[];
  rails: THREE.BufferGeometry[];
  rubRail: THREE.BufferGeometry;
  windows: THREE.BufferGeometry[];
  /** Black ceramic frit borders behind the hull glazing. */
  frits: THREE.BufferGeometry[];
}

interface Range {
  side: 'port' | 'starboard';
  s0: number;
  s1: number;
  u0: number;
  u1: number;
  opening: HullOpening;
}

function stationOfX(model: HullModel, x: number): number {
  return saturate((x - model.xAft) / model.params.length);
}

function insertSorted(list: number[], value: number): void {
  if (list.some((v) => Math.abs(v - value) < 1e-4)) return;
  list.push(value);
  list.sort((a, b) => a - b);
}

export function buildHullMesh(
  model: HullModel,
  opts: { stations: number; sections: number; openings: HullOpening[]; sprayRails?: number[]; windows?: HullWindow[]; windowStyle?: HullWindowStyle },
): HullMeshResult {
  const S = Math.max(16, opts.stations);
  const U = Math.max(8, opts.sections);
  const sValues: number[] = [];
  for (let i = 0; i <= S; i++) sValues.push(1 - Math.pow(1 - i / S, 1.3));
  const uValues: number[] = [];
  for (let j = 0; j <= U; j++) uValues.push(j / U);

  const ranges: Range[] = [];
  for (const opening of opts.openings) {
    if (opening.side === 'transom') continue;
    const s0 = stationOfX(model, opening.span[0]);
    const s1 = stationOfX(model, opening.span[1]);
    const sm = (s0 + s1) / 2;
    const u0 = model.uAtHeight(sm, opening.y[0]) ?? 0;
    const u1 = model.uAtHeight(sm, opening.y[1]) ?? 1;
    insertSorted(sValues, s0);
    insertSorted(sValues, s1);
    insertSorted(uValues, u0);
    insertSorted(uValues, u1);
    ranges.push({ side: opening.side, s0, s1, u0, u1, opening });
  }

  const ns = sValues.length;
  const nu = uValues.length;
  // Shared vertex grid for one side; port mirrors z.
  const grid = new Float32Array(ns * nu * 3);
  for (let i = 0; i < ns; i++) {
    for (let j = 0; j < nu; j++) {
      const p = model.point(sValues[i]!, uValues[j]!);
      const k = (i * nu + j) * 3;
      grid[k] = p.x;
      grid[k + 1] = p.y;
      grid[k + 2] = i === ns - 1 ? 0 : p.z;
    }
  }

  const shellPos: number[] = [];
  const shellUv: number[] = [];
  const shellIdx: number[] = [];
  const panelData = new Map<HullOpening, { pos: number[]; idx: number[] }>();

  for (const side of ['starboard', 'port'] as const) {
    const sign = side === 'starboard' ? 1 : -1;
    const base = shellPos.length / 3;
    for (let i = 0; i < ns; i++) {
      for (let j = 0; j < nu; j++) {
        const k = (i * nu + j) * 3;
        shellPos.push(grid[k]!, grid[k + 1]!, grid[k + 2]! * sign);
        shellUv.push(sValues[i]! * model.params.length * 0.25, uValues[j]! * 2);
      }
    }
    for (let i = 0; i < ns - 1; i++) {
      for (let j = 0; j < nu - 1; j++) {
        const sc = (sValues[i]! + sValues[i + 1]!) / 2;
        const uc = (uValues[j]! + uValues[j + 1]!) / 2;
        const range = ranges.find((r) => r.side === side && sc > r.s0 && sc < r.s1 && uc > r.u0 && uc < r.u1);
        const v00 = i * nu + j;
        const v10 = (i + 1) * nu + j;
        const v11 = (i + 1) * nu + j + 1;
        const v01 = i * nu + j + 1;
        const tri = side === 'starboard' ? [v00, v10, v11, v00, v11, v01] : [v00, v11, v10, v00, v01, v11];
        if (range) {
          let data = panelData.get(range.opening);
          if (!data) {
            data = { pos: [], idx: [] };
            panelData.set(range.opening, data);
          }
          const offset = data.pos.length / 3;
          for (const v of tri) {
            const k = v * 3;
            data.pos.push(grid[k]!, grid[k + 1]!, grid[k + 2]! * sign);
          }
          for (let t = 0; t < 6; t++) data.idx.push(offset + t);
        } else {
          for (const v of tri) shellIdx.push(base + v);
        }
      }
    }
  }

  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(shellPos, 3));
  shell.setAttribute('uv', new THREE.Float32BufferAttribute(shellUv, 2));
  shell.setIndex(shellIdx);
  shell.computeVertexNormals();

  const panels: HullPanel[] = [];
  for (const range of ranges) {
    const data = panelData.get(range.opening);
    if (!data) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
    geo.setIndex(data.idx);
    geo.computeVertexNormals();
    const sign = range.side === 'starboard' ? 1 : -1;
    const hingeU = range.opening.kind === 'balcony' ? range.u0 : range.u1;
    const pa = model.point(range.s0, hingeU);
    const pb = model.point(range.s1, hingeU);
    const hingeA = new THREE.Vector3(pa.x, pa.y, pa.z * sign);
    const hingeB = new THREE.Vector3(pb.x, pb.y, pb.z * sign);
    // Garage doors swing up and out; balconies fold down and out.
    const openAngle = (range.opening.kind === 'balcony' ? 1.45 : -1.25) * sign;
    panels.push({ opening: range.opening, geometry: geo, hingeA, hingeB, openAngle });
  }

  const transom = buildTransom(model, opts.openings.find((o) => o.side === 'transom'));
  const rails = (opts.sprayRails ?? []).flatMap((u) => [hullLine(model, u, 1, 0.03), hullLine(model, u, -1, 0.03)]);
  const rubRail = mergeRub(model);
  const style = opts.windowStyle ?? 'rounded';
  const windows = (opts.windows ?? []).map((w) => hullWindowPatch(model, w, style));
  const frits = (opts.windows ?? []).map((w) => hullWindowPatch(model, w, style, 0.045, 0.008));
  return { shell, transom, panels, rails, rubRail, windows, frits };
}

function buildTransom(model: HullModel, opening?: HullOpening): THREE.BufferGeometry {
  const steps = 28;
  const contour: THREE.Vector2[] = [];
  for (let j = 0; j <= steps; j++) {
    const p = model.point(0, j / steps);
    contour.push(new THREE.Vector2(p.z, p.y));
  }
  for (let j = steps; j >= 0; j--) {
    const p = model.point(0, j / steps);
    if (p.z > 1e-3) contour.push(new THREE.Vector2(-p.z, p.y));
  }
  const holes: THREE.Vector2[][] = [];
  if (opening) {
    const [z0, z1] = opening.span;
    const [y0, y1] = opening.y;
    holes.push([new THREE.Vector2(z0, y0), new THREE.Vector2(z0, y1), new THREE.Vector2(z1, y1), new THREE.Vector2(z1, y0)]);
  }
  const tris = THREE.ShapeUtils.triangulateShape(contour, holes);
  const all = [...contour, ...holes.flat()];
  const keel = model.keelY(0);
  const sheer = model.sheerY(0);
  const positions: number[] = [];
  for (const v of all) {
    const yf = clamp((v.y - keel) / (sheer - keel), 0, 1);
    const x = model.xAft + model.params.transomRake * (1 - yf);
    positions.push(x, v.y, v.x);
  }
  const index: number[] = [];
  for (const t of tris) index.push(t[0]!, t[1]!, t[2]!);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // Ensure the cap faces aft (-x).
  const n = geo.attributes.normal!;
  let sum = 0;
  for (let i = 0; i < n.count; i++) sum += n.getX(i);
  if (sum > 0) {
    const arr = geo.index!.array as Uint16Array | Uint32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const t = arr[i + 1]!;
      arr[i + 1] = arr[i + 2]!;
      arr[i + 2] = t;
    }
    geo.computeVertexNormals();
  }
  return geo;
}

/** Longitudinal line on the hull at section parameter u, as a tube. */
function hullLine(model: HullModel, u: number, sign: number, radius: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i++) {
    const s = lerp(0.005, 0.97, i / 48);
    const p = model.point(s, u);
    pts.push(new THREE.Vector3(p.x, p.y, (p.z + radius * 0.6) * sign));
  }
  return tube(pts, radius, false, 6);
}

function mergeRub(model: HullModel): THREE.BufferGeometry {
  const a = hullLine(model, 0.975, 1, 0.045);
  const b = hullLine(model, 0.975, -1, 0.045);
  const pos = [...(a.attributes.position!.array as Float32Array), ...(b.attributes.position!.array as Float32Array)];
  const nor = [...(a.attributes.normal!.array as Float32Array), ...(b.attributes.normal!.array as Float32Array)];
  const uv = [...(a.attributes.uv!.array as Float32Array), ...(b.attributes.uv!.array as Float32Array)];
  const offset = a.attributes.position!.count;
  const idx: number[] = [...Array.from(a.index!.array as ArrayLike<number>), ...Array.from(b.index!.array as ArrayLike<number>).map((i) => i + offset)];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  a.dispose();
  b.dispose();
  return geo;
}

export type HullWindowStyle = 'swept' | 'rounded' | 'rect';

/**
 * Vertical extent [bottom, top] of a hull window's outline at plan position x.
 *  - swept: a long raked parallelogram, the signature of sport and flybridge yachts
 *  - rounded: radiused (stadium) ends, as on displacement superyachts
 *  - rect: square ends with small corner radii (explorers)
 */
function windowExtent(style: HullWindowStyle, x: number, x0: number, x1: number, y0: number, y1: number): [number, number] {
  const h = y1 - y0;
  const len = x1 - x0;
  if (style === 'swept') {
    const fwd = Math.min(h * 1.1, len * 0.3);
    const aft = Math.min(h * 0.45, len * 0.15);
    const bottom = x > x1 - fwd ? y0 + ((x - (x1 - fwd)) / fwd) * h : y0;
    const top = x < x0 + aft ? y1 - ((x0 + aft - x) / aft) * h : y1;
    return [Math.min(bottom, top), Math.max(bottom, top)];
  }
  const r = style === 'rounded' ? Math.min(h / 2, len / 2) : Math.min(0.06, h / 4, len / 4);
  const yc = (y0 + y1) / 2;
  const d = Math.min(x - x0, x1 - x);
  if (d >= r) return [y0, y1];
  const k = r - Math.max(0, d);
  const dy = Math.sqrt(Math.max(0, r * r - k * k));
  if (style === 'rounded') return [yc - dy, yc + dy];
  return [y0 + (r - dy), y1 - (r - dy)];
}

/**
 * Glazing patch conforming to the hull surface, slightly proud of it, with a
 * shaped outline. `grow` enlarges the outline (for the black frit border
 * behind the glass).
 */
export function hullWindowPatch(model: HullModel, w: HullWindow, style: HullWindowStyle = 'rounded', grow = 0, offset = 0.012): THREE.BufferGeometry {
  const sign = w.side === 'starboard' ? 1 : -1;
  const x0 = w.x0 - grow;
  const x1 = w.x1 + grow;
  const y0 = w.y0 - grow;
  const y1 = w.y1 + grow;
  const cols = Math.max(8, Math.ceil((x1 - x0) / 0.22));
  const rows = 3;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= cols; i++) {
    // Cosine spacing: denser columns where the outline curves at the ends.
    const t = 0.5 - 0.5 * Math.cos((i / cols) * Math.PI);
    const x = lerp(x0, x1, t);
    const [ya, yb] = windowExtent(style, x, x0, x1, y0, y1);
    const s = stationOfX(model, x);
    for (let j = 0; j <= rows; j++) {
      const u = model.uAtHeight(s, lerp(ya, yb, j / rows)) ?? 0;
      const p = model.point(s, u);
      const q = model.point(s, Math.min(1, u + 0.01));
      // Approximate outward normal in the section plane.
      const dy = q.y - p.y;
      const dz = q.z - p.z;
      const len = Math.hypot(dy, dz) || 1;
      pos.push(p.x, p.y - (dz / len) * offset, (p.z + (dy / len) * offset) * sign);
    }
  }
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const a = i * (rows + 1) + j;
      const b = (i + 1) * (rows + 1) + j;
      if (sign > 0) idx.push(a, b, b + 1, a, b + 1, a + 1);
      else idx.push(a, b + 1, b, a, a + 1, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
