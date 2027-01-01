import { describe, expect, it } from 'vitest';
import { insetConvex } from '@/engine/core/math';
import { createHullMask, signedHalfBreadth } from '@/engine/environment/hullMask';
import type { Vec2 } from '@/types/spatial';
import { compiled, SLUGS } from './helpers';

/**
 * Regression tests for sea water appearing inside the yacht. The ocean shader
 * discards a water fragment when |z| < signedHalfBreadth(x, y) in hull space,
 * so every enclosed space the sea surface could cut through must lie inside
 * that section, and the open sea beside and beyond the hull must not.
 */
describe('hull water exclusion', () => {
  for (const slug of SLUGS) {
    describe(slug, () => {
      const yacht = compiled(slug);
      const hull = yacht.hull;

      it('masks the sea out of every enclosed room the surface could reach', () => {
        let checked = 0;
        for (const deck of yacht.decks) {
          if (deck.def.outline.kind !== 'hull') continue;
          for (const room of deck.rooms) {
            if (!room.enclosed) continue;
            // Wave crests and buoyancy move the surface by about ±0.5 m around the waterline.
            const heights = [-0.5, 0, 0.5].filter((y) => y >= room.floorY + 0.02 && y <= room.ceilingY);
            if (!heights.length) continue;
            // What a visitor can see: the room inside its wall linings (0.12 m).
            const visible = insetConvex(room.polygon, 0.12);
            const samples: Vec2[] = [room.centroid, ...(visible.length >= 3 ? visible : [])];
            for (const y of heights) {
              for (const [x, z] of samples) {
                // The shader keeps water within its smallest margin (2.5 cm) of the hull line.
                expect(Math.abs(z) + 0.025, `${room.id} at (${x.toFixed(2)}, ${y}, ${z.toFixed(2)})`).toBeLessThan(signedHalfBreadth(hull, x, y));
                checked++;
              }
            }
          }
        }
        // Every yacht has accommodation below or at the waterline.
        expect(checked).toBeGreaterThan(0);
      });

      it('keeps the open sea beside, ahead of and astern of the hull', () => {
        const p = hull.params;
        for (let i = 1; i < 10; i++) {
          const x = hull.xAft + (p.length * i) / 10;
          expect(p.beam / 2 + 0.3).toBeGreaterThan(signedHalfBreadth(hull, x, 0));
        }
        expect(signedHalfBreadth(hull, hull.xFore + 2, 0)).toBeLessThan(0);
        expect(signedHalfBreadth(hull, hull.xAft - 2, 0)).toBeLessThan(0);
      });

      it('builds a mask texture covering the whole hull and the reach of the waves', () => {
        const mask = createHullMask(hull);
        expect(mask.x0).toBeLessThan(hull.xAft);
        expect(mask.x1).toBeGreaterThan(hull.xFore);
        expect(mask.y0).toBeLessThan(-0.6);
        expect(mask.y1).toBeGreaterThan(hull.params.freeboard);
        mask.dispose();
      });
    });
  }
});
