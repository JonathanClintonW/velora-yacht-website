import { describe, expect, it } from 'vitest';
import { YACHT_LIST } from '@/data/yachts';
import { recommend } from '@/utils/recommend';

describe('personalised recommendations', () => {
  it('ranks the explorer first for expeditions', () => {
    const r = recommend(YACHT_LIST, { guests: 8, usage: 'expedition', budget: 0, priority: 'range', crewed: 'full-crew' });
    expect(r[0]!.yacht.slug).toBe('e42');
  });

  it('ranks the sport yacht first for owner-operated performance', () => {
    const r = recommend(YACHT_LIST, { guests: 4, usage: 'performance', budget: 5_000_000, priority: 'speed', crewed: 'owner-operated' });
    expect(r[0]!.yacht.slug).toBe('s18');
  });

  it('prefers large yachts for big entertaining groups', () => {
    const r = recommend(YACHT_LIST, { guests: 14, usage: 'entertaining', budget: 0, priority: 'entertainment', crewed: 'full-crew' });
    expect(['x85', 'g60']).toContain(r[0]!.yacht.slug);
    expect(r.find((x) => x.yacht.slug === 's18')!.caveats.length).toBeGreaterThan(0);
  });

  it('returns bounded scores with explanations', () => {
    const r = recommend(YACHT_LIST, { guests: 8, usage: 'family', budget: 20_000_000, priority: 'space', crewed: 'small-crew' });
    expect(r).toHaveLength(6);
    for (const x of r) {
      expect(x.score).toBeGreaterThanOrEqual(0);
      expect(x.score).toBeLessThanOrEqual(100);
    }
    expect(r[0]!.reasons.length).toBeGreaterThan(0);
  });
});
