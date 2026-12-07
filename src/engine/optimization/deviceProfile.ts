/**
 * Initial quality selection from observable device capabilities. The adaptive
 * frame monitor refines this choice from real frame times afterwards.
 */
import type { QualityTier } from './quality';

export interface DeviceSignals {
  webgl2: boolean;
  renderer: string;
  cores: number;
  memoryGb: number | null;
  touch: boolean;
  screenPixels: number;
  dpr: number;
  saveData: boolean;
  reducedMotion: boolean;
  maxTextureSize: number;
}

export interface DeviceAssessment {
  tier: QualityTier;
  recommendLite: boolean;
  reasons: string[];
}

const LOW_GPU = /(mali-[4t]|adreno \(tm\) [3-5]\d\d|powervr|intel\(r\) hd graphics [2-5]\d{3}|swiftshader|llvmpipe|software)/i;
const HIGH_GPU = /(rtx|radeon rx|radeon pro|geforce gtx 1[0-9]{3}|apple m[1-9]|apple gpu)/i;

export function assessDevice(s: DeviceSignals): DeviceAssessment {
  const reasons: string[] = [];
  if (!s.webgl2) return { tier: 'low', recommendLite: true, reasons: ['WebGL 2 is unavailable'] };
  let score = 2; // medium baseline
  if (HIGH_GPU.test(s.renderer)) {
    score += 1;
    reasons.push('capable GPU detected');
  }
  if (LOW_GPU.test(s.renderer)) {
    score -= 1;
    reasons.push('entry-level or software GPU');
  }
  if (s.cores >= 8) score += 0.5;
  if (s.cores <= 4) score -= 0.5;
  if (s.memoryGb !== null && s.memoryGb <= 4) {
    score -= 0.75;
    reasons.push('limited device memory');
  }
  if (s.touch && s.screenPixels * s.dpr * s.dpr > 3_000_000) {
    score -= 0.5;
    reasons.push('high-resolution mobile display');
  }
  if (s.maxTextureSize < 8192) score -= 0.5;
  if (s.saveData) {
    score -= 1;
    reasons.push('data saver enabled');
  }
  const tiers: QualityTier[] = ['low', 'low', 'medium', 'high', 'ultra'];
  const tier = tiers[Math.max(0, Math.min(4, Math.round(score)))]!;
  const recommendLite = s.saveData || /swiftshader|llvmpipe|software/i.test(s.renderer) || (s.memoryGb !== null && s.memoryGb < 2);
  if (reasons.length === 0) reasons.push('balanced default');
  return { tier, recommendLite, reasons };
}

/** Reads the signals in a browser. Creates and discards a tiny WebGL context. */
export function readDeviceSignals(): DeviceSignals {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  let renderer = '';
  let webgl2 = false;
  let maxTextureSize = 0;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (gl) {
      webgl2 = true;
      maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    webgl2 = false;
  }
  return {
    webgl2,
    renderer,
    cores: nav.hardwareConcurrency ?? 4,
    memoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    touch: matchMedia('(pointer: coarse)').matches,
    screenPixels: screen.width * screen.height,
    dpr: window.devicePixelRatio || 1,
    saveData: Boolean(nav.connection?.saveData),
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    maxTextureSize,
  };
}
