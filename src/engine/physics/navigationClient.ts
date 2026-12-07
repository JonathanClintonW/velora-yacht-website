/**
 * Main-thread facade for the navigation worker, with a synchronous fallback
 * when workers are unavailable.
 */
import type { YachtSlug } from '@/types/yacht';
import type { CompiledYacht } from '../interiors/types';
import { buildNavGraph, findPath, type NavGraph, type NavPoint } from './navigation';

export class NavigationClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, (path: NavPoint[] | null) => void>();
  private fallbackGraph: NavGraph | null = null;

  constructor(
    private readonly slug: YachtSlug,
    private readonly compiled: CompiledYacht,
  ) {
    if (typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./navigation.worker.ts', import.meta.url), { type: 'module', name: 'velora-navigation' });
        this.worker.onmessage = (e: MessageEvent<{ id: number; path: NavPoint[] | null }>) => {
          const resolve = this.pending.get(e.data.id);
          this.pending.delete(e.data.id);
          resolve?.(e.data.path);
        };
        this.worker.onerror = () => {
          this.worker?.terminate();
          this.worker = null;
          for (const [, resolve] of this.pending) resolve(null);
          this.pending.clear();
        };
        // Build the graph in the background immediately.
        this.worker.postMessage({ id: 0, slug, warm: true });
      } catch {
        this.worker = null;
      }
    }
  }

  path(from: NavPoint, to: NavPoint): Promise<NavPoint[] | null> {
    if (this.worker) {
      const id = this.nextId++;
      return new Promise((resolve) => {
        this.pending.set(id, resolve);
        this.worker!.postMessage({ id, slug: this.slug, from, to });
      });
    }
    this.fallbackGraph ??= buildNavGraph(this.compiled);
    return Promise.resolve(findPath(this.fallbackGraph, from, to));
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
  }
}
