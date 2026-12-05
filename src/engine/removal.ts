import { grade, type RuleId } from './grader';
import type { Grid } from './puzzle';
import type { Rng } from './rng';
import type { Tile } from './tiles';

/** What a pattern needs to search for a set of givens that the tier's grader still solves. */
export interface SearchContext extends Grid {
  rules: readonly RuleId[];
  minGivens: number;
  /** The most givens the pattern may leave. */
  cap: number;
  rng: Rng;
  solution: readonly Tile[];
}

/** Random removal orders tried per search; the order that leaves the fewest givens wins. */
export const REMOVAL_ORDERS = 5;

/** Givens array holding the solution's tile on the listed cells. */
export function givensOf(solution: readonly Tile[], cells: Iterable<number>): (Tile | null)[] {
  const givens: (Tile | null)[] = new Array<Tile | null>(solution.length).fill(null);
  for (const i of cells) givens[i] = solution[i]!;
  return givens;
}

export function solves(ctx: SearchContext, givens: readonly (Tile | null)[]): boolean {
  return grade({ size: ctx.size, tiles: ctx.tiles, givens }, ctx.rules).solved;
}

export const allCells = (size: number): number[] => Array.from({ length: size * size }, (_, i) => i);

/** Clears the cells from `givens` if the puzzle still solves without them. Otherwise restores them. */
export function dropIfSolved(ctx: SearchContext, givens: (Tile | null)[], group: readonly number[]): boolean {
  for (const i of group) givens[i] = null;
  if (solves(ctx, givens)) return true;
  for (const i of group) givens[i] = ctx.solution[i]!;
  return false;
}

/**
 * Greedy removal from `start`, dropping whole groups in random order for as long as the grader still solves the puzzle and `minGivens` remain.
 * Groups default to single cells and must lie inside `start`. Returns the best of `orders` orders, or null when `start` is too small or does not solve.
 * More givens never make the grader do worse, so a `start` that does not solve rules out every subset of it.
 */
export function removeBest(ctx: SearchContext, start: readonly number[], groups?: readonly (readonly number[])[], orders = REMOVAL_ORDERS): number[] | null {
  if (start.length < ctx.minGivens || !solves(ctx, givensOf(ctx.solution, start))) return null;
  const units = groups ?? start.map((i) => [i]);
  let best: number[] = [];
  let bestCount = Infinity;
  for (let order = 0; order < orders && bestCount > ctx.minGivens; order++) {
    const givens = givensOf(ctx.solution, start);
    let count = start.length;
    for (const group of ctx.rng.shuffle(units)) {
      if (count - group.length < ctx.minGivens) continue;
      if (dropIfSolved(ctx, givens, group)) count -= group.length;
    }
    if (count < bestCount) {
      bestCount = count;
      best = start.filter((i) => givens[i] !== null);
    }
  }
  return best;
}
