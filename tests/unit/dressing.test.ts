import { describe, expect, it } from 'vitest';
import { allModels } from '@/data/assets';
import { pointInPolygon } from '@/engine/core/math';
import { planModels } from '@/engine/yachts/models';
import { compiled, SLUGS } from './helpers';

describe('interior dressing', () => {
  it('ships every furniture model with bounds and a CC0 licence', () => {
    const models = Object.entries(allModels());
    expect(models.length).toBeGreaterThanOrEqual(10);
    for (const [, m] of models) {
      expect(m.license).toBe('CC0 1.0');
      expect(m.size.every((v) => v > 0)).toBe(true);
      expect(m.file).toMatch(/^models\/.+\.glb$/);
    }
  });

  it('places nightstands beside beds wherever the room allows', () => {
    let beds = 0;
    let nightstands = 0;
    for (const slug of SLUGS) {
      for (const deck of compiled(slug).decks) {
        beds += deck.furniture.filter((f) => f.type === 'bed-king' || f.type === 'bed-double').length;
        nightstands += deck.furniture.filter((f) => f.type === 'nightstand').length;
      }
    }
    // Door clearances rule some out, but most double and king beds get a pair.
    expect(nightstands).toBeGreaterThan(beds);
  });

  it('replaces armchairs and dining chairs with fitted models and dresses tables', () => {
    const c = compiled('g60');
    const deck = c.decks.find((d) => d.furniture.some((f) => f.type === 'dining-chair'))!;
    const rooms = new Map(deck.rooms.map((r) => [r.id, r]));
    const indoor = deck.furniture.filter((f) => !f.outdoor);
    const plan = planModels(indoor, deck.floorY, rooms, true);
    for (const f of indoor.filter((i) => i.type === 'dining-chair' || i.type === 'armchair')) expect(plan.replaced.has(f.id)).toBe(true);
    // Convertible (interactive) tables stay procedural.
    for (const f of indoor.filter((i) => i.interactive && i.type === 'coffee-table')) expect(plan.replaced.has(f.id)).toBe(false);
    // Pendants hang over the dining table, below the ceiling.
    const pendants = plan.placements.filter((p) => p.key === 'pendant');
    expect(pendants.length).toBeGreaterThanOrEqual(2);
    for (const p of pendants) {
      const y = p.matrix.elements[13]!;
      expect(y).toBeGreaterThan(deck.floorY + 1.4);
    }
  });

  it('opens furnished rooms on a clear standing point inside the room', () => {
    for (const slug of SLUGS) {
      for (const deck of compiled(slug).decks) {
        for (const room of deck.rooms) {
          expect(pointInPolygon(room.spawn.at, room.polygon), `${slug}/${room.id}`).toBe(true);
          expect(Number.isFinite(room.spawn.yaw)).toBe(true);
        }
      }
    }
  });
});
