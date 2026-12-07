/**
 * 2.5D collision world for first-person exploration.
 *
 * Each deck is a horizontal plane with static collision segments (walls,
 * railings, furniture footprints, stair guards) stored in a spatial hash.
 * Doors add dynamic segments while closed. Stairs are ramps: inside a stair
 * footprint the player height follows the stair pitch and leaving through the
 * top or bottom edge moves the player to the connected deck.
 *
 * A dedicated physics engine (e.g. Rapier) is unnecessary here: this model is
 * exact for the generated architecture, has no WASM payload, runs in
 * microseconds and is fully unit-testable.
 */
import type { PlanRect, Vec2 } from '@/types/spatial';
import { closestPointOnSegment, pointInPolygon } from '../core/math';
import type { CollisionSegment, CompiledDeck, CompiledDoor, CompiledRoom, CompiledStair, CompiledYacht } from '../interiors/types';

export const PLAYER_RADIUS = 0.27;
export const EYE_HEIGHT = 1.62;

export interface PlayerState {
  x: number;
  z: number;
  deckId: string;
  /** Non-null while standing on a staircase. */
  stairId: string | null;
}

class SpatialHash {
  private readonly cells = new Map<string, CollisionSegment[]>();
  constructor(private readonly size = 2) {}

  insert(seg: CollisionSegment): void {
    const x0 = Math.floor(Math.min(seg.a[0], seg.b[0]) / this.size);
    const x1 = Math.floor(Math.max(seg.a[0], seg.b[0]) / this.size);
    const z0 = Math.floor(Math.min(seg.a[1], seg.b[1]) / this.size);
    const z1 = Math.floor(Math.max(seg.a[1], seg.b[1]) / this.size);
    for (let i = x0; i <= x1; i++) {
      for (let j = z0; j <= z1; j++) {
        const key = `${i},${j}`;
        let list = this.cells.get(key);
        if (!list) {
          list = [];
          this.cells.set(key, list);
        }
        list.push(seg);
      }
    }
  }

  query(x: number, z: number, radius: number, out: Set<CollisionSegment>): void {
    const x0 = Math.floor((x - radius) / this.size);
    const x1 = Math.floor((x + radius) / this.size);
    const z0 = Math.floor((z - radius) / this.size);
    const z1 = Math.floor((z + radius) / this.size);
    for (let i = x0; i <= x1; i++) {
      for (let j = z0; j <= z1; j++) {
        const list = this.cells.get(`${i},${j}`);
        if (list) for (const s of list) out.add(s);
      }
    }
  }
}

function inRect(p: Vec2, r: PlanRect, margin = 0): boolean {
  return p[0] > r[0] - margin && p[0] < r[1] + margin && p[1] > r[2] - margin && p[1] < r[3] + margin;
}

/** Signed progress along the climbing axis from the bottom edge (metres). */
export function stairProgress(stair: CompiledStair, p: Vec2): number {
  const b = stair.bottomEdge[0];
  return (p[0] - b[0]) * stair.axis[0] + (p[1] - b[1]) * stair.axis[1];
}

export class CollisionWorld {
  readonly yacht: CompiledYacht;
  private readonly hashes = new Map<string, SpatialHash>();
  private readonly doorsByDeck = new Map<string, CompiledDoor[]>();
  private readonly stairs = new Map<string, CompiledStair>();
  private readonly decks = new Map<string, CompiledDeck>();
  /** Returns true while a door blocks passage. */
  doorBlocking: (doorId: string) => boolean = () => true;

  constructor(yacht: CompiledYacht) {
    this.yacht = yacht;
    for (const deck of yacht.decks) {
      this.decks.set(deck.id, deck);
      const hash = new SpatialHash(2);
      for (const seg of deck.collision) hash.insert(seg);
      this.hashes.set(deck.id, hash);
      this.doorsByDeck.set(
        deck.id,
        deck.doors.filter((d) => !d.blocked && d.kind !== 'opening'),
      );
    }
    for (const s of yacht.stairs) this.stairs.set(s.id, s);
  }

  deck(id: string): CompiledDeck {
    return this.decks.get(id)!;
  }

  stair(id: string): CompiledStair | undefined {
    return this.stairs.get(id);
  }

  /** Height of the walking surface for a player state. */
  floorHeight(state: PlayerState): number {
    if (state.stairId) {
      const stair = this.stairs.get(state.stairId)!;
      const t = Math.min(1, Math.max(0, stairProgress(stair, [state.x, state.z]) / stair.run));
      return stair.bottomY + stair.rise * t;
    }
    return this.decks.get(state.deckId)!.floorY;
  }

  roomAt(state: PlayerState): CompiledRoom | null {
    const deckId = state.stairId ? this.effectiveDeck(state) : state.deckId;
    const deck = this.decks.get(deckId);
    if (!deck) return null;
    const p: Vec2 = [state.x, state.z];
    for (const room of deck.rooms) {
      const [x0, x1, z0, z1] = room.bounds;
      if (p[0] < x0 || p[0] > x1 || p[1] < z0 || p[1] > z1) continue;
      if (pointInPolygon(p, room.polygon)) return room;
    }
    return null;
  }

  /** On a stair, the deck the player is closer to. */
  effectiveDeck(state: PlayerState): string {
    if (!state.stairId) return state.deckId;
    const stair = this.stairs.get(state.stairId)!;
    return stairProgress(stair, [state.x, state.z]) / stair.run < 0.5 ? stair.lower : stair.upper;
  }

  private gather(state: PlayerState, p: Vec2, reach: number, out: Set<CollisionSegment>): void {
    out.clear();
    if (state.stairId) {
      const stair = this.stairs.get(state.stairId)!;
      for (const edge of stair.sideEdges) out.add({ a: edge[0], b: edge[1], kind: 'stair' });
      return;
    }
    this.hashes.get(state.deckId)?.query(p[0], p[1], reach, out);
    for (const door of this.doorsByDeck.get(state.deckId) ?? []) {
      if (!this.doorBlocking(door.id)) continue;
      const half = door.width / 2;
      out.add({
        a: [door.center[0] - door.dir[0] * half, door.center[1] - door.dir[1] * half],
        b: [door.center[0] + door.dir[0] * half, door.center[1] + door.dir[1] * half],
        kind: 'door',
        doorId: door.id,
      });
    }
  }

  private readonly scratch = new Set<CollisionSegment>();

  /**
   * Moves the player by (dx, dz) with sliding collision response and stair
   * transitions. Returns the new state (the input is not mutated).
   */
  move(state: PlayerState, dx: number, dz: number, radius = PLAYER_RADIUS): PlayerState {
    let s: PlayerState = { ...state };
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / (radius * 0.45)));
    const sx = dx / steps;
    const sz = dz / steps;
    for (let i = 0; i < steps; i++) {
      const prev: Vec2 = [s.x, s.z];
      let p: Vec2 = [s.x + sx, s.z + sz];
      for (let iter = 0; iter < 3; iter++) {
        this.gather(s, p, radius + 0.6, this.scratch);
        let moved = false;
        for (const seg of this.scratch) {
          const { point } = closestPointOnSegment(p, seg.a, seg.b);
          let nx = p[0] - point[0];
          let nz = p[1] - point[1];
          let d = Math.hypot(nx, nz);
          if (d >= radius) continue;
          if (d < 1e-6) {
            // Exactly on the segment: push back toward where we came from.
            nx = prev[0] - point[0];
            nz = prev[1] - point[1];
            d = Math.hypot(nx, nz) || 1;
            nx /= d;
            nz /= d;
            p = [point[0] + nx * radius, point[1] + nz * radius];
          } else {
            p = [p[0] + (nx / d) * (radius - d), p[1] + (nz / d) * (radius - d)];
          }
          moved = true;
        }
        if (!moved) break;
      }
      s = this.updateStair({ ...s, x: p[0], z: p[1] }, prev);
    }
    return s;
  }

  private updateStair(s: PlayerState, prev: Vec2): PlayerState {
    const p: Vec2 = [s.x, s.z];
    if (s.stairId) {
      const stair = this.stairs.get(s.stairId)!;
      const prog = stairProgress(stair, p);
      if (prog < 0) return { ...s, stairId: null, deckId: stair.lower };
      if (prog > stair.run) return { ...s, stairId: null, deckId: stair.upper };
      return s;
    }
    for (const stair of this.stairs.values()) {
      if (stair.lower !== s.deckId && stair.upper !== s.deckId) continue;
      if (!inRect(p, stair.rect)) continue;
      // Enter only through the open edge used on this deck.
      const prog = stairProgress(stair, p);
      const prevProg = stairProgress(stair, prev);
      if (stair.lower === s.deckId && prevProg <= 0.02 && prog > 0) return { ...s, stairId: stair.id };
      if (stair.upper === s.deckId && prevProg >= stair.run - 0.02 && prog < stair.run) return { ...s, stairId: stair.id };
    }
    return s;
  }

  /** Teleports to a room's spawn point. */
  spawnState(roomId: string): PlayerState | null {
    for (const deck of this.decks.values()) {
      const room = deck.rooms.find((r) => r.id === roomId);
      if (room) return { x: room.spawn.at[0], z: room.spawn.at[1], deckId: deck.id, stairId: null };
    }
    return null;
  }

  /** True if the point is free of static geometry on the given deck (used by tests and spawns). */
  isFree(deckId: string, p: Vec2, radius = PLAYER_RADIUS): boolean {
    const set = new Set<CollisionSegment>();
    this.hashes.get(deckId)?.query(p[0], p[1], radius + 0.5, set);
    for (const seg of set) {
      const { point } = closestPointOnSegment(p, seg.a, seg.b);
      if (Math.hypot(p[0] - point[0], p[1] - point[1]) < radius) return false;
    }
    return true;
  }
}
