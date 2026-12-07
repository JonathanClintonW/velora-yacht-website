/**
 * On-demand high-resolution screenshots. The drawing buffer is not preserved
 * permanently; instead the pixel ratio is raised for a single frame and the
 * frame is captured immediately after it is rendered.
 */
import { addAfterEffect } from '@react-three/fiber';
import type * as THREE from 'three';

export interface CaptureOptions {
  /** Multiplier applied to the current device pixel ratio. */
  scale?: number;
  type?: 'image/png' | 'image/jpeg' | 'image/webp';
  quality?: number;
}

export function captureFrame(
  gl: THREE.WebGLRenderer,
  setDpr: (dpr: number) => void,
  invalidate: () => void,
  opts: CaptureOptions = {},
): Promise<Blob> {
  const prevDpr = gl.getPixelRatio();
  const maxSize = gl.capabilities.maxTextureSize;
  const canvas = gl.domElement;
  const base = Math.max(canvas.clientWidth, canvas.clientHeight);
  const scale = Math.max(1, opts.scale ?? 1);
  const target = Math.min(prevDpr * scale, maxSize / Math.max(1, base), 4);
  setDpr(target);
  return new Promise((resolve, reject) => {
    let frames = 0;
    const unsubscribe = addAfterEffect(() => {
      frames++;
      // Wait one frame for the resized buffers, capture on the next.
      if (frames < 2) {
        invalidate();
        return;
      }
      unsubscribe();
      canvas.toBlob(
        (blob) => {
          setDpr(prevDpr);
          invalidate();
          if (blob) resolve(blob);
          else reject(new Error('Screenshot capture failed'));
        },
        opts.type ?? 'image/png',
        opts.quality ?? 0.92,
      );
    });
    invalidate();
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
