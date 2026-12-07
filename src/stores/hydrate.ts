'use client';
import { useConfigurator } from './configurator';
import { useFavorites } from './favorites';
import { useSettings } from './settings';
import { useWalkthrough } from './walkthrough';

let hydrated = false;

/** Rehydrates persisted stores once on the client (after the first render). */
export function rehydrateStores(): void {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  void useSettings.persist.rehydrate();
  void useFavorites.persist.rehydrate();
  void useConfigurator.persist.rehydrate();
  void useWalkthrough.persist.rehydrate();
}
