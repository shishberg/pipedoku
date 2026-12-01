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
  cap: number;
  passes: number;
  rng: Rng;
}

export type Info = Record<string, number>;
export type Outcome =
  | { ok: true; givens: (Tile | null)[]; solution: Tile[]; extra?: Record<string, unknown>; info?: Info }
  | { ok: false; reason: string; info?: Info };

export const fail = (reason: string, info?: Info): Outcome => ({ ok: false, reason, info });

export const solves = (ctx: Ctx, givens: (Tile | null)[]): GradeResult => grade({ size: ctx.size, tiles: ctx.tiles, givens }, ctx.rules);

export const countGivens = (g: readonly (Tile | null)[]): number => g.reduce<number>((a, v) => a + (v === null ? 0 : 1), 0);

/** One removal pass: drop whole groups in random order while the puzzle still solves and keeps at least the minimum. */
function removalPass(ctx: Ctx, solution: Tile[], start: number[], groups: number[][]): (Tile | null)[] {
  const givens: (Tile | null)[] = new Array(solution.length).fill(null);
  for (const i of start) givens[i] = solution[i]!;
  let count = start.length;
  for (const g of ctx.rng.shuffle(groups)) {
    if (count - g.length < ctx.minGivens) continue;
    for (const i of g) givens[i] = null;
    if (solves(ctx, givens).solved) count -= g.length;
    else for (const i of g) givens[i] = solution[i]!;
  }
  return givens;
}

/**
 * Feasibility check once: the start set must have at least the minimum and must solve (more givens never hurt the rule-based grader,
 * so if the largest allowed set fails, every subset fails). Then up to `ctx.passes` removal passes in different random orders; keeps the fewest givens.
 * `groups` default to single cells.
 */
export function greedyBest(ctx: Ctx, solution: Tile[], start: number[], groups?: number[][], info?: Info): Outcome {
  if (start.length < ctx.minGivens) return fail(`largest allowed set has ${start.length} cells, under the minimum ${ctx.minGivens}`, info);
  const probe: (Tile | null)[] = new Array(solution.length).fill(null);
  for (const i of start) probe[i] = solution[i]!;
  if (!solves(ctx, probe).solved) return fail(`largest allowed set (${start.length} cells) does not solve`, info);
  const startSet = new Set(start);
  const gs = (groups ?? start.map((i) => [i])).map((g) => g.filter((i) => startSet.has(i))).filter((g) => g.length);
  let best: (Tile | null)[] | null = null;
  let bestN = Infinity;
  for (let p = 0; p < ctx.passes; p++) {
    const out = removalPass(ctx, solution, start, gs);
    const n = countGivens(out);
    if (n < bestN) {
      bestN = n;
      best = out;
    }
    if (bestN <= ctx.minGivens) break;
  }
  if (!best || bestN >= solution.length) return fail('nothing could be removed', info);
  return { ok: true, givens: best, solution, info };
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
  const count = countGivens(puz.givens);
  if (count < tier.minGivens) return { error: `only ${count} givens` };
  if (count >= n * n) return { error: 'no cell removed' };
  const sols = countSolutions({ size: n, tiles: puz.tiles }, puz.givens, 2);
  if (sols !== 1) return { error: `countSolutions = ${sols}` };
  if (!holdsFn(puz)) return { error: 'pattern predicate fails' };
  return { error: null, grade: gr };
}
