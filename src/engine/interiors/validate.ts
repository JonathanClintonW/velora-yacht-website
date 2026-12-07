/**
 * Static layout validation. Run during compilation and asserted in unit tests
 * for every yacht so that data mistakes surface before they reach 3D.
 */
import { clipPolygonConvex, offsetPolygon, pointInPolygon, polygonArea, rectToPolygon } from '../core/math';
import type { CompiledYacht, LayoutIssue } from './types';

export function validateLayout(yacht: CompiledYacht): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const err = (code: string, message: string) => issues.push({ severity: 'error', code, message });
  const warn = (code: string, message: string) => issues.push({ severity: 'warning', code, message });

  const ids = new Set<string>();
  for (const deck of yacht.decks) {
    const grown = offsetPolygon(deck.outline, 0.12);
    for (const room of deck.rooms) {
      if (ids.has(room.id)) err('room-duplicate', `Duplicate room id ${room.id}`);
      ids.add(room.id);
      if (!room.def.clip) {
        const outside = room.polygon.filter((p) => !pointInPolygon(p, grown));
        if (outside.length) err('room-outside', `Room ${room.id} on ${deck.id} extends beyond the deck outline`);
      }
    }
    // Overlaps within a deck.
    for (let i = 0; i < deck.rooms.length; i++) {
      for (let j = i + 1; j < deck.rooms.length; j++) {
        const a = deck.rooms[i]!;
        const b = deck.rooms[j]!;
        if (a.bounds[1] <= b.bounds[0] || b.bounds[1] <= a.bounds[0] || a.bounds[3] <= b.bounds[2] || b.bounds[3] <= a.bounds[2]) continue;
        const overlap = polygonArea(clipPolygonConvex(a.polygon, b.polygon));
        if (overlap > 0.05) err('room-overlap', `Rooms ${a.id} and ${b.id} overlap by ${overlap.toFixed(2)} m²`);
      }
    }
  }

  // Vertical clearance between stacked decks.
  const holesByDeck = new Map(yacht.decks.map((d) => [d.id, d.holes]));
  for (const lower of yacht.decks) {
    for (const upper of yacht.decks) {
      if (upper.floorY <= lower.floorY) continue;
      for (const room of lower.rooms) {
        const required = room.enclosed ? room.ceilingY + 0.08 : lower.floorY + 1.95;
        if (upper.floorY >= required) continue;
        for (const other of upper.rooms) {
          let overlapPoly = clipPolygonConvex(room.polygon, other.polygon);
          let area = polygonArea(overlapPoly);
          if (area < 0.05) continue;
          for (const hole of holesByDeck.get(upper.id) ?? []) {
            const h = polygonArea(clipPolygonConvex(overlapPoly, rectToPolygon(hole)));
            area -= h;
          }
          if (area > 0.3) {
            err(
              'headroom',
              `Room ${room.id} (${lower.id}) collides with ${other.id} (${upper.id}) above: ${area.toFixed(2)} m² overlap with insufficient headroom`,
            );
          }
          overlapPoly = [];
        }
      }
    }
  }

  for (const stair of yacht.stairs) {
    if (stair.rise <= 0) err('stair-direction', `Stair ${stair.id} does not climb`);
    const angle = (Math.atan2(stair.rise, stair.run) * 180) / Math.PI;
    if (angle > 52) err('stair-steep', `Stair ${stair.id} is too steep (${angle.toFixed(0)}°)`);
    if (stair.width < 0.6) err('stair-narrow', `Stair ${stair.id} is narrower than 0.6 m`);
  }

  for (const deck of yacht.decks) {
    for (const door of deck.doors) {
      if (!door.left && !door.right) err('door-orphan', `Door ${door.id} connects no rooms`);
    }
    if (deck.rooms.length === 0) warn('deck-empty', `Deck ${deck.id} has no rooms`);
  }
  return issues;
}
