import { describe, expect, it } from 'vitest';
import { countSolutions, randomSolution, solve, SOLVE_BUDGET } from './solver';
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
    for (const id of TIER_IDS) {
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

  describe('solve', () => {
    const spec = { size: 4, tiles: tilesOfClasses(['L']) };

    it('returns the solution when there is exactly one', () => {
      const full = randomSolution(spec, createRng('solve-unique'))!;
      expect(solve(spec, full)).toEqual(full);
    });

    it('returns null when there are several solutions', () => {
      expect(solve(spec, none(4))).toBeNull();
    });

    it('returns null when the search runs out of its node budget, however the search would end', () => {
      const big = { size: 12, tiles: [1, 2, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15] };
      const start = performance.now();
      expect(solve(big, none(12), 10)).toBeNull();
      expect(performance.now() - start).toBeLessThan(500);
    });

    it('finishes a near-empty 12x12 board within the default budget in under 500 ms', () => {
      const big = { size: 12, tiles: [1, 2, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15] };
      const start = performance.now();
      solve(big, none(12), SOLVE_BUDGET);
      expect(performance.now() - start).toBeLessThan(500);
    });

    it('returns null when there is no solution', () => {
      const wrong = randomSolution(spec, createRng('solve-none'))!.slice();
      wrong[1] = wrong[0]!;
      expect(solve(spec, wrong)).toBeNull();
    });
  });
});
