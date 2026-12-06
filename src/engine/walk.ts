import { diagonalPairs, echo } from './echo';
import type { Rng } from './rng';
import { randomCompletion } from './solver';
import { hasTranslationSymmetry } from './symmetry';
import { rotate, transpose, type Tile } from './tiles';

export const WALK_SIZE = 16;

const TILES: readonly Tile[] = Array.from({ length: WALK_SIZE }, (_, i) => i);

/** Fraction of cells the walk clears at each step. */
const CLEAR = 0.8;
/** Solver nodes (every `dfs` call, leaves included) one completion may visit before the step is skipped. */
const STEP_NODES = 300;
/** Fewest steps that accept every completion. The warm-up goes on past this while the grid is translation-symmetric. */
const WARM_STEPS = 300;
/** Steps after the warm-up that accept a completion only when it is asymmetric and the score does not rise. */
const STEER_STEPS = 1500;
/** Default cap on warm-up steps. */
const MAX_WARM_STEPS = 2 * WARM_STEPS;

/** What steering minimizes. Diagonal repeats count double: they are a smaller measure than the echo but more visible. */
const score = (grid: readonly Tile[]): number => echo(grid, WALK_SIZE) + 2 * diagonalPairs(grid, WALK_SIZE);

/**
 * Whether steering takes a completion. A symmetric one is refused whatever its score: a lower diagonal-pair count can leave the echo at
 * 256, so score alone can hold a grid in the symmetric state or move it there, and steering has no way back out.
 */
export const steerAccepts = (nextScore: number, current: number, symmetric: boolean): boolean => !symmetric && nextScore <= current;

/** Horizontal and vertical pipe patterns of one row, indexed by column. */
const H = [...'0000010101011111'].map(Number);
const V = [...'0011000110110011'].map(Number);

/** The tile at position x of the cyclic row: arms north from V[x-1], east from H[x], south from V[x] and west from H[x-1]. */
const cyclicTile = (x: number): Tile => {
  const at = (a: readonly number[], i: number): number => a[(i + WALK_SIZE) % WALK_SIZE]!;
  return at(V, x - 1) * 1 + at(H, x) * 2 + at(V, x) * 4 + at(H, x - 1) * 8;
};

/** A valid 16x16 solution, with every translation symmetry of a cyclic grid: each row is the previous one shifted by one cell. */
export function baseGrid(): Tile[] {
  return Array.from({ length: WALK_SIZE * WALK_SIZE }, (_, i) => cyclicTile((i % WALK_SIZE) + Math.floor(i / WALK_SIZE)));
}

/** A symmetry of the puzzle: it maps a valid solution to a valid solution. */
export interface Symmetry {
  /** Toroidal translation, each 0 to 15. */
  dr: number;
  dc: number;
  /** One of the 8 rotations and reflections of the square: the low two bits count clockwise quarter turns, bit 2 reflects across the main diagonal first. */
  square: number;
  /** Tile `t` becomes `15 - t`. Every edge flips on both sides, so neighbours still agree, and each line still holds all 16 tiles. */
  complement: boolean;
}

/** The grid moved by the square symmetry, then translated, then complemented. Cells and tiles move together, so a solution stays a solution. */
export function symmetrize(grid: readonly Tile[], { dr, dc, square, complement }: Symmetry): Tile[] {
  const n = WALK_SIZE;
  let cells = [...grid];
  if (square & 4) cells = cells.map((_, i) => transpose(grid[(i % n) * n + Math.floor(i / n)]!));
  for (let turn = 0; turn < (square & 3); turn++) {
    const turned = new Array<Tile>(cells.length);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) turned[c * n + (n - 1 - r)] = rotate(cells[r * n + c]!);
    cells = turned;
  }
  const out = new Array<Tile>(cells.length);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const t = cells[r * n + c]!;
      out[((r + dr) % n) * n + ((c + dc) % n)] = complement ? 15 - t : t;
    }
  }
  return out;
}

/** Draws a symmetry with exactly four rng draws, in this order: square, dr, dc, complement. */
const drawSymmetry = (rng: Rng): Symmetry => {
  const square = rng.int(8);
  const dr = rng.int(WALK_SIZE);
  const dc = rng.int(WALK_SIZE);
  return { dr, dc, square, complement: rng.int(2) === 1 };
};

/**
 * A random 16x16 solution without translation symmetry.
 *
 * A 16x16 grid needs all 16 tiles in every row and column, and `randomSolution`'s search cannot find a full solution of that size
 * (it fails even after thousands of restarts). So this starts from `baseGrid` and walks: each step clears most cells and asks the
 * solver for a random completion of the rest under a node limit of `STEP_NODES`. A step that hits the limit leaves the grid.
 * Before the first step, four rng draws pick a symmetry (see `drawSymmetry`) that is applied to the base grid, which spreads the
 * starting points across days: 300 steps alone leave seeds sharing many cells with the base grid and with each other.
 *
 * The warm-up accepts every completion for at least `WARM_STEPS` steps, and goes on while the grid is translation-symmetric.
 * `maxSteps` bounds the warm-up only, and the walk throws when the warm-up reaches it. Steering then runs exactly `STEER_STEPS`
 * steps. It skips a completion equal to the current grid and takes another only under `steerAccepts`, so the grid is asymmetric
 * at every step of it. The score is the echo (the most cells equal to their translated cell, over all translations) plus twice
 * the diagonal pairs (see `echo.ts`). `DESIGN.md` has the measured effect, and why the node limit is 300.
 *
 * Known properties: the echo is reduced, not removed, and each tile still tends to stay on one family of diagonals.
 *
 * Deterministic per rng: the rng draws and the node limit are the only inputs, and there is no clock. Draw order: the four of
 * `drawSymmetry`, then per step one draw per cell for the clearing (cell order), then whatever `randomCompletion` draws.
 */
export function walkedSolution(rng: Rng, maxSteps = MAX_WARM_STEPS): Tile[] {
  let grid = symmetrize(baseGrid(), drawSymmetry(rng));
  const step = (accept: (next: Tile[]) => boolean): void => {
    const givens = grid.map((t) => (rng.next() < CLEAR ? null : t));
    const next = randomCompletion({ size: WALK_SIZE, tiles: TILES }, givens, rng, STEP_NODES);
    if (next !== null && accept(next)) grid = next;
  };

  for (let warm = 0; warm < WARM_STEPS || hasTranslationSymmetry(grid, WALK_SIZE); warm++) {
    if (warm >= maxSteps) throw new Error(`no solution without translation symmetry within ${maxSteps} warm-up steps`);
    step(() => true);
  }

  let current = score(grid);
  for (let i = 0; i < STEER_STEPS; i++) {
    step((next) => {
      if (next.every((t, j) => t === grid[j])) return false;
      const nextScore = score(next);
      if (!steerAccepts(nextScore, current, hasTranslationSymmetry(next, WALK_SIZE))) return false;
      current = nextScore;
      return true;
    });
  }
  return grid;
}
