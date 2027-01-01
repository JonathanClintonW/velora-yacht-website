/**
 * Hull water-exclusion mask.
 *
 * The ocean is one continuous surface, so without help it would also be drawn
 * inside the hull: through lower-deck cabins below the waterline, the beach
 * club, the garage and any cut-away view. This module rasterises the hull's
 * half-breadth as a function of hull-local (x, y) into a small float texture.
 * The ocean shader transforms every water fragment into hull-local space with
 * the yacht's live world matrix (heave, pitch, roll, heading) and discards it
 * when |z| is inside the hull section at that height.
 *
 * Because the test is per fragment and uses the displaced wave surface, it is
 * exact for any hull shape and size, at any camera position and wave height,
 * and it leaves the sea visible through windows, doors and open platforms.
 *
 * Values beyond the stem and transom are stored as negative distances, so
 * linear filtering places the zero crossing at the true hull ends instead of
 * smearing it across a texel.
 */
import * as THREE from 'three';
import type { HullModel } from '../geometry/hullModel';

export interface HullMask {
  texture: THREE.DataTexture;
  /** Hull-local x range covered by the texture. */
  x0: number;
  x1: number;
  /** Hull-local y range covered by the texture. */
  y0: number;
  y1: number;
  dispose(): void;
}

const WIDTH = 256;
const HEIGHT = 64;

/** Signed half-breadth: positive inside the hull's x extent at height y, negative distance beyond its ends. */
export function signedHalfBreadth(hull: HullModel, x: number, y: number): number {
  const [xa, xf] = hull.extentAt(y);
  if (xf - xa < 1e-3) return -1;
  if (x < xa) return -(xa - x);
  if (x > xf) return -(x - xf);
  return hull.halfWidthAt(x, y);
}

export function createHullMask(hull: HullModel): HullMask {
  const p = hull.params;
  const pad = Math.max(1, p.length * 0.03);
  const x0 = hull.xAft - pad - Math.abs(p.transomRake);
  const x1 = hull.xFore + pad + Math.abs(p.bowRake);
  // From below the keel to above the highest sheer: covers wave crests, heave
  // and the end-to-end height change caused by pitch on the longest yachts.
  const y0 = -p.draft - 0.5;
  let sheerMax = 0;
  for (let i = 0; i <= 32; i++) sheerMax = Math.max(sheerMax, hull.sheerY(i / 32));
  const y1 = sheerMax + 0.5;
  const data = new Uint16Array(WIDTH * HEIGHT);
  for (let j = 0; j < HEIGHT; j++) {
    const y = y0 + ((j + 0.5) / HEIGHT) * (y1 - y0);
    for (let i = 0; i < WIDTH; i++) {
      const x = x0 + ((i + 0.5) / WIDTH) * (x1 - x0);
      data[j * WIDTH + i] = THREE.DataUtils.toHalfFloat(signedHalfBreadth(hull, x, y));
    }
  }
  const texture = new THREE.DataTexture(data, WIDTH, HEIGHT, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { texture, x0, x1, y0, y1, dispose: () => texture.dispose() };
}
