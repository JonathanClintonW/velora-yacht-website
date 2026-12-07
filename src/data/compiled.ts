/**
 * Server/build-time access to compiled yachts and deck-plan models.
 * Import only from server components (it bundles every deck plan).
 */
import { compileYacht } from '@/engine/interiors/compile';
import { buildPlanModel, type PlanModel } from '@/engine/interiors/deckPlan';
import type { CompiledYacht } from '@/engine/interiors/types';
import type { YachtSlug } from '@/types/yacht';
import { DECK_PLANS } from './deck-plans/all';
import { YACHTS } from './yachts';

const compiled = new Map<YachtSlug, CompiledYacht>();
const plans = new Map<YachtSlug, PlanModel>();

export function getCompiled(slug: YachtSlug): CompiledYacht {
  let c = compiled.get(slug);
  if (!c) {
    c = compileYacht(YACHTS[slug], DECK_PLANS[slug]);
    compiled.set(slug, c);
  }
  return c;
}

export function getPlanModel(slug: YachtSlug): PlanModel {
  let p = plans.get(slug);
  if (!p) {
    p = buildPlanModel(getCompiled(slug));
    plans.set(slug, p);
  }
  return p;
}
