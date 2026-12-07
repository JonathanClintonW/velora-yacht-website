'use client';
import { QUALITY, type QualitySettings } from '@/engine/optimization/quality';
import { useSettings } from '@/stores/settings';

/** Active graphics settings (manual choice, or the auto-governed tier). */
export function useQuality(): QualitySettings {
  const pref = useSettings((s) => s.quality);
  const active = useSettings((s) => s.activeTier);
  return QUALITY[pref === 'auto' ? active : pref];
}
