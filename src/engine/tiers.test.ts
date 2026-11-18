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
});
