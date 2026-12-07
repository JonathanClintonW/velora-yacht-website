/**
 * Adaptive quality governor based on sustained frame-time measurements with
 * hysteresis. Downgrades quickly when frames are consistently slow, upgrades
 * only after a long period of headroom, and backs off further after each
 * oscillation so the quality never "flickers" between tiers.
 */
import { QUALITY_TIERS, stepTier, type QualityTier } from './quality';

export interface FrameMonitorOptions {
  /** Target frame time in ms (16.7 for 60 fps). */
  targetMs?: number;
  /** Average frame time above this ratio of the target triggers a downgrade. */
  downgradeRatio?: number;
  /** Average frame time below this ratio of the target allows an upgrade. */
  upgradeRatio?: number;
  /** Seconds of sustained slowness before downgrading. */
  downgradeAfter?: number;
  /** Seconds of sustained headroom before upgrading. */
  upgradeAfter?: number;
  /** Minimum seconds between any two tier changes. */
  cooldown?: number;
  minTier?: QualityTier;
  maxTier?: QualityTier;
}

export type FrameDecision = { change: 'none' } | { change: 'down' | 'up'; tier: QualityTier; reason: string };

export class FrameMonitor {
  private readonly opts: Required<FrameMonitorOptions>;
  private tier: QualityTier;
  private slowTime = 0;
  private fastTime = 0;
  private sinceChange = 0;
  private emaMs: number;
  private oscillations = 0;
  private lastDirection: 'up' | 'down' | null = null;
  private sampleCount = 0;

  constructor(initial: QualityTier, options: FrameMonitorOptions = {}) {
    this.opts = {
      targetMs: options.targetMs ?? 1000 / 60,
      downgradeRatio: options.downgradeRatio ?? 1.45,
      upgradeRatio: options.upgradeRatio ?? 0.72,
      downgradeAfter: options.downgradeAfter ?? 2.5,
      upgradeAfter: options.upgradeAfter ?? 10,
      cooldown: options.cooldown ?? 4,
      minTier: options.minTier ?? 'low',
      maxTier: options.maxTier ?? 'ultra',
    };
    this.tier = initial;
    this.emaMs = this.opts.targetMs;
  }

  get currentTier(): QualityTier {
    return this.tier;
  }

  get averageMs(): number {
    return this.emaMs;
  }

  get fps(): number {
    return 1000 / this.emaMs;
  }

  /** Feed one frame delta (seconds). Returns a decision when the tier should change. */
  sample(deltaSeconds: number): FrameDecision {
    // Ignore pathological deltas (tab switches, breakpoints, first frame).
    if (!(deltaSeconds > 0) || deltaSeconds > 0.5) return { change: 'none' };
    const ms = deltaSeconds * 1000;
    this.sampleCount++;
    const alpha = 0.06;
    this.emaMs = this.emaMs + (ms - this.emaMs) * alpha;
    this.sinceChange += deltaSeconds;
    if (this.sampleCount < 30) return { change: 'none' };

    const { targetMs, downgradeRatio, upgradeRatio } = this.opts;
    if (this.emaMs > targetMs * downgradeRatio) {
      this.slowTime += deltaSeconds;
      this.fastTime = 0;
    } else if (this.emaMs < targetMs * upgradeRatio) {
      this.fastTime += deltaSeconds;
      this.slowTime = Math.max(0, this.slowTime - deltaSeconds);
    } else {
      this.slowTime = Math.max(0, this.slowTime - deltaSeconds * 0.5);
      this.fastTime = Math.max(0, this.fastTime - deltaSeconds * 0.5);
    }

    if (this.sinceChange < this.opts.cooldown) return { change: 'none' };
    const minI = QUALITY_TIERS.indexOf(this.opts.minTier);
    const maxI = QUALITY_TIERS.indexOf(this.opts.maxTier);
    const i = QUALITY_TIERS.indexOf(this.tier);

    if (this.slowTime >= this.opts.downgradeAfter && i > minI) {
      return this.apply('down', `average frame time ${this.emaMs.toFixed(1)} ms`);
    }
    // Each oscillation doubles the headroom period required before upgrading.
    const upgradeAfter = this.opts.upgradeAfter * Math.pow(2, this.oscillations);
    if (this.fastTime >= upgradeAfter && i < maxI) {
      return this.apply('up', `sustained headroom (${this.emaMs.toFixed(1)} ms)`);
    }
    return { change: 'none' };
  }

  private apply(direction: 'up' | 'down', reason: string): FrameDecision {
    if (this.lastDirection && this.lastDirection !== direction) this.oscillations = Math.min(4, this.oscillations + 1);
    this.lastDirection = direction;
    this.tier = stepTier(this.tier, direction === 'down' ? -1 : 1);
    this.slowTime = 0;
    this.fastTime = 0;
    this.sinceChange = 0;
    // Reset the average to the target so the new tier is judged on fresh data.
    this.emaMs = this.opts.targetMs;
    this.sampleCount = 0;
    return { change: direction, tier: this.tier, reason };
  }

  reset(tier: QualityTier): void {
    this.tier = tier;
    this.slowTime = 0;
    this.fastTime = 0;
    this.sinceChange = 0;
    this.sampleCount = 0;
    this.emaMs = this.opts.targetMs;
  }
}
