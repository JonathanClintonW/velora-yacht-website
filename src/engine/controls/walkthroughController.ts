/**
 * First-person walkthrough runtime (framework-agnostic).
 *
 * Owns the player state and drives it from input, tap-to-navigate paths or
 * the guided-tour director, always through the collision world so the camera
 * can never pass through walls, furniture, closed doors or deck edges.
 */
import type { Vec2 } from '@/types/spatial';
import type { YachtSlug } from '@/types/yacht';
import { angleDelta, clamp, dampAngle } from '../core/math';
import type { CompiledRoom, CompiledYacht, Interactable } from '../interiors/types';
import { CollisionWorld, EYE_HEIGHT, type PlayerState } from '../physics/collision';
import type { NavPoint } from '../physics/navigation';
import { NavigationClient } from '../physics/navigationClient';
import { InputController } from './input';
import { chapterDwell, planTour, type TourChapter, type TourLength } from './tour';

export const WALK_SPEED = 1.55;
export const RUN_SPEED = 3.3;
export const TOUR_SPEED = 1.25;

export interface WalkSettings {
  sensitivity: number;
  invertY: boolean;
  reducedMotion: boolean;
}

export interface TourState {
  length: TourLength;
  chapters: TourChapter[];
  index: number;
  phase: 'travel' | 'dwell' | 'done';
  playing: boolean;
  dwell: number;
  elapsed: number;
}

export interface WalkListener {
  room?: (deckId: string, room: CompiledRoom | null) => void;
  tour?: (tour: TourState | null) => void;
  interrupt?: () => void;
  doorNeeded?: (doorId: string) => void;
}

export class WalkthroughController {
  readonly yacht: CompiledYacht;
  readonly world: CollisionWorld;
  readonly nav: NavigationClient;
  readonly input = new InputController();
  player: PlayerState;
  yaw = 0;
  pitch = 0;
  eyeY = 0;
  private bob = 0;
  path: NavPoint[] | null = null;
  private pathIndex = 0;
  tour: TourState | null = null;
  private lastRoom: string | null = null;
  private lastDeck: string | null = null;
  private targetYaw: number | null = null;
  listeners: WalkListener = {};
  private pathToken = 0;

  constructor(yacht: CompiledYacht, slug: YachtSlug, startRoom?: string | null) {
    this.yacht = yacht;
    this.world = new CollisionWorld(yacht);
    this.nav = new NavigationClient(slug, yacht);
    const rooms = yacht.decks.flatMap((d) => d.rooms);
    const first =
      (startRoom ? rooms.find((r) => r.id === startRoom) : undefined) ??
      rooms.find((r) => ['aft-deck', 'cockpit', 'pool-deck'].includes(r.kind)) ??
      rooms[0]!;
    this.player = { x: first.spawn.at[0], z: first.spawn.at[1], deckId: first.deckId, stairId: null };
    this.yaw = first.spawn.yaw;
    this.eyeY = this.world.floorHeight(this.player) + EYE_HEIGHT;
    this.input.onActivity = () => {
      if (this.tour && this.tour.phase !== 'done') {
        this.stopTour();
        this.listeners.interrupt?.();
      }
      if (this.path) this.path = null;
    };
  }

  dispose(): void {
    this.input.detach();
    this.nav.dispose();
  }

  get room(): CompiledRoom | null {
    return this.world.roomAt(this.player);
  }

  get deckId(): string {
    return this.world.effectiveDeck(this.player);
  }

  teleport(roomId: string, yaw?: number): boolean {
    const state = this.world.spawnState(roomId);
    if (!state) return false;
    const room = this.yacht.decks.flatMap((d) => d.rooms).find((r) => r.id === roomId)!;
    this.player = state;
    this.yaw = yaw ?? room.spawn.yaw;
    this.pitch = 0;
    this.path = null;
    this.eyeY = this.world.floorHeight(state) + EYE_HEIGHT;
    this.emitRoom();
    return true;
  }

  /** Plans a walking path (in a worker) and follows it. */
  async navigateTo(target: NavPoint): Promise<boolean> {
    const token = ++this.pathToken;
    const from: NavPoint = { deckId: this.deckId, x: this.player.x, z: this.player.z };
    const path = await this.nav.path(from, target);
    if (token !== this.pathToken) return false;
    if (!path || path.length < 1) return false;
    this.path = path;
    this.pathIndex = 0;
    return true;
  }

  cancelPath(): void {
    this.pathToken++;
    this.path = null;
  }

  /* ------------------------------ Tour ------------------------------ */

  startTour(length: TourLength): void {
    const chapters = planTour(this.yacht, length);
    if (!chapters.length) return;
    this.tour = { length, chapters, index: 0, phase: 'travel', playing: true, dwell: chapterDwell(chapters[0]!), elapsed: 0 };
    void this.travelToChapter(0, false);
    this.listeners.tour?.(this.tour);
  }

  stopTour(): void {
    this.tour = null;
    this.cancelPath();
    this.targetYaw = null;
    this.listeners.tour?.(null);
  }

  setTourPlaying(playing: boolean): void {
    if (!this.tour) return;
    this.tour.playing = playing;
    this.listeners.tour?.(this.tour);
  }

  gotoChapter(index: number, instant = false): void {
    if (!this.tour) return;
    const i = clamp(index, 0, this.tour.chapters.length - 1);
    void this.travelToChapter(i, instant);
  }

  private async travelToChapter(index: number, instant: boolean): Promise<void> {
    if (!this.tour) return;
    const chapter = this.tour.chapters[index]!;
    this.tour.index = index;
    this.tour.elapsed = 0;
    this.tour.dwell = chapterDwell(chapter);
    this.listeners.tour?.(this.tour);
    if (instant) {
      this.teleport(chapter.roomId);
      this.faceTowards(chapter.lookAt, true);
      this.tour.phase = 'dwell';
      this.listeners.tour?.(this.tour);
      return;
    }
    this.tour.phase = 'travel';
    const ok = await this.navigateTo({ deckId: chapter.deckId, x: chapter.viewpoint[0], z: chapter.viewpoint[1] });
    if (!ok && this.tour) {
      // Unreachable by walking (should not happen): fall back to a cut.
      this.teleport(chapter.roomId);
      this.tour.phase = 'dwell';
      this.listeners.tour?.(this.tour);
    }
  }

  private faceTowards(p: Vec2, instant = false): void {
    const yaw = Math.atan2(p[1] - this.player.z, p[0] - this.player.x);
    if (instant) this.yaw = yaw;
    else this.targetYaw = yaw;
  }

  /* ----------------------------- Update ----------------------------- */

  update(dt: number, settings: WalkSettings): void {
    const step = Math.min(dt, 0.05);
    const input = this.input.read();
    const sens = 0.0022 * settings.sensitivity;
    this.yaw += input.lookX * sens;
    this.pitch = clamp(this.pitch - input.lookY * sens * (settings.invertY ? -1 : 1), -1.3, 1.3);

    let moveX = 0;
    let moveZ = 0;
    let speed = input.run ? RUN_SPEED : WALK_SPEED;
    if (this.path) {
      const target = this.path[this.pathIndex]!;
      const dx = target.x - this.player.x;
      const dz = target.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      const arrived = dist < 0.28 && (target.deckId === this.deckId || this.player.stairId !== null);
      if (arrived) {
        this.pathIndex++;
        if (this.pathIndex >= this.path.length) this.path = null;
      } else {
        moveX = dx / (dist || 1);
        moveZ = dz / (dist || 1);
        speed = this.tour ? TOUR_SPEED : WALK_SPEED * 1.1;
        // Turn smoothly toward the walking direction.
        this.yaw = dampAngle(this.yaw, Math.atan2(moveZ, moveX), 3.2, step);
        if (!this.tour) this.pitch = this.pitch * (1 - step * 2);
        this.openDoorsAhead();
      }
    } else if (Math.abs(input.forward) > 0.01 || Math.abs(input.strafe) > 0.01) {
      const fx = Math.cos(this.yaw);
      const fz = Math.sin(this.yaw);
      moveX = fx * input.forward + -fz * input.strafe;
      moveZ = fz * input.forward + fx * input.strafe;
      const len = Math.hypot(moveX, moveZ);
      if (len > 1) {
        moveX /= len;
        moveZ /= len;
      }
    }

    if (this.targetYaw !== null) {
      this.yaw = dampAngle(this.yaw, this.targetYaw, 2.4, step);
      if (Math.abs(angleDelta(this.yaw, this.targetYaw)) < 0.01) this.targetYaw = null;
    }

    const moving = Math.hypot(moveX, moveZ) > 0.01;
    if (moving) this.player = this.world.move(this.player, moveX * speed * step, moveZ * speed * step);

    // Eye height follows floors and stairs smoothly.
    const floor = this.world.floorHeight(this.player);
    const target = floor + EYE_HEIGHT;
    this.eyeY += (target - this.eyeY) * (1 - Math.exp(-step * 12));
    if (Math.abs(target - this.eyeY) > 2.5) this.eyeY = target;
    this.bob = moving && !settings.reducedMotion ? this.bob + step * speed * 5.2 : this.bob * 0.9;

    // Tour director.
    if (this.tour && this.tour.playing) {
      if (this.tour.phase === 'travel' && !this.path) {
        this.tour.phase = 'dwell';
        this.faceTowards(this.tour.chapters[this.tour.index]!.lookAt);
        this.listeners.tour?.(this.tour);
      } else if (this.tour.phase === 'dwell') {
        this.tour.elapsed += step;
        if (this.tour.elapsed >= this.tour.dwell) {
          if (this.tour.index + 1 < this.tour.chapters.length) void this.travelToChapter(this.tour.index + 1, settings.reducedMotion);
          else {
            this.tour.phase = 'done';
            this.tour.playing = false;
            this.listeners.tour?.(this.tour);
          }
        }
      }
    }
    this.emitRoom();
  }

  /** Vertical head-bob offset for the camera. */
  get bobOffset(): number {
    return Math.sin(this.bob) * 0.025;
  }

  private emitRoom(): void {
    const room = this.room;
    const deck = this.deckId;
    if (room?.id !== this.lastRoom || deck !== this.lastDeck) {
      this.lastRoom = room?.id ?? null;
      this.lastDeck = deck;
      this.listeners.room?.(deck, room);
    }
  }

  private openDoorsAhead(): void {
    const deck = this.world.deck(this.player.deckId);
    for (const door of deck.doors) {
      if (door.kind === 'opening' || door.blocked) continue;
      const d = Math.hypot(door.center[0] - this.player.x, door.center[1] - this.player.z);
      if (d < 1.4 && this.world.doorBlocking(door.id)) this.listeners.doorNeeded?.(door.id);
    }
  }

  /** The interactable the visitor is looking at (within reach), if any. */
  focusTarget(interactables: Interactable[]): Interactable | null {
    const deck = this.deckId;
    let best: Interactable | null = null;
    let bestScore = -Infinity;
    const fx = Math.cos(this.yaw);
    const fz = Math.sin(this.yaw);
    for (const it of interactables) {
      if (it.deckId !== deck && it.kind !== 'opening') continue;
      const dx = it.position[0] - this.player.x;
      const dz = it.position[2] - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > it.radius) continue;
      const facing = dist < 0.6 ? 1 : (dx * fx + dz * fz) / (dist || 1);
      if (facing < 0.35) continue;
      const score = facing * 2 - dist / it.radius + (it.kind === 'door' ? 0.4 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = it;
      }
    }
    return best;
  }
}
