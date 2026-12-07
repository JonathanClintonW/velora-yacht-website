'use client';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type WalkMode = 'explore' | 'tour';

interface WalkthroughState {
  deckId: string | null;
  roomId: string | null;
  mode: WalkMode;
  /** slug → visited room ids (persisted for progress tracking). */
  visited: Record<string, string[]>;
  /** slug → last known position for the deck-plan "you were here" marker. */
  lastPosition: Record<string, { deckId: string; x: number; z: number; yaw: number }>;
  setLocation: (slug: string, deckId: string, roomId: string | null) => void;
  setMode: (mode: WalkMode) => void;
  savePosition: (slug: string, pos: { deckId: string; x: number; z: number; yaw: number }) => void;
  resetProgress: (slug: string) => void;
}

export const useWalkthrough = create<WalkthroughState>()(
  persist(
    (set) => ({
      deckId: null,
      roomId: null,
      mode: 'explore',
      visited: {},
      lastPosition: {},
      setLocation: (slug, deckId, roomId) =>
        set((s) => {
          const list = s.visited[slug] ?? [];
          const visited = roomId && !list.includes(roomId) ? { ...s.visited, [slug]: [...list, roomId] } : s.visited;
          if (s.deckId === deckId && s.roomId === roomId && visited === s.visited) return s;
          return { deckId, roomId, visited };
        }),
      setMode: (mode) => set({ mode }),
      savePosition: (slug, pos) => set((s) => ({ lastPosition: { ...s.lastPosition, [slug]: pos } })),
      resetProgress: (slug) => set((s) => ({ visited: { ...s.visited, [slug]: [] } })),
    }),
    {
      name: 'velora:walkthrough',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => ({ visited: s.visited, lastPosition: s.lastPosition }),
    },
  ),
);
