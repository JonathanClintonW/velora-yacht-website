/**
 * Yacht registry. Definitions are small (specs, hull parameters, marketing
 * copy) and safe to import on every page. Heavier spatial deck plans live in
 * src/data/deck-plans and are loaded per yacht on demand.
 */
import { YACHT_SLUGS, type YachtDefinition, type YachtSlug } from '@/types/yacht';
import { c24 } from './c24';
import { e42 } from './e42';
import { g60 } from './g60';
import { m32 } from './m32';
import { s18 } from './s18';
import { x85 } from './x85';

export const YACHTS: Record<YachtSlug, YachtDefinition> = { s18, c24, m32, e42, g60, x85 };

export const YACHT_LIST: YachtDefinition[] = YACHT_SLUGS.map((slug) => YACHTS[slug]);

export function isYachtSlug(value: unknown): value is YachtSlug {
  return typeof value === 'string' && (YACHT_SLUGS as readonly string[]).includes(value);
}

export function getYacht(slug: string): YachtDefinition | undefined {
  return isYachtSlug(slug) ? YACHTS[slug] : undefined;
}
