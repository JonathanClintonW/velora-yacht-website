'use client';
/**
 * State of onboard systems for the yacht currently on screen. The 3D scene
 * subscribes transiently (no React re-render per frame) and animates toward
 * these targets. All systems are simulations and control nothing real.
 */
import { create } from 'zustand';

export interface InteractionState {
  /** id → open/on for doors, screens, tables, openings, pools, jacuzzis, loungers, consoles. */
  toggles: Record<string, boolean>;
  /** roomId → lights on (default on). */
  lightsOff: Record<string, boolean>;
  /** roomId → curtains closed. */
  curtains: Record<string, boolean>;
  night: boolean;
  ambient: number;
  /** Interactable currently in focus (walkthrough prompt). */
  focus: string | null;
  /** Console being inspected (simulated readout overlay). */
  inspecting: string | null;
  toggle: (id: string, value?: boolean) => void;
  toggleLights: (roomId: string) => void;
  toggleCurtains: (roomId: string) => void;
  setNight: (on: boolean) => void;
  setAmbient: (v: number) => void;
  setFocus: (id: string | null) => void;
  setInspecting: (id: string | null) => void;
  reset: () => void;
}

const initial = { toggles: {}, lightsOff: {}, curtains: {}, night: false, ambient: 1, focus: null, inspecting: null };

export const useInteractions = create<InteractionState>()((set) => ({
  ...initial,
  toggle: (id, value) => set((s) => ({ toggles: { ...s.toggles, [id]: value ?? !s.toggles[id] } })),
  toggleLights: (roomId) => set((s) => ({ lightsOff: { ...s.lightsOff, [roomId]: !s.lightsOff[roomId] } })),
  toggleCurtains: (roomId) => set((s) => ({ curtains: { ...s.curtains, [roomId]: !s.curtains[roomId] } })),
  setNight: (night) => set({ night }),
  setAmbient: (ambient) => set({ ambient: Math.min(1.5, Math.max(0, ambient)) }),
  setFocus: (focus) => set((s) => (s.focus === focus ? s : { focus })),
  setInspecting: (inspecting) => set({ inspecting }),
  reset: () => set(initial),
}));
