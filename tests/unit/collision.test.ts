import { describe, expect, it } from 'vitest';
import type { Vec2 } from '@/types/spatial';
import { pointInPolygon } from '@/engine/core/math';
import { CollisionWorld, PLAYER_RADIUS, stairProgress } from '@/engine/physics/collision';
import { solidIntervals, pointOnSegment } from '@/engine/interiors/walls';
import { compiled, SLUGS } from './helpers';

const signed = (p: Vec2, a: Vec2, n: Vec2) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1];

describe('collision world', () => {
  for (const slug of SLUGS) {
    const c = compiled(slug);
    const world = new CollisionWorld(c);

    it(`${slug}: walls cannot be walked through`, () => {
      let tested = 0;
      for (const deck of c.decks) {
        for (const wall of deck.walls) {
          if (wall.kind !== 'wall') continue;
          for (const [t0, t1] of solidIntervals(wall)) {
            if (t1 - t0 < 1.4 || tested > 25) continue;
            const mid = pointOnSegment(wall, (t0 + t1) / 2);
            for (const side of [1, -1]) {
              const n: Vec2 = [wall.normal[0] * side, wall.normal[1] * side];
              const start: Vec2 = [mid[0] + n[0] * 0.55, mid[1] + n[1] * 0.55];
              const room = deck.rooms.find((r) => pointInPolygon(start, r.polygon));
              if (!room || !world.isFree(deck.id, start)) continue;
              const end = world.move({ x: start[0], z: start[1], deckId: deck.id, stairId: null }, -n[0] * 1.6, -n[1] * 1.6);
              expect(signed([end.x, end.z], mid, n)).toBeGreaterThan(PLAYER_RADIUS * 0.9);
              tested++;
            }
          }
        }
      }
      expect(tested).toBeGreaterThan(3);
    });

    it(`${slug}: closed doors block and open doors let visitors through`, () => {
      let tested = 0;
      for (const deck of c.decks) {
        for (const door of deck.doors) {
          if (door.kind === 'opening' || door.blocked || tested >= 4) continue;
          const a: Vec2 = [door.center[0] + door.normal[0] * 0.7, door.center[1] + door.normal[1] * 0.7];
          const b: Vec2 = [door.center[0] - door.normal[0] * 0.7, door.center[1] - door.normal[1] * 0.7];
          if (!world.isFree(deck.id, a) || !world.isFree(deck.id, b)) continue;
          const state = { x: a[0], z: a[1], deckId: deck.id, stairId: null };
          world.doorBlocking = () => true;
          const blocked = world.move(state, -door.normal[0] * 1.4, -door.normal[1] * 1.4);
          expect(signed([blocked.x, blocked.z], door.center, door.normal)).toBeGreaterThan(0);
          world.doorBlocking = () => false;
          const passed = world.move(state, -door.normal[0] * 1.4, -door.normal[1] * 1.4);
          expect(signed([passed.x, passed.z], door.center, door.normal)).toBeLessThan(0);
          tested++;
        }
      }
      world.doorBlocking = () => true;
      expect(tested).toBeGreaterThan(0);
    });

    it(`${slug}: staircases carry visitors between decks`, () => {
      let tested = 0;
      for (const stair of c.stairs) {
        const bm: Vec2 = [(stair.bottomEdge[0][0] + stair.bottomEdge[1][0]) / 2, (stair.bottomEdge[0][1] + stair.bottomEdge[1][1]) / 2];
        const start: Vec2 = [bm[0] - stair.axis[0] * 0.35, bm[1] - stair.axis[1] * 0.35];
        if (!world.isFree(stair.lower, start, 0.2)) continue;
        let state = { x: start[0], z: start[1], deckId: stair.lower, stairId: null as string | null };
        const steps = 60;
        const total = stair.run + 1.2;
        let maxHeight = world.floorHeight(state);
        for (let i = 0; i < steps; i++) {
          state = world.move(state, (stair.axis[0] * total) / steps, (stair.axis[1] * total) / steps);
          maxHeight = Math.max(maxHeight, world.floorHeight(state));
        }
        expect(state.deckId).toBe(stair.upper);
        expect(state.stairId).toBeNull();
        expect(world.floorHeight(state)).toBeCloseTo(stair.topY, 5);
        expect(maxHeight).toBeCloseTo(stair.topY, 5);
        // And back down again.
        for (let i = 0; i < steps; i++) state = world.move(state, (-stair.axis[0] * total) / steps, (-stair.axis[1] * total) / steps);
        expect(state.deckId).toBe(stair.lower);
        expect(stairProgress(stair, [state.x, state.z])).toBeLessThan(0);
        tested++;
      }
      expect(tested).toBeGreaterThan(0);
    });
  }
});
