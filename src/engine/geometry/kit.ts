/**
 * Geometry kit: primitive builders, transforms and a per-surface "bucket" that
 * merges static geometry into one mesh per material to minimise draw calls.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Vec2 } from '@/types/spatial';
import type { MaterialLibrary, SurfaceKey } from '../materials/library';
import { UV_SCALE } from '../materials/library';

export interface Placement {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();

export function placementMatrix(p: Placement, out = new THREE.Matrix4()): THREE.Matrix4 {
  tmpEuler.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YXZ');
  tmpQuat.setFromEuler(tmpEuler);
  tmpPos.set(p.x ?? 0, p.y ?? 0, p.z ?? 0);
  tmpScale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
  return out.compose(tmpPos, tmpQuat, tmpScale);
}

/** Ensures a geometry has an index plus position/normal/uv so it can be merged. */
export function normalizeGeometry(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const name of Object.keys(geo.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
  }
  const count = geo.attributes.position!.count;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  if (!geo.index) {
    const idx = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    for (let i = 0; i < count; i++) idx[i] = i;
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  geo.clearGroups();
  return geo;
}

/** Replaces UVs with planar world-space coordinates (metres / scale). */
export function planarUV(geo: THREE.BufferGeometry, scale: number, axes: 'xz' | 'xy' | 'zy' | 'auto' = 'auto'): THREE.BufferGeometry {
  const pos = geo.attributes.position!;
  const nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let mode = axes;
    if (mode === 'auto' && nor) {
      const nx = Math.abs(nor.getX(i));
      const ny = Math.abs(nor.getY(i));
      const nz = Math.abs(nor.getZ(i));
      mode = ny >= nx && ny >= nz ? 'xz' : nx >= nz ? 'zy' : 'xy';
    } else if (mode === 'auto') mode = 'xz';
    if (mode === 'xz') {
      uv[i * 2] = x / scale;
      uv[i * 2 + 1] = z / scale;
    } else if (mode === 'xy') {
      uv[i * 2] = x / scale;
      uv[i * 2 + 1] = y / scale;
    } else {
      uv[i * 2] = z / scale;
      uv[i * 2 + 1] = y / scale;
    }
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

export class GeometryBucket {
  private readonly parts = new Map<SurfaceKey, THREE.BufferGeometry[]>();
  private readonly worldUV: boolean;

  constructor(worldUV = true) {
    this.worldUV = worldUV;
  }

  add(key: SurfaceKey, geo: THREE.BufferGeometry, placement?: Placement | THREE.Matrix4): void {
    const g = geo.index || geo.attributes.normal ? geo : geo;
    if (placement) g.applyMatrix4(placement instanceof THREE.Matrix4 ? placement : placementMatrix(placement, tmpMatrix));
    normalizeGeometry(g);
    const scale = UV_SCALE[key];
    if (this.worldUV && scale) planarUV(g, scale);
    let list = this.parts.get(key);
    if (!list) {
      list = [];
      this.parts.set(key, list);
    }
    list.push(g);
  }

  get isEmpty(): boolean {
    return this.parts.size === 0;
  }

  /** Builds one merged mesh per surface. Source geometries are disposed. */
  build(library: MaterialLibrary, opts: { castShadow?: boolean; receiveShadow?: boolean; name?: string } = {}): THREE.Mesh[] {
    const meshes: THREE.Mesh[] = [];
    for (const [key, list] of this.parts) {
      if (!list.length) continue;
      const merged = list.length === 1 ? list[0]! : mergeGeometries(list, false);
      if (!merged) continue;
      if (list.length > 1) for (const g of list) g.dispose();
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      const mesh = new THREE.Mesh(merged, library.get(key));
      mesh.name = `${opts.name ?? 'merged'}:${key}`;
      mesh.castShadow = opts.castShadow ?? true;
      mesh.receiveShadow = opts.receiveShadow ?? true;
      mesh.userData.surface = key;
      meshes.push(mesh);
    }
    this.parts.clear();
    return meshes;
  }
}

/* ------------------------------------------------------------------ */
/* Primitives (all centred at origin unless noted)                     */
/* ------------------------------------------------------------------ */

export function box(w: number, h: number, d: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(Math.max(w, 1e-3), Math.max(h, 1e-3), Math.max(d, 1e-3));
}

export function roundedBox(w: number, h: number, d: number, radius: number, detail = 1): THREE.BufferGeometry {
  const r = Math.min(radius, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  if (r <= 0.004 || detail <= 0) return box(w, h, d);
  return new RoundedBoxGeometry(w, h, d, Math.max(1, Math.round(2 * detail)), r);
}

export function cylinder(rTop: number, rBottom: number, h: number, segments = 16, open = false): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(rTop, rBottom, h, Math.max(5, Math.round(segments)), 1, open);
}

/** Lathe from (radius, height) profile points, base at y = 0. */
export function lathe(profile: [number, number][], segments = 24): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y));
  return new THREE.LatheGeometry(pts, Math.max(6, Math.round(segments)));
}

export function sphere(r: number, w = 16, h = 12): THREE.BufferGeometry {
  return new THREE.SphereGeometry(r, Math.max(6, w), Math.max(4, h));
}

/** A cylinder stretched between two 3D points. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, segments = 8): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, Math.max(len, 1e-3), Math.max(4, segments), 1, true);
  geo.translate(0, len / 2, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  geo.applyQuaternion(quat);
  geo.translate(a.x, a.y, a.z);
  return geo;
}

/** Flat plan polygon (x, z) as a horizontal surface at height y, facing up or down. */
export function planShape(poly: readonly Vec2[], y: number, holes: readonly (readonly Vec2[])[] = [], facingDown = false): THREE.BufferGeometry {
  const sign = facingDown ? 1 : -1;
  const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, sign * z)));
  for (const hole of holes) shape.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, sign * z))));
  const geo = new THREE.ShapeGeometry(shape, 4);
  geo.rotateX(facingDown ? Math.PI / 2 : -Math.PI / 2);
  geo.translate(0, y, 0);
  return geo;
}

/** Plan polygon extruded downward from `top` by `depth` (top cap faces up). */
export function planSlab(poly: readonly Vec2[], top: number, depth: number, holes: readonly (readonly Vec2[])[] = [], bevel = 0): THREE.BufferGeometry {
  const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, z)));
  for (const hole of holes) shape.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, z))));
  const b = Math.min(bevel, depth * 0.3);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, depth - b * 2),
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelOffset: -b,
    bevelSegments: 2,
    curveSegments: 4,
  });
  // Extrusion runs along +z in shape space; rotating +90° about x sends it down -y.
  geo.rotateX(Math.PI / 2);
  geo.translate(0, top - b, 0);
  return geo;
}

/** A vertical quad from plan point a to b, between heights y0 and y1, facing the left normal of a→b. */
export function wallQuad(a: Vec2, b: Vec2, y0: number, y1: number, facingLeft = true): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions = facingLeft
    ? [a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]]
    : [b[0], y0, b[1], a[0], y0, a[1], a[0], y1, a[1], b[0], y1, b[1]];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, y0, len, y0, len, y1, 0, y1], 2));
  // Triangle winding chosen so the face normal points toward the requested side.
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  return geo;
}

/** Thin box oriented along a plan segment (centre line a→b), from y0 to y1, thickness t. */
export function segmentBox(a: Vec2, b: Vec2, y0: number, y1: number, t: number, offset = 0): THREE.BufferGeometry {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  const geo = new THREE.BoxGeometry(Math.max(len, 1e-3), Math.max(y1 - y0, 1e-3), t);
  const angle = Math.atan2(-dz, dx);
  const nx = -dz / (len || 1);
  const nz = dx / (len || 1);
  geo.rotateY(angle);
  geo.translate((a[0] + b[0]) / 2 + nx * offset, (y0 + y1) / 2, (a[1] + b[1]) / 2 + nz * offset);
  return geo;
}

/**
 * Elliptical loft along a smooth path: each cross-section is an ellipse whose
 * major axis follows `major` (projected into the section plane), so a leg can
 * be an aerofoil-like blade rather than a round tube. Radii are interpolated
 * along the path (index 0 at the start, last at the end) and the ends are capped.
 */
export function ellipseLoft(
  path: THREE.Vector3[],
  radii: [number, number][],
  major: THREE.Vector3 = new THREE.Vector3(1, 0, 0),
  segments = 24,
  radial = 16,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal', 0.5);
  const pos: number[] = [];
  const idx: number[] = [];
  const ring = radial + 1;
  const radiusAt = (t: number): [number, number] => {
    const f = t * (radii.length - 1);
    const i = Math.min(radii.length - 2, Math.floor(f));
    const k = f - i;
    const a = radii[i]!;
    const b = radii[Math.min(radii.length - 1, i + 1)]!;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const tangent = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  const centres: THREE.Vector3[] = [];
  for (let s = 0; s <= segments; s++) {
    const t = s / segments;
    const c = curve.getPointAt(t);
    centres.push(c);
    curve.getTangentAt(t, tangent);
    u.copy(major).addScaledVector(tangent, -major.dot(tangent));
    if (u.lengthSq() < 1e-6) u.set(0, 1, 0).addScaledVector(tangent, -tangent.y);
    u.normalize();
    v.crossVectors(tangent, u).normalize();
    const [ra, rb] = radii.length === 1 ? radii[0]! : radiusAt(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      pos.push(c.x + u.x * Math.cos(a) * ra + v.x * Math.sin(a) * rb, c.y + u.y * Math.cos(a) * ra + v.y * Math.sin(a) * rb, c.z + u.z * Math.cos(a) * ra + v.z * Math.sin(a) * rb);
    }
  }
  for (let s = 0; s < segments; s++) {
    for (let j = 0; j < radial; j++) {
      const a = s * ring + j;
      const b = a + ring;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  // End caps (fans to the centre).
  for (const [s, flip] of [
    [0, true],
    [segments, false],
  ] as const) {
    const centre = pos.length / 3;
    const c = centres[s]!;
    pos.push(c.x, c.y, c.z);
    for (let j = 0; j < radial; j++) {
      const a = s * ring + j;
      if (flip) idx.push(centre, a + 1, a);
      else idx.push(centre, a, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth closed or open tube through 3D points. */
export function tube(points: THREE.Vector3[], radius: number, closed = false, radial = 8): THREE.BufferGeometry {
  if (points.length < 2) return new THREE.BufferGeometry();
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal', 0.5);
  return new THREE.TubeGeometry(curve, Math.max(8, points.length * 4), radius, Math.max(4, radial), closed);
}
