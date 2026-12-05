import type { Wall, Walls } from '../engine/board';
import type { Puzzle } from '../engine/generator';

const WALL_OF_LETTER: Record<'g' | 'p' | 'n', Wall> = { g: 'ghost', p: 'pipe', n: 'none' };

/** Walls from a string with one letter per wall: g for ghost, p for pipe, n for none. */
export const wallsOf = (letters: string): Walls => [...letters].map((c) => WALL_OF_LETTER[c as 'g' | 'p' | 'n']);

/**
 * A 4x4 puzzle written out by hand. Every cell holds one of the four stubs.
 * The solution rows are 1 2 8 4 / 2 8 4 1 / 8 4 1 2 / 4 1 2 8, and the givens are cells 0, 5 and 10.
 */
export const stubPuzzle: Puzzle & { solution: number[] } = {
  tier: 'easy',
  size: 4,
  tiles: [1, 2, 4, 8],
  givens: [1, null, null, null, null, 8, null, null, null, null, 1, null, null, null, null, null],
  solution: [1, 2, 8, 4, 2, 8, 4, 1, 8, 4, 1, 2, 4, 1, 2, 8],
};

/** Decided walls of `stubPuzzle` that agree with its solution, with the walls its givens fix and some left ghosted. */
export const STUB_WALLS = 'nnpnngngpgnngpngggngnngggpgggggg';
