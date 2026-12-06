import { describe, expect, it } from 'vitest';
import { countSolutions, randomCompletion, randomSolution } from './solver';
import { tilesOfClasses } from './tiles';
import { createRng } from './rng';
import { TIERS, TIER_IDS, tierTileSets } from './tiers';

const none = (n: number) => new Array<number | null>(n * n).fill(null);

describe('solver', () => {
  it('counts exactly 16 solutions for 4x4 with only the L tiles', () => {
    const spec = { size: 4, tiles: tilesOfClasses(['L']) };
    expect(countSolutions(spec, none(4), 1000)).toBe(16);
  });

  it('finds 0 solutions for 7x7 with empty+straight+T', () => {
    const spec = { size: 7, tiles: tilesOfClasses(['empty', 'straight', 'T']) };
    expect(countSolutions(spec, none(7), 2)).toBe(0);
  });

  it('stops counting at the limit', () => {
    const spec = { size: 4, tiles: tilesOfClasses(['L']) };
    expect(countSolutions(spec, none(4), 2)).toBe(2);
  });

  it('respects givens', () => {
    const spec = { size: 4, tiles: tilesOfClasses(['L']) };
    const givens = none(4);
    givens[0] = 3;
    expect(countSolutions(spec, givens, 1000)).toBe(4);
  });

  it('randomSolution is deterministic per seed and counts as exactly one solution when fully given', () => {
    for (const id of TIER_IDS.filter((t) => TIERS[t].solution === 'search')) {
      for (const tiles of tierTileSets(id)) {
        const spec = { size: TIERS[id].size, tiles };
        const a = randomSolution(spec, createRng('s1'));
        const b = randomSolution(spec, createRng('s1'));
        expect(a).toEqual(b);
        expect(a).not.toBeNull();
        expect(countSolutions(spec, a!, 2)).toBe(1);
      }
    }
  });

  it('randomSolution varies with the seed', () => {
    const spec = { size: 8, tiles: tilesOfClasses(['L', 'T']) };
    const seen = new Set<string>();
    for (let i = 0; i < 5; i++) seen.add(JSON.stringify(randomSolution(spec, createRng('v' + i))));
    expect(seen.size).toBeGreaterThan(1);
  });

  describe('randomCompletion', () => {
    const spec = { size: 4, tiles: tilesOfClasses(['L']) };
    const givens = (): (number | null)[] => {
      const g = none(4);
      g[0] = 3;
      g[5] = 6;
      return g;
    };

    it('returns a full solution that keeps the givens', () => {
      const g = givens();
      const done = randomCompletion(spec, g, createRng('c1'), 1000)!;
      expect(done).not.toBeNull();
      expect(done[0]).toBe(3);
      expect(done[5]).toBe(6);
      expect(countSolutions(spec, done, 2)).toBe(1);
    });

    it('is deterministic per seed and varies with it', () => {
      expect(randomCompletion(spec, givens(), createRng('c1'), 1000)).toEqual(randomCompletion(spec, givens(), createRng('c1'), 1000));
      const seen = new Set<string>();
      for (let i = 0; i < 8; i++) seen.add(JSON.stringify(randomCompletion(spec, none(4), createRng(`v${i}`), 1000)));
      expect(seen.size).toBeGreaterThan(1);
    });

    it('returns null when the givens cannot be completed', () => {
      const g = none(4);
      g[0] = 3;
      g[1] = 3;
      expect(randomCompletion(spec, g, createRng('c1'), 1000)).toBeNull();
    });

    it('returns null when the node limit is reached first', () => {
      expect(randomCompletion(spec, none(4), createRng('c1'), 0)).toBeNull();
    });
  });
});
