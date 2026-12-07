/**
 * Cinematic camera angles derived from each yacht's compiled geometry, so no
 * scene coordinates are hard-coded per model.
 */
import type { CompiledYacht } from '../interiors/types';

export type CameraPresetId = 'hero' | 'bow' | 'stern' | 'port' | 'starboard' | 'aerial' | 'waterline' | 'flybridge' | 'beach-club';

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESET_LABELS: Record<CameraPresetId, string> = {
  hero: 'Hero',
  bow: 'Bow',
  stern: 'Stern',
  port: 'Port side',
  starboard: 'Starboard',
  aerial: 'Aerial',
  waterline: 'Waterline',
  flybridge: 'Flybridge',
  'beach-club': 'Beach club',
};

export const SHOWROOM_PRESETS: CameraPresetId[] = ['bow', 'stern', 'port', 'starboard', 'aerial', 'waterline', 'flybridge', 'beach-club'];

export function cameraPose(yacht: CompiledYacht, id: CameraPresetId): CameraPose {
  const [x0, x1, , yMax, , zMax] = yacht.bounds;
  const L = x1 - x0;
  const cx = (x0 + x1) / 2;
  const H = Math.max(3, yMax);
  const B = zMax * 2;
  const mid: [number, number, number] = [cx, H * 0.32, 0];
  switch (id) {
    case 'hero':
      return { position: [cx - L * 0.78, H * 0.55 + L * 0.08, L * 0.72], target: [cx + L * 0.04, H * 0.3, 0] };
    case 'bow':
      return { position: [x1 + L * 0.42, H * 0.42 + 2, L * 0.38], target: [cx + L * 0.12, H * 0.32, 0] };
    case 'stern':
      return { position: [x0 - L * 0.55, H * 0.5 + 2, -L * 0.32], target: [cx - L * 0.12, H * 0.32, 0] };
    case 'port':
      return { position: [cx, H * 0.38 + 1, -(L * 0.95 + B)], target: mid };
    case 'starboard':
      return { position: [cx, H * 0.38 + 1, L * 0.95 + B], target: mid };
    case 'aerial':
      return { position: [cx - L * 0.22, L * 0.95 + H, L * 0.32], target: [cx, H * 0.2, 0] };
    case 'waterline':
      return { position: [cx + L * 0.42, 1.4, L * 0.5], target: [cx - L * 0.05, H * 0.22, 0] };
    case 'flybridge': {
      const top = [...yacht.decks].reverse().find((d) => d.rooms.some((r) => !r.enclosed && d.def.outline.kind === 'slab')) ?? yacht.decks[yacht.decks.length - 1]!;
      const [dx0, dx1] = top.bounds;
      return {
        position: [dx0 - Math.max(3, (dx1 - dx0) * 0.25), top.floorY + 2.4 + L * 0.04, B * 0.32],
        target: [dx0 + (dx1 - dx0) * 0.55, top.floorY + 0.8, 0],
      };
    }
    case 'beach-club': {
      const aft = yacht.hull.xAft;
      // Aft quarter at eye height above the water: swim platform, transom and the decks above.
      return { position: [aft - Math.max(9, L * 0.34), 2.4, B * 1.05], target: [aft + Math.max(3, L * 0.12), 2.2, 0] };
    }
  }
}

/** Camera looking down into a deck for the interior cut-away view. */
export function cutawayPose(yacht: CompiledYacht, deckId: string): CameraPose {
  const deck = yacht.decks.find((d) => d.id === deckId) ?? yacht.decks[0]!;
  const [dx0, dx1] = deck.bounds;
  const L = dx1 - dx0;
  const cx = (dx0 + dx1) / 2;
  return { position: [cx - L * 0.3, deck.floorY + L * 0.78 + 8, L * 0.55 + 6], target: [cx, deck.floorY, 0] };
}

export function orbitLimits(yacht: CompiledYacht): { min: number; max: number } {
  const L = yacht.bounds[1] - yacht.bounds[0];
  return { min: Math.max(3, L * 0.12), max: L * 4 + 40 };
}
