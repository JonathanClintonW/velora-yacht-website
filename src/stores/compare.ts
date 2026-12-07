'use client';
import { create } from 'zustand';
import type { YachtSlug } from '@/types/yacht';

export const COMPARE_LIMIT = 3;

interface CompareState {
  selection: YachtSlug[];
  toggle: (slug: YachtSlug) => void;
  set: (slugs: YachtSlug[]) => void;
}

export const useCompare = create<CompareState>()((set) => ({
  selection: [],
  toggle: (slug) =>
    set((s) => {
      if (s.selection.includes(slug)) return { selection: s.selection.filter((x) => x !== slug) };
      if (s.selection.length >= COMPARE_LIMIT) return { selection: [...s.selection.slice(1), slug] };
      return { selection: [...s.selection, slug] };
    }),
  set: (selection) => set({ selection: selection.slice(0, COMPARE_LIMIT) }),
}));
