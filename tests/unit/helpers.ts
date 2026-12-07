import { DECK_PLANS } from '@/data/deck-plans/all';
import { YACHT_LIST, YACHTS } from '@/data/yachts';
import { compileYacht } from '@/engine/interiors/compile';
import type { CompiledYacht } from '@/engine/interiors/types';
import type { YachtSlug } from '@/types/yacht';

const cache = new Map<YachtSlug, CompiledYacht>();

export function compiled(slug: YachtSlug): CompiledYacht {
  let c = cache.get(slug);
  if (!c) {
    c = compileYacht(YACHTS[slug], DECK_PLANS[slug]);
    cache.set(slug, c);
  }
  return c;
}

export const SLUGS = YACHT_LIST.map((y) => y.slug);
