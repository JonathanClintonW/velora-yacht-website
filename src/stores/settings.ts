'use client';
/**
 * Visitor preferences (persisted locally). Persisted stores skip automatic
 * hydration and are rehydrated after mount to avoid hydration mismatches.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { QualityPreference, QualityTier } from '@/engine/optimization/quality';

export type ExperienceMode = 'full' | 'lite';
export type MotionPreference = 'system' | 'reduce' | 'full';

export interface SettingsState {
  /** null until the visitor (or device assessment) chooses. */
  experience: ExperienceMode | null;
  quality: QualityPreference;
  /** Tier actually in use (auto mode adjusts it from frame times). */
  activeTier: QualityTier;
  audio: boolean;
  motion: MotionPreference;
  stableDeck: boolean;
  lookSensitivity: number;
  invertY: boolean;
  captions: boolean;
  showStats: boolean;
  setExperience: (mode: ExperienceMode) => void;
  setQuality: (q: QualityPreference) => void;
  setActiveTier: (t: QualityTier) => void;
  setAudio: (on: boolean) => void;
  setMotion: (m: MotionPreference) => void;
  setStableDeck: (on: boolean) => void;
  setLookSensitivity: (v: number) => void;
  setInvertY: (on: boolean) => void;
  setCaptions: (on: boolean) => void;
  setShowStats: (on: boolean) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      experience: null,
      quality: 'auto',
      activeTier: 'medium',
      audio: false,
      motion: 'system',
      stableDeck: true,
      lookSensitivity: 1,
      invertY: false,
      captions: true,
      showStats: false,
      setExperience: (experience) => set({ experience }),
      setQuality: (quality) => set(quality === 'auto' ? { quality } : { quality, activeTier: quality }),
      setActiveTier: (activeTier) => set({ activeTier }),
      setAudio: (audio) => set({ audio }),
      setMotion: (motion) => set({ motion }),
      setStableDeck: (stableDeck) => set({ stableDeck }),
      setLookSensitivity: (lookSensitivity) => set({ lookSensitivity: Math.min(2.5, Math.max(0.3, lookSensitivity)) }),
      setInvertY: (invertY) => set({ invertY }),
      setCaptions: (captions) => set({ captions }),
      setShowStats: (showStats) => set({ showStats }),
    }),
    {
      name: 'velora:settings',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      // Audio always starts muted: never persist an "on" state across visits.
      partialize: (s) => ({
        experience: s.experience,
        quality: s.quality,
        activeTier: s.activeTier,
        motion: s.motion,
        stableDeck: s.stableDeck,
        lookSensitivity: s.lookSensitivity,
        invertY: s.invertY,
        captions: s.captions,
        showStats: s.showStats,
      }),
    },
  ),
);
