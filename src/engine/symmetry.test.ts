import { describe, expect, it } from 'vitest';
import { hasTranslationSymmetry } from './symmetry';
import { randomSolution } from './solver';
import { createRng } from './rng';
import { tilesOfClasses } from './tiles';

describe('hasTranslationSymmetry', () => {
  it('is true when every row is the previous row shifted one column', () => {
    const size = 4;
    const row = [1, 2, 4, 8];
    const grid = Array.from({ length: size * size }, (_, i) => row[(i % size + Math.floor(i / size)) % size]!);
    expect(hasTranslationSymmetry(grid, size)).toBe(true);
  });

  it('is true for a pure row repeat (dr = 1, dc = 0 on a grid of identical rows)', () => {
    const grid = Array.from({ length: 9 }, (_, i) => i % 3);
    expect(hasTranslationSymmetry(grid, 3)).toBe(true);
  });

  it('is false when every cell differs', () => {
    expect(hasTranslationSymmetry([0, 1, 2, 3, 4, 5, 6, 7, 8], 3)).toBe(false);
  });

  it('is false for a solution found by search that has none, true for one that has', () => {
    const spec = { size: 8, tiles: tilesOfClasses(['stub', 'T']) };
    const rng = createRng('symmetry-sample');
    const results = new Set<boolean>();
    for (let i = 0; i < 60; i++) results.add(hasTranslationSymmetry(randomSolution(spec, rng)!, 8));
    expect(results).toEqual(new Set([true, false]));
  });
});
