/**
 * Image gallery manifest. Renders are produced by `npm run capture:gallery`
 * (Playwright drives the photo studio and saves optimised WebP files to
 * public/assets/gallery). When no renders exist the site falls back to
 * data-derived SVG elevations, so the gallery is always optional.
 */
import manifest from './gallery-manifest.json';
import type { YachtSlug } from '@/types/yacht';

export interface GalleryImage {
  /** Shot id: hero, aerial, stern, bow, or the room id for interiors. */
  id: string;
  kind: 'exterior' | 'interior';
  src: string;
  srcSmall: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
}

const data = manifest as Partial<Record<YachtSlug, GalleryImage[]>>;

export function galleryFor(slug: YachtSlug): GalleryImage[] {
  return data[slug] ?? [];
}

/** One shot by id (e.g. 'hero', 'aerial'), or the first exterior / interior of a kind. */
export function galleryShot(slug: YachtSlug, which: string): GalleryImage | undefined {
  const all = galleryFor(slug);
  return all.find((g) => g.id === which) ?? all.find((g) => g.kind === which);
}

export function withBasePath(src: string): string {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  return `${base}${src}`;
}
