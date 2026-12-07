import type {
  DeckDef,
  DoorKind,
  ExteriorFeature,
  Glazing,
  HullOpening,
  PlanRect,
  RoomDef,
  RoomKind,
  StairDef,
  Vec2,
} from '@/types/spatial';
import type { HullModel } from '../geometry/hullModel';

export interface CompiledRoom {
  id: string;
  deckId: string;
  def: RoomDef;
  name: string;
  kind: RoomKind;
  enclosed: boolean;
  glazing: Glazing;
  polygon: Vec2[];
  bounds: PlanRect;
  /** Largest practical axis-aligned rectangle inside the polygon, used for furnishing. */
  inner: PlanRect;
  centroid: Vec2;
  area: number;
  floorY: number;
  ceilingY: number;
  spawn: { at: Vec2; yaw: number };
}

export type OpeningKind = 'door' | 'window' | 'stair';

export interface WallOpening {
  /** Distance along the segment from `a`. */
  t0: number;
  t1: number;
  kind: OpeningKind;
  /** Bottom and top of the opening relative to the deck floor. */
  sill: number;
  head: number;
  doorId?: string;
  glazing?: Glazing;
}

export interface WallSegment {
  id: string;
  deckId: string;
  a: Vec2;
  b: Vec2;
  dir: Vec2;
  /** Left-hand normal (pointing toward `left`). */
  normal: Vec2;
  length: number;
  left: string | null;
  right: string | null;
  kind: 'wall' | 'boundary';
  openings: WallOpening[];
  height: number;
}

export interface CompiledDoor {
  id: string;
  deckId: string;
  kind: DoorKind;
  segmentId: string;
  center: Vec2;
  dir: Vec2;
  normal: Vec2;
  width: number;
  height: number;
  left: string | null;
  right: string | null;
  /** True when no walkable room exists on one side (visual-only opening). */
  blocked: boolean;
  label: string;
  /** Automatically generated (for example at stair landings). */
  auto: boolean;
}

export interface CompiledStair {
  id: string;
  def: StairDef;
  name: string;
  lower: string;
  upper: string;
  rect: PlanRect;
  /** Unit vector of the climbing direction. */
  axis: Vec2;
  bottomY: number;
  topY: number;
  rise: number;
  run: number;
  width: number;
  steps: number;
  bottomEdge: [Vec2, Vec2];
  topEdge: [Vec2, Vec2];
  sideEdges: [[Vec2, Vec2], [Vec2, Vec2]];
  exterior: boolean;
}

export type FurnitureType =
  | 'bed-double'
  | 'bed-single'
  | 'bed-king'
  | 'bunk'
  | 'nightstand'
  | 'wardrobe'
  | 'desk'
  | 'chair'
  | 'armchair'
  | 'sofa'
  | 'sofa-l'
  | 'sofa-u'
  | 'coffee-table'
  | 'dining-table'
  | 'dining-chair'
  | 'sideboard'
  | 'tv'
  | 'cinema-screen'
  | 'recliner'
  | 'counter'
  | 'island'
  | 'fridge'
  | 'vanity'
  | 'shower'
  | 'toilet'
  | 'bathtub'
  | 'helm-console'
  | 'helm-seat'
  | 'chart-table'
  | 'treadmill'
  | 'weight-bench'
  | 'weight-rack'
  | 'massage-table'
  | 'sauna'
  | 'lounger'
  | 'sunpad'
  | 'bar-counter'
  | 'bar-stool'
  | 'plant'
  | 'sculpture'
  | 'rug'
  | 'telescope'
  | 'shelving'
  | 'workbench'
  | 'outdoor-sofa'
  | 'outdoor-table'
  | 'console-table'
  | 'piano'
  | 'bench';

export interface FurnitureItem {
  id: string;
  roomId: string;
  type: FurnitureType;
  /** Plan centre of the footprint. */
  x: number;
  z: number;
  /** Rotation around +y in radians; 0 means the item's front faces +x. */
  rot: number;
  /** Footprint along the item's local x (depth) and z (width). */
  w: number;
  d: number;
  h: number;
  collide: boolean;
  /** Interactive items expose an interaction id. */
  interactive?: string;
  outdoor: boolean;
}

export interface CollisionSegment {
  a: Vec2;
  b: Vec2;
  kind: 'wall' | 'boundary' | 'furniture' | 'stair' | 'door' | 'feature';
  doorId?: string;
}

export interface CompiledDeck {
  id: string;
  index: number;
  def: DeckDef;
  name: string;
  short: string;
  floorY: number;
  ceilingHeight: number;
  outline: Vec2[];
  rooms: CompiledRoom[];
  walls: WallSegment[];
  doors: CompiledDoor[];
  /** Stair footprints that are holes in this deck's floor. */
  holes: PlanRect[];
  furniture: FurnitureItem[];
  /** Static collision segments (doors excluded; see `doors`). */
  collision: CollisionSegment[];
  /** Solid footprints (furniture and exterior features) that cannot be entered. */
  solids: Vec2[][];
  features: ExteriorFeature[];
  bounds: PlanRect;
}

export interface HullWindow {
  id: string;
  roomId: string;
  side: 'port' | 'starboard';
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  glazing: Glazing;
}

export type InteractableKind =
  | 'door'
  | 'light'
  | 'curtains'
  | 'screen'
  | 'pool-light'
  | 'jacuzzi'
  | 'opening'
  | 'console'
  | 'table'
  | 'loungers';

export interface Interactable {
  id: string;
  kind: InteractableKind;
  label: string;
  deckId: string;
  roomId: string | null;
  /** World position (x, y, z). */
  position: readonly [number, number, number];
  radius: number;
  targetId: string;
}

export interface LayoutIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface CompiledYacht {
  slug: string;
  hull: HullModel;
  decks: CompiledDeck[];
  stairs: CompiledStair[];
  hullWindows: HullWindow[];
  openings: HullOpening[];
  interactables: Interactable[];
  highlightTour: string[];
  issues: LayoutIssue[];
  /** Overall bounds: [xMin, xMax, yMin, yMax, zMin, zMax]. */
  bounds: readonly [number, number, number, number, number, number];
}
