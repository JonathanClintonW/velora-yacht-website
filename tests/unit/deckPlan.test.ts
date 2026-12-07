import { describe, expect, it } from 'vitest';
import { buildPlanModel } from '@/engine/interiors/deckPlan';
import { compiled, SLUGS } from './helpers';

describe('deck plans stay synchronised with the 3D spatial model', () => {
  for (const slug of SLUGS) {
    it(slug, () => {
      const c = compiled(slug);
      const plan = buildPlanModel(c);
      expect(plan.decks.map((d) => d.id)).toEqual(c.decks.map((d) => d.id));
      for (const deck of c.decks) {
        const p = plan.decks.find((d) => d.id === deck.id)!;
        expect(p.rooms.map((r) => r.id)).toEqual(deck.rooms.map((r) => r.id));
        p.rooms.forEach((room, i) => {
          const src = deck.rooms[i]!;
          expect(room.polygon.length).toBe(src.polygon.length);
          expect(room.polygon[0]![0]).toBeCloseTo(src.polygon[0]![0], 2);
          expect(room.spawn[0]).toBeCloseTo(src.spawn.at[0], 2);
        });
        expect(p.doors.length).toBe(deck.doors.length);
        expect(p.furniture.length).toBe(deck.furniture.length);
        expect(p.stairs.length).toBe(c.stairs.filter((s) => s.lower === deck.id || s.upper === deck.id).length);
      }
      // Plans are plain serialisable data for server rendering.
      expect(() => JSON.stringify(plan)).not.toThrow();
    });
  }
});
