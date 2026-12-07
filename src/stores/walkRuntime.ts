'use client';
import { create } from 'zustand';
import type { WalkthroughController, TourState } from '@/engine/controls/walkthroughController';
import type { Interactable } from '@/engine/interiors/types';

/** Runtime handles for the walkthrough HUD (references, not per-frame data). */
interface WalkRuntimeState {
  controller: WalkthroughController | null;
  tour: TourState | null;
  /** Bumped when the tour object mutates so the HUD re-renders. */
  tourVersion: number;
  focus: Interactable | null;
  pointerLocked: boolean;
  setController: (c: WalkthroughController | null) => void;
  setTour: (t: TourState | null) => void;
  setFocus: (f: Interactable | null) => void;
  setPointerLocked: (v: boolean) => void;
}

export const useWalkRuntime = create<WalkRuntimeState>()((set) => ({
  controller: null,
  tour: null,
  tourVersion: 0,
  focus: null,
  pointerLocked: false,
  setController: (controller) => set({ controller }),
  setTour: (tour) => set((s) => ({ tour, tourVersion: s.tourVersion + 1 })),
  setFocus: (focus) => set((s) => (s.focus?.id === focus?.id ? s : { focus })),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
}));
