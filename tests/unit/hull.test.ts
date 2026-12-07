import { describe, expect, it } from 'vitest';
import { YACHT_LIST } from '@/data/yachts';
import { polygonSignedArea } from '@/engine/core/math';
import { HullModel } from '@/engine/geometry/hullModel';

describe('parametric hull model', () => {
  for (const yacht of YACHT_LIST) {
    describe(yacht.name, () => {
      const hull = new HullModel(yacht.hull);

      it('keeps the sheer above the keel along the whole length', () => {
        for (let i = 0; i <= 50; i++) {
          const s = i / 50;
          expect(hull.sheerY(s)).toBeGreaterThan(hull.keelY(s));
        }
      });

      it('reaches the specified beam and closes at the stem', () => {
        let max = 0;
        for (let i = 0; i <= 100; i++) max = Math.max(max, hull.halfBeam(i / 100));
        expect(max * 2).toBeCloseTo(yacht.hull.beam, 1);
        expect(hull.halfBeam(1)).toBeCloseTo(0, 5);
      });

      it('produces a counter-clockwise, sensible waterline outline', () => {
        const outline = hull.outline(0.1);
        expect(outline.length).toBeGreaterThan(10);
        expect(polygonSignedArea(outline)).toBeGreaterThan(0);
        const xs = outline.map((p) => p[0]);
        expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(yacht.hull.length * 0.7);
      });

      it('narrows toward the bow at the waterline', () => {
        const [x0, x1] = hull.extentAt(0);
        const mid = hull.halfWidthAt((x0 + x1) / 2, 0);
        const fwd = hull.halfWidthAt(x0 + (x1 - x0) * 0.9, 0);
        expect(fwd).toBeLessThan(mid);
      });

      it('insets outlines without self-intersection', () => {
        const inset = hull.outline(0.2, 0.3);
        expect(polygonSignedArea(inset)).toBeGreaterThan(0);
        expect(Math.abs(polygonSignedArea(inset))).toBeLessThan(Math.abs(polygonSignedArea(hull.outline(0.2))));
      });
    });
  }
});
