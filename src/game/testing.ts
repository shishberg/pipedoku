import type { Puzzle } from '../engine/generator';

/** A small hand-made puzzle for tests: 4x4, the four L tiles, cell 0 is a given N+E elbow. */
export function smallPuzzle(): Puzzle {
  const givens: (number | null)[] = Array.from({ length: 16 }, () => null);
  givens[0] = 3;
  return { tier: 'medium', size: 4, tiles: [3, 6, 9, 12], givens, solution: [] };
}
