import { describe, expect, it } from 'vitest';
import { createRng } from './rng';
import { countSolutions } from './solver';
import { hasTranslationSymmetry } from './symmetry';
import type { Puzzle } from './puzzle';
import { initialBoard } from './board';
import { validate } from './validate';
import { diagonalPairs, echo } from './echo';
import { generateDaily } from './daily';
import { hasPeriodicArms } from './symmetry';
import { armWalkedSolution, baseGrid, mixedGrid, steerAccepts, symmetrize, walkedSolution, WALK_SIZE, type Symmetry } from './walk';

const spec = { size: WALK_SIZE, tiles: Array.from({ length: 16 }, (_, i) => i) };
const solvedFor = (grid: readonly number[]): boolean => {
  const puzzle: Puzzle = { tier: 'nightmare', size: WALK_SIZE, tiles: spec.tiles, givens: [...grid] };
  return validate(puzzle, initialBoard(puzzle)).solved;
};

describe('symmetrize', () => {
  const base = baseGrid();

  it('keeps the base grid a solution under each of the 8 square symmetries, with and without the complement', () => {
    for (let square = 0; square < 8; square++) {
      for (const complement of [false, true]) {
        const moved = symmetrize(base, { dr: 0, dc: 0, square, complement });
        expect(solvedFor(moved), `square ${square}, complement ${complement}`).toBe(true);
      }
    }
  });

  it('keeps it a solution under translations, alone and with the other symmetries', () => {
    for (const [dr, dc, square, complement] of [[1, 0, 0, false], [0, 5, 0, false], [15, 15, 0, false], [7, 11, 5, true], [3, 9, 6, false], [12, 2, 3, true]] as const) {
      expect(solvedFor(symmetrize(base, { dr, dc, square, complement })), `${dr},${dc},${square},${complement}`).toBe(true);
    }
  });

  it('gives 8 square symmetries that move the grid differently', () => {
    const results = new Set<string>();
    for (let square = 0; square < 8; square++) results.add(symmetrize(base, { dr: 0, dc: 0, square, complement: false }).join(','));
    expect(results.size).toBeGreaterThan(1);
    expect(symmetrize(base, { dr: 0, dc: 0, square: 0, complement: false })).toEqual(base);
  });

  it('translates every cell by (dr, dc) with wraparound', () => {
    const sym: Symmetry = { dr: 2, dc: 3, square: 0, complement: false };
    const moved = symmetrize(base, sym);
    expect(moved[(2 % 16) * 16 + 3]).toBe(base[0]);
    expect(moved[0]).toBe(base[14 * 16 + 13]);
  });

  it('flips every arm of every tile under the complement', () => {
    const moved = symmetrize(base, { dr: 0, dc: 0, square: 0, complement: true });
    expect(moved).toEqual(base.map((t) => 15 - t));
  });
});

describe('walk', () => {
  it('starts from a valid 16x16 solution that uses every tile once per row and column', () => {
    const base = baseGrid();
    expect(base).toHaveLength(256);
    expect(countSolutions(spec, base, 2)).toBe(1);
    expect(hasTranslationSymmetry(base, 16)).toBe(true);
  });

  it('ends on a valid solution with no translation symmetry', () => {
    for (const seed of ['walk:a', 'walk:b']) {
      const solution = walkedSolution(createRng(seed));
      expect(countSolutions(spec, solution, 2)).toBe(1);
      expect(hasTranslationSymmetry(solution, 16)).toBe(false);
      expect(solution).not.toEqual(baseGrid());
    }
  }, 30_000);

  it('is deterministic per seed and varies with it', () => {
    const a = walkedSolution(createRng('walk:a'));
    expect(walkedSolution(createRng('walk:a'))).toEqual(a);
    expect(walkedSolution(createRng('walk:b'))).not.toEqual(a);
  }, 30_000);

  it('steering accepts a completion only when it is asymmetric and its score does not rise', () => {
    expect(steerAccepts(100, 100, false)).toBe(true);
    expect(steerAccepts(90, 100, false)).toBe(true);
    expect(steerAccepts(101, 100, false)).toBe(false);
    expect(steerAccepts(0, 100, true)).toBe(false);
  });

  // The steered walk used to hold a grid in the symmetric state, or move it there, on these dates and never get out.
  it.each(['2027-01-15', '2027-02-19', '2027-06-01'])('generates Nightmare on %s, which once never left translation symmetry', (date) => {
    const { puzzle } = generateDaily(date, 'nightmare');
    expect(hasTranslationSymmetry(puzzle.solution, WALK_SIZE)).toBe(false);
  }, 120_000);

  it('throws when the step cap is reached before the walk may stop', () => {
    expect(() => walkedSolution(createRng('walk:a'), 0)).toThrow(/steps/);
  });

  // Chance is about 16 cells of 256. Before the symmetry draw, seeds shared 47 to 96 cells with the base grid and up to 119 with each
  // other. On these seeds the new walks share 10 to 27 with the base grid and 0 to 30 with each other. Over 20 other seeds the worst
  // cases were 90 and 66, from symmetries that nearly fix the base grid, so the bounds sit above those and below the old extremes.
  it('starts seeds from different places: little is shared between them or with the base grid', () => {
    const walks = ['walk:a', 'walk:b', 'walk:c', 'walk:d'].map((seed) => walkedSolution(createRng(seed)));
    const shared = (a: readonly number[], b: readonly number[]): number => a.filter((t, i) => t === b[i]).length;
    const base = baseGrid();
    for (const w of walks) expect(shared(w, base)).toBeLessThan(100);
    for (let i = 0; i < walks.length; i++) for (let j = i + 1; j < walks.length; j++) expect(shared(walks[i]!, walks[j]!)).toBeLessThan(80);
  }, 60_000);

  // Single seeds vary a lot (echo 97 to 194, diagonal pairs 24 to 67 on these four), so the bounds are on the mean of the four. For
  // these four seeds the steered means are 157 and 45, and the means without steering are 216 and 71, so the bounds sit about midway.
  it('steering keeps the echo and the diagonal repeats low', () => {
    const walks = ['walk:a', 'walk:b', 'walk:c', 'walk:d'].map((seed) => walkedSolution(createRng(seed)));
    const mean = (f: (g: readonly number[]) => number): number => walks.reduce((sum, g) => sum + f(g), 0) / walks.length;
    expect(mean((g) => echo(g, WALK_SIZE))).toBeLessThan(190);
    expect(mean((g) => diagonalPairs(g, WALK_SIZE))).toBeLessThan(58);
  }, 60_000);
});

describe('arm walk', () => {
  const seeds = ['arm:a', 'arm:b', 'arm:c'];
  const walks = seeds.map((seed) => armWalkedSolution(createRng(seed)));

  it('starts from a valid solution with no periodic arms and a low echo', () => {
    const mixed = mixedGrid();
    expect(mixed).toHaveLength(256);
    expect(solvedFor(mixed)).toBe(true);
    expect(hasPeriodicArms(mixed, WALK_SIZE)).toBe(false);
    expect(echo(mixed, WALK_SIZE)).toBeLessThanOrEqual(64);
  });

  it('ends on a valid solution without periodic arms', () => {
    for (const w of walks) {
      expect(solvedFor(w)).toBe(true);
      expect(hasPeriodicArms(w, WALK_SIZE)).toBe(false);
    }
  }, 30_000);

  it('repeats itself much less than the cell-clearing walk', () => {
    for (const w of walks) expect(echo(w, WALK_SIZE)).toBeLessThanOrEqual(80);
  }, 30_000);

  it('is deterministic per seed and varies with it', () => {
    expect(armWalkedSolution(createRng(seeds[0]!))).toEqual(walks[0]);
    expect(walks[1]).not.toEqual(walks[0]);
    expect(walks[2]).not.toEqual(walks[0]);
  }, 30_000);

  it('throws when the step cap is reached before the walk may stop', () => {
    expect(() => armWalkedSolution(createRng('arm:a'), 0)).toThrow(/steps/);
  });
});
