'use client';
import { useSyncExternalStore } from 'react';

/**
 * The current `location.search`, without suspending.
 *
 * `useSearchParams()` makes a component client-only in a static export: the
 * pre-rendered HTML contains only the Suspense fallback and the real content
 * pops in after hydration, shifting the layout. This hook renders with an
 * empty query on the server and during hydration, then updates once with the
 * real one, so components stay in the static HTML and adapt to the URL.
 */
const subscribe = (onChange: () => void) => {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
};

export function useLocationSearch(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => '',
  );
}
