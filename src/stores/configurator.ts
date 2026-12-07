'use client';
/**
 * Yacht configurator state with undo/redo history, local saving and
 * share-URL support. Material changes are applied to shared materials in place
 * by the 3D layer; geometry is never regenerated for customisation.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { getCollection } from '@/engine/materials/collections';
import { sanitizeYachtName, type MaterialConfig, type MaterialSlot, type YachtConfiguration } from '@/engine/materials/palette';
import { YACHTS } from '@/data/yachts';
import type { YachtSlug } from '@/types/yacht';

export interface SavedConfiguration {
  id: string;
  slug: YachtSlug;
  label: string;
  createdAt: number;
  config: YachtConfiguration;
  /** Small JPEG data URL preview (optional). */
  thumbnail?: string;
}

const HISTORY_LIMIT = 60;
const SAVED_LIMIT = 24;

export function defaultConfiguration(slug: YachtSlug): YachtConfiguration {
  return { materials: { ...getCollection(YACHTS[slug].defaultCollection).materials }, name: '' };
}

interface ConfiguratorState {
  slug: YachtSlug;
  current: YachtConfiguration;
  past: YachtConfiguration[];
  future: YachtConfiguration[];
  collectionId: string | null;
  saved: SavedConfiguration[];
  /** Per-yacht working configurations so switching yachts keeps each design. */
  drafts: Partial<Record<YachtSlug, YachtConfiguration>>;
  load: (slug: YachtSlug, config?: YachtConfiguration) => void;
  setMaterial: (slot: MaterialSlot, optionId: string) => void;
  setName: (name: string) => void;
  applyCollection: (id: string) => void;
  reset: () => void;
  undo: () => void;
  redo: () => void;
  save: (label: string, thumbnail?: string) => SavedConfiguration;
  removeSaved: (id: string) => void;
}

function commit(state: ConfiguratorState, next: YachtConfiguration, collectionId: string | null = null): Partial<ConfiguratorState> {
  if (JSON.stringify(next) === JSON.stringify(state.current)) return {};
  return {
    current: next,
    past: [...state.past, state.current].slice(-HISTORY_LIMIT),
    future: [],
    collectionId,
    drafts: { ...state.drafts, [state.slug]: next },
  };
}

export const useConfigurator = create<ConfiguratorState>()(
  persist(
    (set, get) => ({
      slug: 'g60',
      current: defaultConfiguration('g60'),
      past: [],
      future: [],
      collectionId: YACHTS.g60.defaultCollection,
      saved: [],
      drafts: {},
      load: (slug, config) =>
        set((s) => ({
          slug,
          current: config ?? s.drafts[slug] ?? defaultConfiguration(slug),
          past: [],
          future: [],
          collectionId: config ? null : s.drafts[slug] ? null : YACHTS[slug].defaultCollection,
        })),
      setMaterial: (slot, optionId) =>
        set((s) => commit(s, { ...s.current, materials: { ...s.current.materials, [slot]: optionId } as MaterialConfig })),
      setName: (name) => set((s) => commit(s, { ...s.current, name: sanitizeYachtName(name) }, s.collectionId)),
      applyCollection: (id) => set((s) => commit(s, { ...s.current, materials: { ...getCollection(id).materials } }, id)),
      reset: () => set((s) => commit(s, defaultConfiguration(s.slug), YACHTS[s.slug].defaultCollection)),
      undo: () =>
        set((s) => {
          const prev = s.past[s.past.length - 1];
          if (!prev) return {};
          return { current: prev, past: s.past.slice(0, -1), future: [s.current, ...s.future], collectionId: null, drafts: { ...s.drafts, [s.slug]: prev } };
        }),
      redo: () =>
        set((s) => {
          const next = s.future[0];
          if (!next) return {};
          return { current: next, past: [...s.past, s.current], future: s.future.slice(1), collectionId: null, drafts: { ...s.drafts, [s.slug]: next } };
        }),
      save: (label, thumbnail) => {
        const s = get();
        const entry: SavedConfiguration = {
          id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          slug: s.slug,
          label: label.trim().slice(0, 60) || `${YACHTS[s.slug].name} design`,
          createdAt: Date.now(),
          config: s.current,
          thumbnail,
        };
        set({ saved: [entry, ...s.saved].slice(0, SAVED_LIMIT) });
        return entry;
      },
      removeSaved: (id) => set((s) => ({ saved: s.saved.filter((x) => x.id !== id) })),
    }),
    {
      name: 'velora:configurator',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => ({ saved: s.saved, drafts: s.drafts }),
    },
  ),
);
