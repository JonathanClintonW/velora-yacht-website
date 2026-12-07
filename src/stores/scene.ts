'use client';
/**
 * Runtime handles shared between the 3D scene and the HTML interface for the
 * yacht currently on screen. Holds references only — never per-frame data.
 */
import { create } from 'zustand';
import type { CompiledYacht } from '@/engine/interiors/types';
import type { YachtBuild } from '@/engine/yachts/builder';

export interface SceneState {
  compiled: CompiledYacht | null;
  build: YachtBuild | null;
  progress: { stage: string; fraction: number } | null;
  contextLost: boolean;
  setCompiled: (c: CompiledYacht | null) => void;
  setBuild: (b: YachtBuild | null) => void;
  setProgress: (p: { stage: string; fraction: number } | null) => void;
  setContextLost: (lost: boolean) => void;
}

export const useScene = create<SceneState>()((set) => ({
  compiled: null,
  build: null,
  progress: null,
  contextLost: false,
  setCompiled: (compiled) => set({ compiled }),
  setBuild: (build) => set({ build }),
  setProgress: (progress) => set({ progress }),
  setContextLost: (contextLost) => set({ contextLost }),
}));
