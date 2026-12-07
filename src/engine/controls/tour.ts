/**
 * Guided tour planning. Chapters are derived from the compiled layout: the
 * short tour follows the yacht's highlight list, the complete tour visits
 * every notable room deck by deck. Transitions between chapters follow real
 * walking paths (including staircases) computed by the navigation graph.
 */
import type { Vec2 } from '@/types/spatial';
import type { CompiledRoom, CompiledYacht } from '../interiors/types';

export type TourLength = 'highlights' | 'complete';

export interface TourChapter {
  id: string;
  roomId: string;
  deckId: string;
  deckName: string;
  title: string;
  caption: string;
  annotations: string[];
  /** Viewpoint inside the room and where to look. */
  viewpoint: Vec2;
  lookAt: Vec2;
}

const SKIP_IN_COMPLETE = new Set(['corridor', 'side-deck', 'storage', 'crew', 'swim-platform']);

function chapterFor(yacht: CompiledYacht, room: CompiledRoom): TourChapter {
  const deck = yacht.decks.find((d) => d.id === room.deckId)!;
  return {
    id: `chapter-${room.id}`,
    roomId: room.id,
    deckId: deck.id,
    deckName: deck.name,
    title: room.name,
    caption: room.def.description,
    annotations: room.def.features ?? [],
    viewpoint: room.spawn.at,
    lookAt: room.centroid,
  };
}

export function planTour(yacht: CompiledYacht, length: TourLength): TourChapter[] {
  const rooms = yacht.decks.flatMap((d) => d.rooms);
  if (length === 'highlights') {
    const ids = yacht.highlightTour.length ? yacht.highlightTour : rooms.filter((r) => r.def.highlight).map((r) => r.id);
    return ids.map((id) => rooms.find((r) => r.id === id)).filter((r): r is CompiledRoom => Boolean(r)).map((r) => chapterFor(yacht, r));
  }
  // Complete tour: deck by deck from the waterline up, aft to forward.
  const ordered = [...yacht.decks]
    .sort((a, b) => a.floorY - b.floorY)
    .flatMap((d) => [...d.rooms].filter((r) => !SKIP_IN_COMPLETE.has(r.kind) && !(r.kind === 'bath' && r.area < 9)).sort((a, b) => a.centroid[0] - b.centroid[0]));
  return ordered.map((r) => chapterFor(yacht, r));
}

/** Seconds spent at each chapter before moving on (reading time for the caption). */
export function chapterDwell(chapter: TourChapter): number {
  const words = chapter.caption.split(/\s+/).length + chapter.annotations.length * 3;
  return Math.min(11, Math.max(5, words * 0.28));
}
