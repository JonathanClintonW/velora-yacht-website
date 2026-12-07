'use client';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { isYachtSlug } from '@/data/yachts';
import type { YachtSlug } from '@/types/yacht';

/** Reads ?yacht= and updates it without a navigation (shareable URLs). */
export function useYachtParam(fallback: YachtSlug = 'g60'): [YachtSlug, (slug: YachtSlug, extra?: Record<string, string | null>) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const raw = params.get('yacht');
  const slug = isYachtSlug(raw) ? raw : fallback;
  const set = useCallback(
    (next: YachtSlug, extra: Record<string, string | null> = {}) => {
      const sp = new URLSearchParams(params.toString());
      sp.set('yacht', next);
      for (const [k, v] of Object.entries(extra)) {
        if (v === null) sp.delete(k);
        else sp.set(k, v);
      }
      router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
    },
    [params, router, pathname],
  );
  return [slug, set];
}
