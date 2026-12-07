'use client';
import { useSyncExternalStore } from 'react';
import { useSettings } from '@/stores/settings';

const query = '(prefers-reduced-motion: reduce)';

function subscribe(cb: () => void) {
  const mq = window.matchMedia(query);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

/** True when motion should be reduced (system preference or site setting). */
export function useReducedMotion(): boolean {
  const system = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
  const pref = useSettings((s) => s.motion);
  return pref === 'reduce' || (pref === 'system' && system);
}
