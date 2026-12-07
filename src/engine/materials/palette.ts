/**
 * Configurable material options. Pure data shared by the configurator UI,
 * server-rendered swatches, share URLs and the 3D material library.
 */

export type ExteriorSlot =
  | 'hullColor'
  | 'hullFinish'
  | 'superstructure'
  | 'windowTint'
  | 'deck'
  | 'railing'
  | 'exteriorUpholstery';

export type InteriorSlot =
  | 'flooring'
  | 'wood'
  | 'walls'
  | 'furniture'
  | 'marble'
  | 'upholstery'
  | 'ambient'
  | 'decor';

export type MaterialSlot = ExteriorSlot | InteriorSlot;

export type TextureKind = 'deck-planks' | 'floor-planks' | 'marble' | 'carpet' | 'fabric' | 'leather' | 'stone' | 'grain' | 'none';

export interface MaterialOption {
  id: string;
  label: string;
  /** CSS colour used for swatches. */
  swatch: string;
  /** Linear-workflow base colour as sRGB hex. */
  color: string;
  roughness: number;
  metalness: number;
  clearcoat?: number;
  /** Optional secondary colour (marble veins, caulking...). */
  accent?: string;
  texture?: TextureKind;
  /** Extra numeric parameters (opacity for glass, emissive intensity for lights...). */
  opacity?: number;
  intensity?: number;
  description?: string;
}

export interface SlotDefinition {
  slot: MaterialSlot;
  label: string;
  group: 'exterior' | 'interior';
  options: MaterialOption[];
}

export const SLOT_DEFINITIONS: SlotDefinition[] = [
  {
    slot: 'hullColor',
    label: 'Hull colour',
    group: 'exterior',
    options: [
      { id: 'velora-navy', label: 'VELORA Navy', swatch: '#0f2236', color: '#0f2236', roughness: 0.2, metalness: 0 },
      { id: 'arctic-white', label: 'Arctic White', swatch: '#f1f1ec', color: '#f1f1ec', roughness: 0.2, metalness: 0 },
      { id: 'graphite', label: 'Graphite', swatch: '#3b4046', color: '#3b4046', roughness: 0.2, metalness: 0 },
      { id: 'champagne', label: 'Champagne', swatch: '#c6b083', color: '#c6b083', roughness: 0.2, metalness: 0 },
      { id: 'sea-mist', label: 'Sea Mist', swatch: '#86a7a3', color: '#86a7a3', roughness: 0.2, metalness: 0 },
      { id: 'midnight', label: 'Midnight Black', swatch: '#0c0e11', color: '#0c0e11', roughness: 0.2, metalness: 0 },
      { id: 'storm-grey', label: 'Storm Grey', swatch: '#6c747c', color: '#6c747c', roughness: 0.2, metalness: 0 },
      { id: 'bordeaux', label: 'Bordeaux', swatch: '#4b1e26', color: '#4b1e26', roughness: 0.2, metalness: 0 },
    ],
  },
  {
    slot: 'hullFinish',
    label: 'Hull finish',
    group: 'exterior',
    options: [
      { id: 'gloss', label: 'High gloss', swatch: '#3a4a5c', color: '#ffffff', roughness: 0.14, metalness: 0, clearcoat: 1 },
      { id: 'metallic', label: 'Metallic flake', swatch: '#6f7f90', color: '#ffffff', roughness: 0.28, metalness: 0.55, clearcoat: 1 },
      { id: 'satin', label: 'Satin', swatch: '#53606c', color: '#ffffff', roughness: 0.42, metalness: 0.05, clearcoat: 0.35 },
      { id: 'matte', label: 'Matte', swatch: '#4a5157', color: '#ffffff', roughness: 0.78, metalness: 0, clearcoat: 0 },
      { id: 'pearl', label: 'Pearlescent', swatch: '#cfd3d6', color: '#ffffff', roughness: 0.22, metalness: 0.3, clearcoat: 1 },
    ],
  },
  {
    slot: 'superstructure',
    label: 'Superstructure',
    group: 'exterior',
    options: [
      { id: 'pure-white', label: 'Pure White', swatch: '#f4f4f1', color: '#f4f4f1', roughness: 0.25, metalness: 0, clearcoat: 0.6 },
      { id: 'ivory', label: 'Ivory', swatch: '#ece4d3', color: '#ece4d3', roughness: 0.25, metalness: 0, clearcoat: 0.6 },
      { id: 'silver', label: 'Silver', swatch: '#b9bec3', color: '#b9bec3', roughness: 0.3, metalness: 0.45, clearcoat: 0.6 },
      { id: 'graphite', label: 'Graphite', swatch: '#41474d', color: '#41474d', roughness: 0.3, metalness: 0.2, clearcoat: 0.6 },
      { id: 'champagne', label: 'Champagne', swatch: '#cbb995', color: '#cbb995', roughness: 0.3, metalness: 0.35, clearcoat: 0.6 },
    ],
  },
  {
    slot: 'windowTint',
    label: 'Window tint',
    group: 'exterior',
    options: [
      { id: 'smoke', label: 'Smoke', swatch: '#151a20', color: '#5d6974', roughness: 0.04, metalness: 0.85, opacity: 0.35 },
      { id: 'bronze', label: 'Bronze', swatch: '#3a2a1b', color: '#7a6247', roughness: 0.04, metalness: 0.85, opacity: 0.35 },
      { id: 'ocean', label: 'Ocean Blue', swatch: '#14324a', color: '#4f6f8a', roughness: 0.04, metalness: 0.85, opacity: 0.35 },
      { id: 'mirror', label: 'Mirror Silver', swatch: '#7c8691', color: '#9aa4ae', roughness: 0.02, metalness: 0.95, opacity: 0.28 },
      { id: 'emerald', label: 'Emerald', swatch: '#173129', color: '#4f6f63', roughness: 0.04, metalness: 0.85, opacity: 0.35 },
    ],
  },
  {
    slot: 'deck',
    label: 'Deck material',
    group: 'exterior',
    options: [
      { id: 'natural-teak', label: 'Natural Teak', swatch: '#a9744a', color: '#b07b4f', accent: '#1d1712', roughness: 0.78, metalness: 0, texture: 'deck-planks' },
      { id: 'golden-teak', label: 'Golden Teak', swatch: '#c79a6b', color: '#c9965f', accent: '#2a2016', roughness: 0.74, metalness: 0, texture: 'deck-planks' },
      { id: 'silver-teak', label: 'Weathered Silver', swatch: '#a59b8e', color: '#a69c8f', accent: '#3e3a35', roughness: 0.85, metalness: 0, texture: 'deck-planks' },
      { id: 'dark-teak', label: 'Dark Composite', swatch: '#4d3a2b', color: '#53402f', accent: '#151210', roughness: 0.7, metalness: 0, texture: 'deck-planks' },
      { id: 'pale-cork', label: 'Pale Composite', swatch: '#ddd3c2', color: '#e0d6c5', accent: '#9e968a', roughness: 0.82, metalness: 0, texture: 'deck-planks' },
    ],
  },
  {
    slot: 'railing',
    label: 'Railing finish',
    group: 'exterior',
    options: [
      { id: 'polished-steel', label: 'Polished Steel', swatch: '#d4d8dc', color: '#d9dde1', roughness: 0.12, metalness: 1 },
      { id: 'brushed-steel', label: 'Brushed Steel', swatch: '#aeb4ba', color: '#b8bec4', roughness: 0.38, metalness: 1 },
      { id: 'black-chrome', label: 'Black Chrome', swatch: '#2b2e32', color: '#2d3034', roughness: 0.2, metalness: 1 },
      { id: 'champagne-gold', label: 'Champagne Gold', swatch: '#c9ad73', color: '#d1b47a', roughness: 0.22, metalness: 1 },
      { id: 'bronze', label: 'Satin Bronze', swatch: '#8a6845', color: '#94704b', roughness: 0.35, metalness: 1 },
    ],
  },
  {
    slot: 'exteriorUpholstery',
    label: 'Exterior upholstery',
    group: 'exterior',
    options: [
      { id: 'sand', label: 'Sand', swatch: '#d9cbb0', color: '#d9cbb0', roughness: 0.95, metalness: 0, texture: 'fabric' },
      { id: 'white', label: 'Sail White', swatch: '#f1eee7', color: '#f1eee7', roughness: 0.95, metalness: 0, texture: 'fabric' },
      { id: 'navy', label: 'Deep Navy', swatch: '#1c2b3d', color: '#1c2b3d', roughness: 0.95, metalness: 0, texture: 'fabric' },
      { id: 'stone', label: 'Stone', swatch: '#a39d92', color: '#a39d92', roughness: 0.95, metalness: 0, texture: 'fabric' },
      { id: 'terracotta', label: 'Terracotta', swatch: '#a6573c', color: '#a6573c', roughness: 0.95, metalness: 0, texture: 'fabric' },
      { id: 'sage', label: 'Sage', swatch: '#8e9f8a', color: '#8e9f8a', roughness: 0.95, metalness: 0, texture: 'fabric' },
    ],
  },
  {
    slot: 'flooring',
    label: 'Flooring',
    group: 'interior',
    options: [
      { id: 'light-oak', label: 'Light Oak', swatch: '#c8b08f', color: '#c2ab8d', roughness: 0.55, metalness: 0, texture: 'floor-planks' },
      { id: 'smoked-oak', label: 'Smoked Oak', swatch: '#7a6350', color: '#76614f', roughness: 0.55, metalness: 0, texture: 'floor-planks' },
      { id: 'walnut', label: 'Walnut', swatch: '#5c3f2b', color: '#5e412c', roughness: 0.5, metalness: 0, texture: 'floor-planks' },
      { id: 'white-marble', label: 'White Marble', swatch: '#ece8e1', color: '#f0ece6', accent: '#9a9188', roughness: 0.18, metalness: 0, texture: 'marble' },
      { id: 'travertine', label: 'Travertine', swatch: '#d8c6a6', color: '#d8c6a6', accent: '#b49b78', roughness: 0.45, metalness: 0, texture: 'stone' },
      { id: 'sand-carpet', label: 'Sand Carpet', swatch: '#cdbfa6', color: '#cdbfa6', roughness: 0.98, metalness: 0, texture: 'carpet' },
      { id: 'charcoal-carpet', label: 'Charcoal Carpet', swatch: '#4a4a4c', color: '#4a4a4c', roughness: 0.98, metalness: 0, texture: 'carpet' },
      { id: 'teak', label: 'Interior Teak', swatch: '#977254', color: '#8f6d50', roughness: 0.5, metalness: 0, texture: 'floor-planks' },
    ],
  },
  {
    slot: 'wood',
    label: 'Wood finish',
    group: 'interior',
    options: [
      { id: 'oak', label: 'Natural Oak', swatch: '#b59a7b', color: '#b09678', roughness: 0.5, metalness: 0, texture: 'grain' },
      { id: 'walnut', label: 'Walnut', swatch: '#5b3d29', color: '#5b3d29', roughness: 0.45, metalness: 0, texture: 'grain' },
      { id: 'ebony', label: 'Macassar Ebony', swatch: '#2c211b', color: '#2e231c', roughness: 0.3, metalness: 0, texture: 'grain' },
      { id: 'ash', label: 'Blonde Ash', swatch: '#d9c3a0', color: '#d9c3a0', roughness: 0.5, metalness: 0, texture: 'grain' },
      { id: 'teak', label: 'Teak', swatch: '#8f6a4b', color: '#8a6749', roughness: 0.45, metalness: 0, texture: 'grain' },
      { id: 'wenge', label: 'Wengé', swatch: '#3d2b20', color: '#3d2b20', roughness: 0.4, metalness: 0, texture: 'grain' },
    ],
  },
  {
    slot: 'walls',
    label: 'Wall material',
    group: 'interior',
    options: [
      { id: 'ivory-lacquer', label: 'Ivory Lacquer', swatch: '#efe9dc', color: '#efe9dc', roughness: 0.3, metalness: 0 },
      { id: 'linen', label: 'Linen Panels', swatch: '#ddd4c4', color: '#ddd4c4', roughness: 0.9, metalness: 0, texture: 'fabric' },
      { id: 'grey-oak', label: 'Grey Oak Panels', swatch: '#8c857b', color: '#8f887e', roughness: 0.6, metalness: 0, texture: 'grain' },
      { id: 'leather', label: 'Leather Panels', swatch: '#8a6448', color: '#8a6448', roughness: 0.55, metalness: 0, texture: 'leather' },
      { id: 'dark-lacquer', label: 'Midnight Lacquer', swatch: '#1d2732', color: '#1d2732', roughness: 0.25, metalness: 0 },
      { id: 'stone', label: 'Limestone', swatch: '#d6cdbd', color: '#d6cdbd', roughness: 0.7, metalness: 0, texture: 'stone' },
    ],
  },
  {
    slot: 'furniture',
    label: 'Furniture colour',
    group: 'interior',
    options: [
      { id: 'cream', label: 'Cream', swatch: '#e9e1d1', color: '#e9e1d1', roughness: 0.9, metalness: 0, texture: 'fabric' },
      { id: 'taupe', label: 'Taupe', swatch: '#9b8d7c', color: '#9b8d7c', roughness: 0.9, metalness: 0, texture: 'fabric' },
      { id: 'charcoal', label: 'Charcoal', swatch: '#3d3f43', color: '#3d3f43', roughness: 0.9, metalness: 0, texture: 'fabric' },
      { id: 'navy', label: 'Navy', swatch: '#22344a', color: '#22344a', roughness: 0.9, metalness: 0, texture: 'fabric' },
      { id: 'sage', label: 'Sage', swatch: '#8f9c86', color: '#8f9c86', roughness: 0.9, metalness: 0, texture: 'fabric' },
      { id: 'cognac', label: 'Cognac', swatch: '#8e5a35', color: '#8e5a35', roughness: 0.9, metalness: 0, texture: 'fabric' },
    ],
  },
  {
    slot: 'marble',
    label: 'Marble',
    group: 'interior',
    options: [
      { id: 'calacatta', label: 'Calacatta Gold', swatch: '#efebe4', color: '#f2eee8', accent: '#a89574', roughness: 0.12, metalness: 0, texture: 'marble' },
      { id: 'nero', label: 'Nero Marquina', swatch: '#17181a', color: '#16171a', accent: '#d9d6d0', roughness: 0.1, metalness: 0, texture: 'marble' },
      { id: 'travertine', label: 'Travertine', swatch: '#d4c19f', color: '#d4c19f', accent: '#ae9772', roughness: 0.35, metalness: 0, texture: 'marble' },
      { id: 'verde', label: 'Verde Alpi', swatch: '#24392f', color: '#1f342b', accent: '#c7d1c8', roughness: 0.12, metalness: 0, texture: 'marble' },
      { id: 'emperador', label: 'Emperador', swatch: '#5c4130', color: '#5a3f2e', accent: '#d8c2a6', roughness: 0.14, metalness: 0, texture: 'marble' },
      { id: 'carrara', label: 'Bianco Carrara', swatch: '#e7e7e5', color: '#e9e9e7', accent: '#8b8f94', roughness: 0.14, metalness: 0, texture: 'marble' },
    ],
  },
  {
    slot: 'upholstery',
    label: 'Upholstery',
    group: 'interior',
    options: [
      { id: 'leather-cognac', label: 'Cognac Leather', swatch: '#8b5634', color: '#8b5634', roughness: 0.5, metalness: 0, texture: 'leather' },
      { id: 'leather-ivory', label: 'Ivory Leather', swatch: '#e6dccb', color: '#e6dccb', roughness: 0.5, metalness: 0, texture: 'leather' },
      { id: 'boucle', label: 'Cream Bouclé', swatch: '#ece5d8', color: '#ece5d8', roughness: 0.95, metalness: 0, texture: 'carpet' },
      { id: 'velvet-navy', label: 'Navy Velvet', swatch: '#1f2f45', color: '#1f2f45', roughness: 0.7, metalness: 0, texture: 'fabric' },
      { id: 'linen-sand', label: 'Sand Linen', swatch: '#cbbb9d', color: '#cbbb9d', roughness: 0.92, metalness: 0, texture: 'fabric' },
      { id: 'wool-grey', label: 'Grey Wool', swatch: '#7a7b7d', color: '#7a7b7d', roughness: 0.95, metalness: 0, texture: 'fabric' },
    ],
  },
  {
    slot: 'ambient',
    label: 'Ambient lighting',
    group: 'interior',
    options: [
      { id: 'warm', label: 'Warm 2700K', swatch: '#ffc98a', color: '#ffc98a', roughness: 1, metalness: 0, intensity: 2.2 },
      { id: 'neutral', label: 'Neutral 3500K', swatch: '#ffe2bd', color: '#ffe2bd', roughness: 1, metalness: 0, intensity: 2.2 },
      { id: 'cool', label: 'Daylight 5000K', swatch: '#f2f5ff', color: '#f2f5ff', roughness: 1, metalness: 0, intensity: 2.2 },
      { id: 'champagne', label: 'Champagne', swatch: '#f4d79c', color: '#f4d79c', roughness: 1, metalness: 0, intensity: 2.4 },
      { id: 'ocean', label: 'Ocean Blue', swatch: '#7fc1d9', color: '#7fc1d9', roughness: 1, metalness: 0, intensity: 2.4 },
      { id: 'rose', label: 'Evening Rose', swatch: '#f0a7a0', color: '#f0a7a0', roughness: 1, metalness: 0, intensity: 2.3 },
    ],
  },
  {
    slot: 'decor',
    label: 'Decorative metal',
    group: 'interior',
    options: [
      { id: 'brass', label: 'Brushed Brass', swatch: '#b79459', color: '#c29d5d', roughness: 0.32, metalness: 1 },
      { id: 'chrome', label: 'Polished Chrome', swatch: '#d6d9dc', color: '#dde0e3', roughness: 0.08, metalness: 1 },
      { id: 'bronze', label: 'Dark Bronze', swatch: '#5f4a37', color: '#634d39', roughness: 0.35, metalness: 1 },
      { id: 'black', label: 'Matte Black', swatch: '#222325', color: '#222325', roughness: 0.6, metalness: 0.6 },
      { id: 'rose-gold', label: 'Rose Gold', swatch: '#c99683', color: '#cf9b86', roughness: 0.25, metalness: 1 },
    ],
  },
];

export const SLOT_MAP: Record<MaterialSlot, SlotDefinition> = Object.fromEntries(
  SLOT_DEFINITIONS.map((d) => [d.slot, d]),
) as Record<MaterialSlot, SlotDefinition>;

export const MATERIAL_SLOTS: MaterialSlot[] = SLOT_DEFINITIONS.map((d) => d.slot);

export function getOption(slot: MaterialSlot, id: string): MaterialOption {
  const def = SLOT_MAP[slot];
  return def.options.find((o) => o.id === id) ?? def.options[0]!;
}

export type MaterialConfig = Record<MaterialSlot, string>;

export interface YachtConfiguration {
  materials: MaterialConfig;
  /** Name lettered on the transom (uppercase, max 18 characters). */
  name: string;
}

export const YACHT_NAME_MAX = 18;

export function sanitizeYachtName(name: string): string {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9 .'&-]/g, '')
    .replace(/\s+/g, ' ')
    .trimStart()
    .slice(0, YACHT_NAME_MAX);
}
