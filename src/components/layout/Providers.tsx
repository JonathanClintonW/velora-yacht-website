'use client';
import { useEffect, type ReactNode } from 'react';
import { rehydrateStores } from '@/stores/hydrate';

/** Client-side bootstrapping shared by every page (persisted state). */
export default function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    rehydrateStores();
  }, []);
  return <>{children}</>;
}
