import { describe, expect, it } from 'vitest';
import { WalkthroughController } from '@/engine/controls/walkthroughController';
import { planTour } from '@/engine/controls/tour';
import { compiled } from './helpers';

const settings = { sensitivity: 1, invertY: false, reducedMotion: false };

describe('first-person walkthrough controller', () => {
  it('spawns in the requested room and tracks room changes', () => {
    const c = compiled('g60');
    const ctl = new WalkthroughController(c, 'g60', 'salon');
    expect(ctl.room?.id).toBe('salon');
    const seen: string[] = [];
    ctl.listeners.room = (_, room) => room && seen.push(room.id);
    expect(ctl.teleport('cinema')).toBe(true);
    expect(seen).toContain('cinema');
    expect(ctl.deckId).toBe('upper');
    ctl.dispose();
  });

  it('moves with keyboard input and keeps a constant eye height on a flat deck', () => {
    const c = compiled('g60');
    const ctl = new WalkthroughController(c, 'g60', 'salon');
    const start = { ...ctl.player };
    const eye = ctl.eyeY;
    window_keydown(ctl, 'KeyW');
    for (let i = 0; i < 60; i++) ctl.update(1 / 60, settings);
    expect(Math.hypot(ctl.player.x - start.x, ctl.player.z - start.z)).toBeGreaterThan(0.5);
    expect(ctl.eyeY).toBeCloseTo(eye, 3);
    ctl.dispose();
  });

  it('follows a planned path to another deck (tap-to-navigate)', async () => {
    const c = compiled('m32');
    const ctl = new WalkthroughController(c, 'm32', 'salon');
    const target = c.decks.flatMap((d) => d.rooms).find((r) => r.id === 'sky')!;
    const ok = await ctl.navigateTo({ deckId: target.deckId, x: target.spawn.at[0], z: target.spawn.at[1] });
    expect(ok).toBe(true);
    ctl.world.doorBlocking = () => false;
    for (let i = 0; i < 60 * 60 && ctl.path; i++) ctl.update(1 / 60, settings);
    expect(ctl.path).toBeNull();
    expect(ctl.deckId).toBe('upper');
    expect(ctl.room?.id).toBe('sky');
    ctl.dispose();
  });

  it('plans highlight and complete tours', () => {
    const c = compiled('x85');
    const short = planTour(c, 'highlights');
    const full = planTour(c, 'complete');
    expect(short.length).toBeGreaterThan(5);
    expect(full.length).toBeGreaterThan(short.length);
    expect(short.every((ch) => ch.caption.length > 20)).toBe(true);
  });
});

/** Simulates a held key through the controller's input layer. */
function window_keydown(ctl: WalkthroughController, code: string) {
  (ctl.input as unknown as { keys: Set<string> }).keys.add(code);
}
