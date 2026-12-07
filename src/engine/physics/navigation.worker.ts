/// <reference lib="webworker" />
/**
 * Builds the navigation graph and answers path queries off the main thread.
 * The worker compiles the yacht itself from the shared data (deterministic),
 * so no large structures need to be transferred.
 */
import { DECK_PLAN_LOADERS } from '@/data/deck-plans';
import { YACHTS } from '@/data/yachts';
import type { YachtSlug } from '@/types/yacht';
import { compileYacht } from '../interiors/compile';
import { buildNavGraph, findPath, type NavGraph, type NavPoint } from './navigation';

const scope = self as unknown as DedicatedWorkerGlobalScope;
const graphs = new Map<string, Promise<NavGraph>>();

function graphFor(slug: YachtSlug): Promise<NavGraph> {
  let g = graphs.get(slug);
  if (!g) {
    g = DECK_PLAN_LOADERS[slug]().then((plan) => buildNavGraph(compileYacht(YACHTS[slug], plan, { lite: true })));
    graphs.set(slug, g);
  }
  return g;
}

scope.onmessage = async (event: MessageEvent<{ id: number; slug: YachtSlug; from?: NavPoint; to?: NavPoint; warm?: boolean }>) => {
  const { id, slug, from, to, warm } = event.data;
  try {
    const graph = await graphFor(slug);
    if (warm || !from || !to) {
      scope.postMessage({ id, path: null, ready: true });
      return;
    }
    scope.postMessage({ id, path: findPath(graph, from, to) });
  } catch (error) {
    scope.postMessage({ id, path: null, error: String(error) });
  }
};
