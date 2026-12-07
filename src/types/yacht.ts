import type { ExteriorStyle, HullParams } from './spatial';

export type YachtSlug = 's18' | 'c24' | 'm32' | 'e42' | 'g60' | 'x85';

export const YACHT_SLUGS: readonly YachtSlug[] = ['s18', 'c24', 'm32', 'e42', 'g60', 'x85'];

export type YachtCategory =
  | 'Sport Yacht'
  | 'Cruiser Yacht'
  | 'Motor Yacht'
  | 'Explorer Yacht'
  | 'Superyacht'
  | 'Megayacht';

/**
 * Fictional concept specifications. None of these values are verified
 * real-world engineering data; they exist to give the showroom coherent,
 * comparable figures.
 */
export interface YachtSpecs {
  lengthM: number;
  beamM: number;
  draftM: number;
  airDraftM: number;
  displacementT: number;
  guests: number;
  crew: number;
  cabins: number;
  decks: number;
  cruisingSpeedKn: number;
  maxSpeedKn: number;
  rangeNm: number;
  fuelL: number;
  freshWaterL: number;
  propulsion: string;
  hullMaterial: string;
  superstructureMaterial: string;
  /** Indicative fictional price in euros, excluding taxes. */
  indicativePriceEur: number;
  /** Indicative fictional weekly charter rate in euros. */
  charterWeekEur: number;
}

export type UsageProfile = 'day' | 'weekend' | 'family' | 'entertaining' | 'expedition' | 'charter' | 'performance';

export interface YachtAmenities {
  interior: string[];
  outdoor: string[];
  entertainment: string[];
}

export interface YachtHighlight {
  title: string;
  text: string;
}

export interface YachtDefinition {
  slug: YachtSlug;
  name: string;
  model: string;
  category: YachtCategory;
  tagline: string;
  /** Search-friendly long description, rendered as HTML. */
  description: string[];
  specs: YachtSpecs;
  amenities: YachtAmenities;
  highlights: YachtHighlight[];
  /** 0..1 suitability scores used by the recommendation engine. */
  suitability: Record<UsageProfile, number>;
  designer: string;
  year: number;
  hull: HullParams;
  exterior: ExteriorStyle;
  /** Default configurator design collection for this model. */
  defaultCollection: string;
}
