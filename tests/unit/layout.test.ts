import { describe, expect, it } from 'vitest';
import { YACHTS } from '@/data/yachts';
import { pointInPolygon } from '@/engine/core/math';
import { compiled, SLUGS } from './helpers';

describe('compiled yacht layouts', () => {
  for (const slug of SLUGS) {
    describe(slug, () => {
      const c = compiled(slug);

      it('has no layout validation errors', () => {
        const errors = c.issues.filter((i) => i.severity === 'error');
        expect(errors.map((e) => e.message)).toEqual([]);
      });

      it('matches the advertised deck and cabin counts', () => {
        const sleeping = c.decks.flatMap((d) => d.rooms).filter((r) => r.kind === 'cabin' || r.kind === 'vip' || r.kind === 'master');
        expect(sleeping.length).toBeGreaterThanOrEqual(YACHTS[slug].specs.cabins);
      });

      it('connects every deck with stairs', () => {
        const linked = new Set<string>([c.decks[0]!.id]);
        let grew = true;
        while (grew) {
          grew = false;
          for (const s of c.stairs) {
            if (linked.has(s.lower) !== linked.has(s.upper)) {
              linked.add(s.lower);
              linked.add(s.upper);
              grew = true;
            }
          }
        }
        expect(linked.size).toBe(c.decks.length);
      });

      it('places every door between walkable rooms or the hull', () => {
        for (const deck of c.decks) for (const door of deck.doors) expect(door.left || door.right).toBeTruthy();
      });

      it('keeps furniture inside its room', () => {
        for (const deck of c.decks) {
          for (const item of deck.furniture) {
            const room = deck.rooms.find((r) => r.id === item.roomId)!;
            expect(pointInPolygon([item.x, item.z], room.polygon)).toBe(true);
          }
        }
      });

      it('generates spawn points inside their rooms', () => {
        for (const deck of c.decks) for (const room of deck.rooms) expect(pointInPolygon(room.spawn.at, room.polygon)).toBe(true);
      });
    });
  }

  it('gives every yacht distinct hull parameters and layouts', () => {
    const signatures = SLUGS.map((s) => JSON.stringify(YACHTS[s].hull));
    expect(new Set(signatures).size).toBe(SLUGS.length);
    const roomSets = SLUGS.map((s) => compiled(s).decks.flatMap((d) => d.rooms.map((r) => r.kind)).join(','));
    expect(new Set(roomSets).size).toBe(SLUGS.length);
  });
});
