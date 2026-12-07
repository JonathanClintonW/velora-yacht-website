import { describe, expect, it } from 'vitest';
import { buildNavGraph, findPath } from '@/engine/physics/navigation';
import { compiled, SLUGS } from './helpers';

describe('navigation and reachability', () => {
  for (const slug of SLUGS) {
    it(`${slug}: every room is reachable on foot from the aft deck`, () => {
      const c = compiled(slug);
      const graph = buildNavGraph(c);
      expect(graph.links.length).toBe(c.stairs.length);
      const rooms = c.decks.flatMap((d) => d.rooms.map((r) => ({ deckId: d.id, r })));
      const start = rooms.find((e) => ['aft-deck', 'cockpit', 'pool-deck'].includes(e.r.kind)) ?? rooms[0]!;
      const unreachable = rooms.filter(
        ({ deckId, r }) => !findPath(graph, { deckId: start.deckId, x: start.r.spawn.at[0], z: start.r.spawn.at[1] }, { deckId, x: r.spawn.at[0], z: r.spawn.at[1] }),
      );
      expect(unreachable.map((u) => u.r.id)).toEqual([]);
    });
  }

  it('routes across decks through staircases', () => {
    const c = compiled('g60');
    const graph = buildNavGraph(c);
    const beach = c.decks.flatMap((d) => d.rooms).find((r) => r.id === 'beach')!;
    const sky = c.decks.flatMap((d) => d.rooms).find((r) => r.id === 'sky')!;
    const path = findPath(graph, { deckId: beach.deckId, x: beach.spawn.at[0], z: beach.spawn.at[1] }, { deckId: sky.deckId, x: sky.spawn.at[0], z: sky.spawn.at[1] })!;
    expect(path).not.toBeNull();
    const decks = new Set(path.map((p) => p.deckId));
    expect(decks.has('lower')).toBe(true);
    expect(decks.has('main')).toBe(true);
    expect(decks.has('upper')).toBe(true);
  });
});
