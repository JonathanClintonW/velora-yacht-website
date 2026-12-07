import { describe, expect, it } from 'vitest';
import { assessDevice } from '@/engine/optimization/deviceProfile';
import { FrameMonitor } from '@/engine/optimization/frameMonitor';
import { QUALITY, QUALITY_TIERS } from '@/engine/optimization/quality';

const run = (m: FrameMonitor, ms: number, seconds: number) => {
  const decisions = [];
  for (let t = 0; t < seconds; t += ms / 1000) {
    const d = m.sample(ms / 1000);
    if (d.change !== 'none') decisions.push(d);
  }
  return decisions;
};

describe('adaptive quality with hysteresis', () => {
  it('downgrades after sustained slow frames', () => {
    const m = new FrameMonitor('high');
    const d = run(m, 40, 6);
    expect(d[0]?.change).toBe('down');
    expect(m.currentTier).not.toBe('high');
  });

  it('ignores brief frame-time spikes', () => {
    const m = new FrameMonitor('high');
    for (let i = 0; i < 400; i++) m.sample(i % 50 === 0 ? 0.12 : 1 / 60);
    expect(m.currentTier).toBe('high');
  });

  it('upgrades only after a long period of headroom and never flip-flops', () => {
    const m = new FrameMonitor('low');
    expect(run(m, 8, 5)).toHaveLength(0);
    const ups = run(m, 8, 20);
    expect(ups[0]?.change).toBe('up');
    // Slow again → down; the next upgrade then needs twice as long.
    run(m, 45, 8);
    const tierAfterDown = m.currentTier;
    expect(run(m, 8, 12).filter((d) => d.change === 'up')).toHaveLength(0);
    expect(m.currentTier).toBe(tierAfterDown);
  });

  it('defines strictly increasing budgets across tiers', () => {
    for (let i = 1; i < QUALITY_TIERS.length; i++) {
      const a = QUALITY[QUALITY_TIERS[i - 1]!];
      const b = QUALITY[QUALITY_TIERS[i]!];
      expect(b.waterSegments).toBeGreaterThan(a.waterSegments);
      expect(b.textureSize).toBeGreaterThanOrEqual(a.textureSize);
      expect(b.drawDistance).toBeGreaterThan(a.drawDistance);
    }
  });

  it('assesses devices conservatively', () => {
    const base = { webgl2: true, renderer: 'ANGLE (Intel UHD Graphics)', cores: 8, memoryGb: 8, touch: false, screenPixels: 2_000_000, dpr: 1, saveData: false, reducedMotion: false, maxTextureSize: 16384 };
    expect(assessDevice(base).tier).toBe('high');
    expect(assessDevice({ ...base, webgl2: false }).recommendLite).toBe(true);
    expect(assessDevice({ ...base, renderer: 'SwiftShader', cores: 2 }).tier).toBe('low');
    expect(assessDevice({ ...base, renderer: 'NVIDIA GeForce RTX 4080' }).tier).toBe('ultra');
  });
});
