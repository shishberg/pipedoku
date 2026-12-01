import { asymmetricSolution } from '../../src/engine/generator';
import { grade, type GradeResult, type RuleId } from '../../src/engine/grader';
import type { Rng } from '../../src/engine/rng';
import { countSolutions } from '../../src/engine/solver';
import { hasTranslationSymmetry } from '../../src/engine/symmetry';
import { TIERS, type TierId } from '../../src/engine/tiers';
import type { Tile, TileClass } from '../../src/engine/tiles';

export interface Puzzle {
  tier: TierId;
  size: number;
  tiles: Tile[];
  givens: (Tile | null)[];
  solution: Tile[];
  extra?: Record<string, unknown>;
}

export interface Ctx {
  tier: TierId;
  size: number;
  tiles: Tile[];
  classes: TileClass[];
  rules: readonly RuleId[];
  minGivens: number;
  rng: Rng;
}

export type Outcome =
  | { ok: true; givens: (Tile | null)[]; solution: Tile[]; extra?: Record<string, unknown> }
  | { ok: false; reason: string };

export const fail = (reason: string): Outcome => ({ ok: false, reason });

export const solves = (ctx: Ctx, givens: (Tile | null)[]): GradeResult => grade({ size: ctx.size, tiles: ctx.tiles, givens }, ctx.rules);

export function drawAsym(ctx: Ctx): Tile[] | null {
  try {
    return asymmetricSolution(ctx.tier, ctx.size, ctx.tiles, ctx.rng, 50);
  } catch {
    return null;
  }
}

/** Retries `f` with fresh asymmetric solutions; returns the first success or the last failure. */
export function withDraws(ctx: Ctx, draws: number, f: (solution: Tile[]) => Outcome): Outcome {
  let last: Outcome = fail('no asymmetric solution');
  for (let i = 0; i < draws; i++) {
    const sol = drawAsym(ctx);
    if (!sol) return fail('no asymmetric solution drawn');
    last = f(sol);
    if (last.ok) return last;
  }
  return last;
}

/**
 * Givens start as the solution restricted to `start` cells. Fails if that is under the minimum or does not solve.
 * Then removes whole groups in random order while the puzzle still solves and stays at or above the minimum.
 * `groups` default to single cells.
 */
export function greedy(ctx: Ctx, solution: Tile[], start: number[], groups?: number[][]): Outcome {
  const givens: (Tile | null)[] = new Array(solution.length).fill(null);
  for (const i of start) givens[i] = solution[i]!;
  let count = start.length;
  if (count < ctx.minGivens) return fail(`start set has ${count} cells, under the minimum ${ctx.minGivens}`);
  if (!solves(ctx, givens).solved) return fail(`start set (${count} cells) does not solve`);
  const startSet = new Set(start);
  const gs = (groups ?? start.map((i) => [i])).map((g) => g.filter((i) => startSet.has(i))).filter((g) => g.length);
  for (const g of ctx.rng.shuffle(gs)) {
    if (count - g.length < ctx.minGivens) continue;
    for (const i of g) givens[i] = null;
    if (solves(ctx, givens).solved) count -= g.length;
    else for (const i of g) givens[i] = solution[i]!;
  }
  if (count >= solution.length) return fail('nothing could be removed');
  return { ok: true, givens, solution };
}

export const median = (xs: number[]): number => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2;
};

/** Independent checks on a puzzle: asymmetric, grades solved, enough givens, exactly one solution, and the pattern holds. Returns error text or null. */
export function verify(puz: Puzzle, holdsFn: (p: Puzzle) => boolean): { error: string | null; grade?: GradeResult } {
  const tier = TIERS[puz.tier];
  const n = puz.size;
  if (n !== tier.size) return { error: 'wrong size' };
  if (puz.givens.length !== n * n || puz.solution.length !== n * n) return { error: 'wrong length' };
  for (let i = 0; i < n * n; i++) {
    const g = puz.givens[i];
    if (g !== null && g !== puz.solution[i]) return { error: 'given differs from solution' };
  }
  if (hasTranslationSymmetry(puz.solution, n)) return { error: 'solution has translation symmetry' };
  const gr = grade({ size: n, tiles: puz.tiles, givens: puz.givens }, tier.rules);
  if (!gr.solved) return { error: 'grader does not solve' };
  for (let i = 0; i < n * n; i++) if (gr.tiles[i] !== puz.solution[i]) return { error: 'grader result differs from solution' };
  const count = puz.givens.filter((g) => g !== null).length;
  if (count < tier.minGivens) return { error: `only ${count} givens` };
  if (count >= n * n) return { error: 'no cell removed' };
  const spec = { size: n, tiles: puz.tiles };
  const sols = countSolutions(spec, puz.givens, 2);
  if (sols !== 1) return { error: `countSolutions = ${sols}` };
  if (!holdsFn(puz)) return { error: 'pattern predicate fails' };
  return { error: null, grade: gr };
}
