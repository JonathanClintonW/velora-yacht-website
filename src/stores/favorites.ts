'use client';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { YachtSlug } from '@/types/yacht';

interface FavoritesState {
  slugs: YachtSlug[];
  toggle: (slug: YachtSlug) => void;
  has: (slug: YachtSlug) => boolean;
  clear: () => void;
}

export const useFavorites = create<FavoritesState>()(
  persist(
    (set, get) => ({
      slugs: [],
      toggle: (slug) => set((s) => ({ slugs: s.slugs.includes(slug) ? s.slugs.filter((x) => x !== slug) : [...s.slugs, slug] })),
      has: (slug) => get().slugs.includes(slug),
      clear: () => set({ slugs: [] }),
    }),
    { name: 'velora:favorites', version: 1, storage: createJSONStorage(() => localStorage), skipHydration: true },
  ),
);
