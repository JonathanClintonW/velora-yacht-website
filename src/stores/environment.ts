'use client';
import { create } from 'zustand';
import { DEFAULT_ENVIRONMENT, getLocation, type EnvironmentSettings, type LocationId, type TimeOfDayId } from '@/engine/environment/presets';

export interface EnvironmentState extends EnvironmentSettings {
  setTime: (time: TimeOfDayId) => void;
  setLocation: (location: LocationId, applyDefaults?: boolean) => void;
  set: (patch: Partial<EnvironmentSettings>) => void;
  reset: () => void;
}

export const useEnvironment = create<EnvironmentState>()((set) => ({
  ...DEFAULT_ENVIRONMENT,
  setTime: (time) => set({ time }),
  setLocation: (location, applyDefaults = true) => {
    const preset = getLocation(location);
    set(applyDefaults ? { location, waves: preset.waveIntensity, wind: preset.wind } : { location });
  },
  set: (patch) => set(patch),
  reset: () => set(DEFAULT_ENVIRONMENT),
}));
