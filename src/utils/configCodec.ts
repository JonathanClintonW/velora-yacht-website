/**
 * Compact, versioned encoding of yacht configurations for shareable URLs.
 *   v1.<one base-36 character per material slot>
 * Unknown or out-of-range values fall back to the provided defaults, so old or
 * tampered links always decode to a valid configuration.
 */
import { MATERIAL_SLOTS, SLOT_MAP, sanitizeYachtName, type MaterialConfig, type YachtConfiguration } from '@/engine/materials/palette';

const VERSION = 'v1';

export function encodeMaterials(materials: MaterialConfig): string {
  const chars = MATERIAL_SLOTS.map((slot) => {
    const index = SLOT_MAP[slot].options.findIndex((o) => o.id === materials[slot]);
    return Math.max(0, index).toString(36);
  });
  return `${VERSION}.${chars.join('')}`;
}

export function decodeMaterials(code: string | null | undefined, fallback: MaterialConfig): MaterialConfig {
  const result: MaterialConfig = { ...fallback };
  if (!code) return result;
  const [version, payload] = code.split('.');
  if (version !== VERSION || !payload) return result;
  MATERIAL_SLOTS.forEach((slot, i) => {
    const ch = payload[i];
    if (!ch) return;
    const index = parseInt(ch, 36);
    const option = SLOT_MAP[slot].options[index];
    if (Number.isFinite(index) && option) result[slot] = option.id;
  });
  return result;
}

export function configurationToSearch(slug: string, config: YachtConfiguration): string {
  const params = new URLSearchParams();
  params.set('yacht', slug);
  params.set('c', encodeMaterials(config.materials));
  if (config.name) params.set('n', config.name);
  return params.toString();
}

export function configurationFromSearch(search: URLSearchParams, fallback: YachtConfiguration): YachtConfiguration {
  return {
    materials: decodeMaterials(search.get('c'), fallback.materials),
    name: sanitizeYachtName(search.get('n') ?? fallback.name),
  };
}
