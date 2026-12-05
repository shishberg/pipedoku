import { VERSIONS } from '../engine/daily';
import { generate } from '../engine/generator';
import type { DailyPuzzle, Puzzle } from '../engine/puzzle';
import type { TierId } from '../engine/tiers';
import type { Backend } from './storage';

/** A small hand-made puzzle for tests: 4x4, the four L tiles, cell 0 is a given N+E elbow. */
export function smallPuzzle(): Puzzle {
  const givens: (number | null)[] = Array.from({ length: 16 }, () => null);
  givens[0] = 3;
  return { tier: 'medium', size: 4, tiles: [3, 6, 9, 12], givens };
}

/** A generated puzzle for an arbitrary seed, from the first generator version. */
export const fixturePuzzle = (tier: TierId, seed: string): DailyPuzzle => generate(VERSIONS[0]!, tier, seed).puzzle;

/** An in-memory stand-in for `localStorage`. */
export function memoryBackend(initial: Record<string, string> = {}): Backend & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

/** A storage whose every call throws, like a browser with storage blocked. */
export const throwingBackend = (): Backend => {
  const fail = (): never => {
    throw new Error('storage blocked');
  };
  return {
    get length(): number {
      return fail();
    },
    key: fail,
    getItem: fail,
    setItem: fail,
    removeItem: fail,
  };
};

/** The puzzle as a share link holds it, which has no solution. */
export const withoutSolution = (p: Puzzle): Puzzle => ({ tier: p.tier, size: p.size, tiles: p.tiles, givens: p.givens });

/** Places every non-given tile of a solution, the last cell last. A game opened from a share link has none, so pass the known one. */
export function solve(game: { puzzle: Puzzle; placeTile(cell: number, tile: number): void }, known: readonly number[] | undefined = game.puzzle.solution): void {
  if (known === undefined) throw new Error('the puzzle has no known solution');
  known.forEach((tile, cell) => {
    if (game.puzzle.givens[cell] === null) game.placeTile(cell, tile);
  });
}
