/**
 * Deck-plan registry.
 *
 * Server components import `DECK_PLANS` synchronously (all plans are bundled
 * into the static HTML build, not shipped to the browser). Client components
 * should use `loadDeckPlan(slug)` so that only the selected yacht's spatial
 * data is downloaded.
 */
import type { DeckPlanData } from '@/types/spatial';
import type { YachtSlug } from '@/types/yacht';

export const DECK_PLAN_LOADERS: Record<YachtSlug, () => Promise<DeckPlanData>> = {
  s18: () => import('./s18').then((m) => m.s18Plan),
  c24: () => import('./c24').then((m) => m.c24Plan),
  m32: () => import('./m32').then((m) => m.m32Plan),
  e42: () => import('./e42').then((m) => m.e42Plan),
  g60: () => import('./g60').then((m) => m.g60Plan),
  x85: () => import('./x85').then((m) => m.x85Plan),
};

const cache = new Map<YachtSlug, Promise<DeckPlanData>>();

export function loadDeckPlan(slug: YachtSlug): Promise<DeckPlanData> {
  let pending = cache.get(slug);
  if (!pending) {
    pending = DECK_PLAN_LOADERS[slug]();
    cache.set(slug, pending);
  }
  return pending;
}
