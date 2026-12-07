/**
 * Lazily loads and compiles a yacht's spatial model on the client. Only the
 * selected yacht's deck-plan module is downloaded.
 */
import { loadDeckPlan } from '@/data/deck-plans';
import { YACHTS } from '@/data/yachts';
import type { YachtSlug } from '@/types/yacht';
import { compileYacht } from '../interiors/compile';
import type { CompiledYacht } from '../interiors/types';

const cache = new Map<string, Promise<CompiledYacht>>();

export function loadCompiledYacht(slug: YachtSlug, lite = false): Promise<CompiledYacht> {
  const key = `${slug}:${lite ? 'lite' : 'full'}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = loadDeckPlan(slug).then((plan) => compileYacht(YACHTS[slug], plan, { lite }));
    cache.set(key, pending);
  }
  return pending;
}
