'use client';
import { useSyncExternalStore } from 'react';

export type WebGLStatus = 'checking' | 'supported' | 'unsupported';

let cached: WebGLStatus | null = null;

export function detectWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
    const ok = Boolean(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return ok;
  } catch {
    return false;
  }
}

function snapshot(): WebGLStatus {
  if (!cached) {
    // Tests and diagnostics can force the fallback with ?nowebgl.
    const forced = new URLSearchParams(window.location.search).has('nowebgl');
    cached = !forced && detectWebGL2() ? 'supported' : 'unsupported';
  }
  return cached;
}

const noopSubscribe = () => () => {};

/** Detects WebGL 2 once per page load ('checking' during server rendering). */
export function useWebGLSupport(): WebGLStatus {
  return useSyncExternalStore(noopSubscribe, snapshot, () => 'checking');
}
