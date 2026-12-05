import type { TierId } from './tiers';
import type { Tile } from './tiles';

/** The tile set and grid size every solver, grader and generator input shares. */
export interface Grid {
  size: number;
  /** The allowed tile set, sorted ascending. */
  tiles: readonly Tile[];
}

/** The grid sizes a puzzle may have, in a share link and in a saved game. */
export const MIN_SIZE = 4;
export const MAX_SIZE = 12;

export interface Puzzle extends Grid {
  tier: TierId;
  tiles: Tile[];
  /** Row-major. Null cells are for the player to fill. */
  givens: (Tile | null)[];
  /** The full solution. Daily puzzles always have it. A puzzle decoded from a share link does not: the link says nothing about it, and the puzzle may have none or many. */
  solution?: Tile[];
}

/** A puzzle the generator made, which always has its solution. */
export type DailyPuzzle = Puzzle & { solution: Tile[] };
