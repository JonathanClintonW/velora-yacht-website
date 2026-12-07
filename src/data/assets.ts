/**
 * Typed access to the generated asset manifest (scripts/build-assets.mjs).
 * Photographic skies, real-world terrain, PBR textures and furniture models are
 * stored locally under public/assets and described here.
 */
import manifest from './assets-manifest.json';
import { withBasePath } from './gallery';

export interface SkyAsset {
  source: string;
  title: string;
  authors: string[];
  url: string;
  license: string;
  scale: number;
  /** Unit vector toward the sun (or moon) in the source sky. */
  sunDir: [number, number, number];
  sunColor: [number, number, number];
  sunLuminance: number;
  sunSolidAngle: number;
  zenith: [number, number, number];
  horizon: [number, number, number];
  irradiance: [number, number, number];
}

export interface TerrainAsset {
  name: string;
  anchor: [number, number];
  /** Edge length of the square in metres. */
  size: number;
  /** Edge length of the high-resolution near field around the anchorage. */
  nearSize: number;
  /** Height samples per side. */
  grid: number;
  maxHeight: number;
  anchorDepth: number;
}

export interface TextureSetAsset {
  source: string;
  title: string;
  authors: string[];
  url: string;
  license: string;
  /** Metres covered by one texture repeat. */
  scale: number;
  /** Mean of the roughness map (keeps option roughness values calibrated). */
  roughnessMean: number;
  maps: { albedo?: string; normal?: string; roughness?: string };
}

export interface ModelAsset {
  source: string;
  title: string;
  authors: string[];
  url: string;
  license: string;
  file: string;
  /** Bounding box size in metres (x, y, z); the model's front faces +z. */
  size: [number, number, number];
  /** Bounding box minimum corner. */
  min: [number, number, number];
  triangles: number;
  bytes: number;
}

interface Manifest {
  skies?: Record<string, SkyAsset>;
  terrain?: Record<string, TerrainAsset>;
  textures?: Record<string, TextureSetAsset>;
  models?: Record<string, ModelAsset>;
}

const data = manifest as unknown as Manifest;

export const skyAsset = (id: string): SkyAsset | undefined => data.skies?.[id];
export const terrainAsset = (id: string): TerrainAsset | undefined => data.terrain?.[id];
export const textureAsset = (id: string): TextureSetAsset | undefined => data.textures?.[id];
export const modelAsset = (id: string): ModelAsset | undefined => data.models?.[id];
export const allModels = (): Record<string, ModelAsset> => data.models ?? {};
export const allSkies = (): Record<string, SkyAsset> => data.skies ?? {};
export const allTextures = (): Record<string, TextureSetAsset> => data.textures ?? {};
export const allTerrain = (): Record<string, TerrainAsset> => data.terrain ?? {};

export const assetUrl = (path: string): string => withBasePath(`/assets/${path}`);
