/**
 * Synchronous access to every deck plan. Import only from server components,
 * build-time code and tests — never from client components.
 */
import type { DeckPlanData } from '@/types/spatial';
import type { YachtSlug } from '@/types/yacht';
import { c24Plan } from './c24';
import { e42Plan } from './e42';
import { g60Plan } from './g60';
import { m32Plan } from './m32';
import { s18Plan } from './s18';
import { x85Plan } from './x85';

export const DECK_PLANS: Record<YachtSlug, DeckPlanData> = {
  s18: s18Plan,
  c24: c24Plan,
  m32: m32Plan,
  e42: e42Plan,
  g60: g60Plan,
  x85: x85Plan,
};
