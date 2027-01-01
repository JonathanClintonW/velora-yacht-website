/**
 * Shared spatial schema.
 *
 * Every yacht is described once with these types. The same data drives:
 *  - procedural 3D exterior and interior generation (src/engine/yachts)
 *  - collision and walkable areas (src/engine/physics)
 *  - pathfinding / tap-to-navigate / guided tours (src/engine/physics/navigation)
 *  - architectural deck plans rendered as SVG (src/engine/interiors/deckPlan)
 *
 * Coordinate convention (metres):
 *  - x runs along the yacht: stern/transom is negative, bow is positive.
 *  - y is up; y = 0 is the design waterline.
 *  - z runs across the beam: port is negative z, starboard is positive z.
 *  - Plan coordinates are (x, z) pairs.
 */

export type Vec2 = readonly [number, number];
export type Polygon = readonly Vec2[];
/** Axis-aligned plan rectangle: [xMin, xMax, zMin, zMax]. */
export type PlanRect = readonly [number, number, number, number];

export type HullStyle = 'planing' | 'semi-displacement' | 'displacement';
export type BowStyle = 'raked' | 'plumb' | 'axe' | 'inverted';

export interface HullParams {
  /** Length overall at the sheer line. */
  length: number;
  /** Maximum beam at the sheer line. */
  beam: number;
  /** Depth of the canoe body below the waterline at its deepest point. */
  draft: number;
  /** Height of the sheer (top of hull / bulwark) above the waterline amidships. */
  freeboard: number;
  /** Change of the sheer height at the transom relative to amidships (usually negative). */
  sheerAft: number;
  /** Rise of the sheer at the stem relative to amidships. */
  sheerFwd: number;
  /** Horizontal distance the forefoot sits aft of the stem head. Negative for inverted bows. */
  bowRake: number;
  /** Height of the forefoot at the stem relative to the waterline. */
  stemFootHeight: number;
  /** Station (0 = transom, 1 = stem) where the hull starts narrowing toward the bow. */
  entry: number;
  /** Half-beam at the transom as a fraction of the maximum half-beam. */
  transomBeam: number;
  /** Positive values rake the transom top aft of its bottom; negative gives a reverse transom. */
  transomRake: number;
  /** Keel height at the transom relative to the waterline (negative). */
  keelAft: number;
  style: HullStyle;
  bow: BowStyle;
  /** Bow flare 0..1 – how strongly the bow topsides spread outward. */
  flare: number;
  /** Tumblehome 0..1 – inward slope of the topsides near the sheer. */
  tumblehome: number;
  /** Fullness of the bow waterlines 0..1 (higher = fuller bow). */
  bowFullness: number;
  /** Boot stripe centre height and thickness relative to the waterline. */
  bootstripe: { y: number; height: number };
  /** Optional decorative longitudinal accent lines (chines / spray rails) as fractions of the section. */
  sprayRails?: number[];
}

export type RoomKind =
  | 'salon'
  | 'dining'
  | 'galley'
  | 'cabin'
  | 'vip'
  | 'master'
  | 'bath'
  | 'corridor'
  | 'lobby'
  | 'bridge'
  | 'helm'
  | 'cinema'
  | 'gym'
  | 'spa'
  | 'beach-club'
  | 'observation'
  | 'garage'
  | 'storage'
  | 'atrium'
  | 'bar'
  | 'office'
  | 'crew'
  | 'underwater-lounge'
  | 'cockpit'
  | 'aft-deck'
  | 'side-deck'
  | 'foredeck'
  | 'sundeck'
  | 'pool-deck'
  | 'flybridge'
  | 'helipad'
  | 'swim-platform'
  | 'owners-deck';

export type Glazing = 'none' | 'band' | 'panoramic' | 'hull' | 'porthole' | 'underwater' | 'windshield';

export type FloorFinish = 'auto' | 'deck' | 'floor' | 'marble' | 'carpet' | 'rubber' | 'stone';

export interface RoomDef {
  id: string;
  name: string;
  kind: RoomKind;
  /** Enclosed rooms get walls, ceilings and doors; open rooms are exterior deck areas. */
  enclosed: boolean;
  /** Plan rectangle [xMin, xMax, zMin, zMax]. Ignored when `polygon` is given. */
  rect?: PlanRect;
  /** Explicit plan polygon for tapered or angled spaces. */
  polygon?: Polygon;
  /** Clip the shape against the deck outline (rooms that follow the hull or deck edge). */
  clip?: boolean;
  /** Bed arrangement for sleeping cabins. */
  beds?: 'double' | 'twin' | 'king' | 'bunk';
  glazing?: Glazing;
  /** Override for the deck ceiling height. */
  ceiling?: number;
  floor?: FloorFinish;
  description: string;
  /** Short feature annotations shown during tours and in the deck plan. */
  features?: string[];
  /** Included in the short highlight tour. */
  highlight?: boolean;
  /** Disable automatic furnishing. */
  furnish?: boolean;
  /** Optional explicit spawn point and yaw (radians, 0 = facing bow). */
  spawn?: { at: Vec2; yaw?: number };
  /** Window curtains that can be opened and closed. */
  curtains?: boolean;
}

export type DoorKind = 'hinged' | 'sliding' | 'glass-sliding' | 'opening' | 'watertight';

export interface DoorDef {
  id: string;
  /** Plan point on (or within 5 cm of) the wall line the door sits in. */
  at: Vec2;
  width?: number;
  kind: DoorKind;
  /** Opening bottom relative to the floor (default 0). Used for hull doors. */
  sill?: number;
  /** Opening top relative to the floor. */
  head?: number;
}

export type StairAscent = '+x' | '-x' | '+z' | '-z';
export type StairStyle = 'interior' | 'exterior' | 'grand' | 'floating';

export interface StairDef {
  id: string;
  from: string;
  to: string;
  /** Plan footprint shared by both decks. */
  rect: PlanRect;
  /** Direction of travel when climbing. */
  ascent: StairAscent;
  style: StairStyle;
  name?: string;
}

export type DeckOutlineDef =
  | { kind: 'hull'; inset?: number; /** Height above floor at which to sample the hull shape. */ sampleAbove?: number }
  | {
      kind: 'slab';
      /** Aft and forward extent of the slab. */
      x0: number;
      x1: number;
      halfBeam: number;
      /** Where the forward taper (nose) starts. */
      noseStart: number;
      /** Exponent of the nose curve; 2 = elliptical, larger = blunter. */
      nosePower?: number;
      /** Radius of the rounded aft corners. */
      aftRadius?: number;
      /** Additional width reduction at the aft end (0..1). */
      aftTaper?: number;
    };

export type RailingStyle = 'stanchion' | 'glass' | 'solid' | 'none';

export type ExteriorFeature =
  | { kind: 'pool'; id: string; rect: PlanRect; infinity?: boolean; label: string }
  | { kind: 'jacuzzi'; id: string; center: Vec2; radius: number; label: string }
  | { kind: 'helipad'; id: string; center: Vec2; radius: number; label: string }
  | { kind: 'sunpad'; id: string; rect: PlanRect }
  | { kind: 'tender'; id: string; center: Vec2; length: number; heading?: number; label: string }
  | { kind: 'jetski'; id: string; center: Vec2; heading?: number }
  | { kind: 'mast'; id: string; at: Vec2; height: number; style: 'arch' | 'mast' | 'tower' }
  | { kind: 'hardtop'; id: string; rect: PlanRect; height: number; posts?: boolean }
  | { kind: 'bimini'; id: string; rect: PlanRect; height: number; label: string }
  | { kind: 'crane'; id: string; at: Vec2; reach: number; label: string }
  | { kind: 'windshield'; id: string; x0: number; x1: number; halfBeam: number; height: number };

export interface DeckDef {
  id: string;
  name: string;
  /** Short label for compact UI. */
  short: string;
  /** Floor elevation relative to the waterline. */
  floorY: number;
  ceilingHeight: number;
  /** Structural slab thickness under this deck's floor (upper decks). */
  slabThickness?: number;
  outline: DeckOutlineDef;
  railing: RailingStyle;
  /** Railing height above the deck in metres (default 1.0; sport yachts use low bow rails). */
  railHeight?: number;
  rooms: RoomDef[];
  doors: DoorDef[];
  features?: ExteriorFeature[];
}

export type HullOpeningKind = 'garage' | 'beach-platform' | 'balcony';

export interface HullOpening {
  id: string;
  kind: HullOpeningKind;
  side: 'port' | 'starboard' | 'transom';
  /** x range for side openings, z range for transom openings. */
  span: readonly [number, number];
  /** Vertical range relative to the waterline. */
  y: readonly [number, number];
  label: string;
}

export type InteriorStyle = 'sport' | 'classic' | 'modern' | 'expedition' | 'grand' | 'sculptural';

export interface ExteriorStyle {
  railing: RailingStyle;
  /** Dark continuous glazing bands on the superstructure. */
  glassBands: boolean;
  /** Visible spray rails / chine lines on the hull. */
  sprayRails: boolean;
  /** Hull window strips derived from rooms with hull glazing. */
  hullWindows: boolean;
  /** Superstructure roof overhang in metres. */
  overhang: number;
  /** Additional antenna and dome clusters. */
  domes: number;
  /**
   * Rake of forward-facing glazing in degrees from vertical. Positive leans
   * the glass aft at the top (a classic swept windscreen); negative leans it
   * forward (the reverse-raked bridge windows of an explorer).
   */
  frontRake?: number;
  /** Depth of the sculpted deck-edge fascia ("eyebrow") on superstructure decks, metres. */
  fascia?: number;
  /** Outline of the hull windows: raked parallelograms, radiused ends or square ends. */
  hullWindowStyle?: 'swept' | 'rounded' | 'rect';
}

export interface DeckPlanData {
  slug: string;
  decks: DeckDef[];
  stairs: StairDef[];
  openings: HullOpening[];
  /** Ordered room ids for the short highlight tour. */
  highlightTour: string[];
  interiorStyle: InteriorStyle;
}
