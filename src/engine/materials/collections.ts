import type { MaterialConfig } from './palette';

export interface DesignCollection {
  id: string;
  name: string;
  description: string;
  materials: MaterialConfig;
}

export const DESIGN_COLLECTIONS: DesignCollection[] = [
  {
    id: 'mediterranean-elegance',
    name: 'Mediterranean Elegance',
    description: 'Ivory lacquer, golden teak and travertine under warm light — a Riviera villa at sea.',
    materials: {
      hullColor: 'arctic-white',
      hullFinish: 'gloss',
      superstructure: 'ivory',
      windowTint: 'bronze',
      deck: 'golden-teak',
      railing: 'polished-steel',
      exteriorUpholstery: 'sand',
      flooring: 'light-oak',
      wood: 'oak',
      walls: 'ivory-lacquer',
      furniture: 'cream',
      marble: 'travertine',
      upholstery: 'linen-sand',
      ambient: 'warm',
      decor: 'brass',
    },
  },
  {
    id: 'modern-scandinavian',
    name: 'Modern Scandinavian',
    description: 'Blonde ash, pale composite decks, wool and limestone in cool northern daylight.',
    materials: {
      hullColor: 'storm-grey',
      hullFinish: 'satin',
      superstructure: 'pure-white',
      windowTint: 'smoke',
      deck: 'pale-cork',
      railing: 'brushed-steel',
      exteriorUpholstery: 'stone',
      flooring: 'light-oak',
      wood: 'ash',
      walls: 'stone',
      furniture: 'sage',
      marble: 'carrara',
      upholstery: 'wool-grey',
      ambient: 'neutral',
      decor: 'black',
    },
  },
  {
    id: 'classic-maritime',
    name: 'Classic Maritime',
    description: 'Navy hull, natural teak, polished steel and cognac leather — timeless yachting tradition.',
    materials: {
      hullColor: 'velora-navy',
      hullFinish: 'gloss',
      superstructure: 'pure-white',
      windowTint: 'smoke',
      deck: 'natural-teak',
      railing: 'polished-steel',
      exteriorUpholstery: 'white',
      flooring: 'teak',
      wood: 'teak',
      walls: 'ivory-lacquer',
      furniture: 'navy',
      marble: 'calacatta',
      upholstery: 'leather-cognac',
      ambient: 'warm',
      decor: 'brass',
    },
  },
  {
    id: 'contemporary-minimalism',
    name: 'Contemporary Minimalism',
    description: 'Graphite, mirror glass and white marble with crisp daylight and black chrome detailing.',
    materials: {
      hullColor: 'graphite',
      hullFinish: 'metallic',
      superstructure: 'pure-white',
      windowTint: 'mirror',
      deck: 'silver-teak',
      railing: 'black-chrome',
      exteriorUpholstery: 'white',
      flooring: 'white-marble',
      wood: 'ash',
      walls: 'ivory-lacquer',
      furniture: 'charcoal',
      marble: 'carrara',
      upholstery: 'boucle',
      ambient: 'cool',
      decor: 'chrome',
    },
  },
  {
    id: 'midnight-luxury',
    name: 'Midnight Luxury',
    description: 'Midnight lacquer, Macassar ebony, Nero Marquina and champagne-gold accents after dark.',
    materials: {
      hullColor: 'midnight',
      hullFinish: 'gloss',
      superstructure: 'champagne',
      windowTint: 'bronze',
      deck: 'dark-teak',
      railing: 'champagne-gold',
      exteriorUpholstery: 'navy',
      flooring: 'walnut',
      wood: 'ebony',
      walls: 'dark-lacquer',
      furniture: 'charcoal',
      marble: 'nero',
      upholstery: 'velvet-navy',
      ambient: 'champagne',
      decor: 'rose-gold',
    },
  },
  {
    id: 'coastal-serenity',
    name: 'Coastal Serenity',
    description: 'Sea-mist hull, sail-white cushions, linen walls and soft ocean-blue evening light.',
    materials: {
      hullColor: 'sea-mist',
      hullFinish: 'pearl',
      superstructure: 'pure-white',
      windowTint: 'ocean',
      deck: 'natural-teak',
      railing: 'brushed-steel',
      exteriorUpholstery: 'white',
      flooring: 'sand-carpet',
      wood: 'oak',
      walls: 'linen',
      furniture: 'cream',
      marble: 'calacatta',
      upholstery: 'linen-sand',
      ambient: 'ocean',
      decor: 'chrome',
    },
  },
];

export const DEFAULT_COLLECTION_ID = 'classic-maritime';

export function getCollection(id: string): DesignCollection {
  return DESIGN_COLLECTIONS.find((c) => c.id === id) ?? DESIGN_COLLECTIONS.find((c) => c.id === DEFAULT_COLLECTION_ID)!;
}
