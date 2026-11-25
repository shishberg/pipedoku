import { describe, expect, it } from 'vitest';
import { TIERS, TIER_IDS, tierTileSets } from './tiers';

describe('tier specs', () => {
  for (const tier of TIER_IDS) {
    it(`${tier}: every set has exactly size tiles`, () => {
      for (const tiles of tierTileSets(tier)) expect(tiles).toHaveLength(TIERS[tier].size);
    });

    it(`${tier}: no two sets are the same`, () => {
      const keys = TIERS[tier].sets.map((s) => [...s].sort().join('+'));
      expect(new Set(keys).size).toBe(keys.length);
    });
  }

  it('lists the four tiers from easiest to hardest', () => {
    expect([...TIER_IDS]).toEqual(['easy', 'medium', 'hard', 'expert']);
  });

  it('adds the agree rule in Medium, the subset rule in Expert, and uses the probe rule in no tier', () => {
    expect(TIERS.easy.rules).toEqual(['edge', 'single', 'hidden']);
    expect(TIERS.medium.rules).toEqual(['edge', 'single', 'hidden', 'agree']);
    expect(TIERS.hard.rules).toEqual(['edge', 'single', 'hidden', 'agree']);
    expect(TIERS.expert.rules).toEqual(['edge', 'single', 'hidden', 'agree', 'subset']);
    for (const tier of TIER_IDS) expect(TIERS[tier].rules).not.toContain('probe');
  });

  it('sizes the tiers 8, 8, 9, 10', () => {
    expect(TIER_IDS.map((t) => TIERS[t].size)).toEqual([8, 8, 9, 10]);
  });

  it('gives Medium the same sets as Easy, with no givens floor', () => {
    expect(TIERS.medium.sets).toEqual(TIERS.easy.sets);
    expect(TIERS.easy.minGivens).toBe(14);
    expect(TIERS.medium.minGivens).toBe(0);
    expect(TIERS.hard.minGivens).toBe(0);
    expect(TIERS.expert.minGivens).toBe(0);
  });

  it('gives Hard three-class sets of 9 tiles and Expert the sets of 10 tiles', () => {
    expect(TIERS.hard.sets).toEqual([
      ['empty', 'stub', 'L'],
      ['empty', 'L', 'T'],
      ['cross', 'stub', 'L'],
      ['cross', 'L', 'T'],
    ]);
    expect(TIERS.expert.sets).toEqual([
      ['straight', 'stub', 'L'],
      ['straight', 'L', 'T'],
      ['empty', 'cross', 'stub', 'L'],
      ['empty', 'cross', 'L', 'T'],
    ]);
  });
});
