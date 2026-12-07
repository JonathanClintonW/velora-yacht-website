/**
 * Graphics quality tiers. Every renderer subsystem reads its budget from here,
 * so switching tiers changes render resolution, shadows, reflections, water,
 * textures, geometry detail, post-processing, particles and draw distance.
 */
export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';
export type QualityPreference = QualityTier | 'auto';

export const QUALITY_TIERS: readonly QualityTier[] = ['low', 'medium', 'high', 'ultra'];

export interface QualitySettings {
  tier: QualityTier;
  label: string;
  /** Device-pixel-ratio range (clamped to the device's DPR). */
  dpr: [number, number];
  shadows: boolean;
  shadowMapSize: number;
  /** 'none' = analytic sky only, 'env' = environment map, 'planar' = live planar reflection. */
  reflections: 'none' | 'env' | 'planar';
  envMapSize: number;
  waterSegments: number;
  waveCount: number;
  textureSize: number;
  /** Curve and lathe segment multiplier (geometry detail). */
  geometryDetail: number;
  hullStations: number;
  hullSections: number;
  postprocessing: 'off' | 'basic' | 'full';
  /**
   * Screen-space ambient occlusion (N8AO), always at half resolution with
   * depth-aware upsampling: 'fast' takes 6 samples per pixel, 'fine' 12.
   */
  ambientOcclusion: 'off' | 'fast' | 'fine';
  antialias: boolean;
  particleDensity: number;
  drawDistance: number;
  /** Interior point lights active at once. */
  interiorLights: number;
  decorativeFurniture: boolean;
}

export const QUALITY: Record<QualityTier, QualitySettings> = {
  low: {
    tier: 'low',
    label: 'Low',
    dpr: [0.7, 1],
    shadows: false,
    shadowMapSize: 512,
    reflections: 'none',
    envMapSize: 64,
    waterSegments: 72,
    waveCount: 4,
    textureSize: 256,
    geometryDetail: 0.5,
    hullStations: 56,
    hullSections: 16,
    postprocessing: 'off',
    ambientOcclusion: 'off',
    antialias: false,
    particleDensity: 0.25,
    drawDistance: 900,
    interiorLights: 1,
    decorativeFurniture: false,
  },
  medium: {
    tier: 'medium',
    label: 'Medium',
    dpr: [1, 1.25],
    shadows: true,
    shadowMapSize: 1024,
    reflections: 'env',
    envMapSize: 128,
    waterSegments: 128,
    waveCount: 6,
    textureSize: 512,
    geometryDetail: 0.75,
    hullStations: 96,
    hullSections: 22,
    postprocessing: 'basic',
    ambientOcclusion: 'off',
    antialias: true,
    particleDensity: 0.5,
    drawDistance: 1800,
    interiorLights: 2,
    decorativeFurniture: true,
  },
  high: {
    tier: 'high',
    label: 'High',
    dpr: [1, 1.6],
    shadows: true,
    shadowMapSize: 2048,
    reflections: 'env',
    envMapSize: 256,
    waterSegments: 192,
    waveCount: 9,
    textureSize: 1024,
    geometryDetail: 1,
    hullStations: 140,
    hullSections: 30,
    postprocessing: 'full',
    ambientOcclusion: 'fast',
    antialias: true,
    particleDensity: 1,
    drawDistance: 3200,
    interiorLights: 4,
    decorativeFurniture: true,
  },
  ultra: {
    tier: 'ultra',
    label: 'Ultra',
    dpr: [1, 2],
    shadows: true,
    shadowMapSize: 4096,
    reflections: 'planar',
    envMapSize: 512,
    waterSegments: 256,
    waveCount: 12,
    textureSize: 2048,
    geometryDetail: 1.25,
    hullStations: 180,
    hullSections: 36,
    postprocessing: 'full',
    ambientOcclusion: 'fine',
    antialias: true,
    particleDensity: 1.5,
    drawDistance: 5000,
    interiorLights: 6,
    decorativeFurniture: true,
  },
};

export function tierIndex(tier: QualityTier): number {
  return QUALITY_TIERS.indexOf(tier);
}

export function stepTier(tier: QualityTier, delta: number): QualityTier {
  const i = Math.max(0, Math.min(QUALITY_TIERS.length - 1, tierIndex(tier) + delta));
  return QUALITY_TIERS[i]!;
}
