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

  it('allows the subset rule from Hard and the probe rule only in Expert', () => {
    expect(TIERS.easy.rules).toEqual(['edge', 'single', 'hidden']);
    expect(TIERS.medium.rules).toEqual(['edge', 'single', 'hidden', 'agree']);
    expect(TIERS.hard.rules).toEqual(['edge', 'single', 'hidden', 'agree', 'subset']);
    expect(TIERS.expert.rules).toEqual(['edge', 'single', 'hidden', 'agree', 'subset', 'probe']);
  });

  it('keeps Medium and Hard sizes and gives Expert the same size, sets and floor as Hard', () => {
    expect(TIERS.medium.size).toBe(9);
    expect(TIERS.hard.size).toBe(10);
    expect(TIERS.expert.size).toBe(10);
    expect(TIERS.expert.sets).toEqual(TIERS.hard.sets);
    expect(TIERS.expert.minGivens).toBe(0);
  });
});
