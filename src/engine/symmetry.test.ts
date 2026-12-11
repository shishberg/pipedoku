import { describe, expect, it } from 'vitest';
import { hasPeriodicArms, hasTranslationSymmetry } from './symmetry';
import { baseGrid, mixedGrid } from './walk';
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

describe('hasPeriodicArms', () => {
  it('is true for the translation-symmetric base grid', () => {
    expect(hasPeriodicArms(baseGrid(), 16)).toBe(true);
  });

  it('is false for the mixed grid', () => {
    expect(hasPeriodicArms(mixedGrid(), 16)).toBe(false);
  });

  it('is true when only the east arms repeat', () => {
    const size = 2;
    // East arm (bit 2) is set in column 0 of both rows and clear in column 1; the other arms differ, so no translation preserves the tiles.
    const grid = [2 | 1, 0, 2 | 4, 8];
    expect(hasTranslationSymmetry(grid, size)).toBe(false);
    expect(hasPeriodicArms(grid, size)).toBe(true);
  });

  it('is false when no translation preserves the east arms or the south arms', () => {
    expect(hasPeriodicArms([0, 2, 4, 6, 0, 0, 4, 2, 6], 3)).toBe(false);
  });
});
