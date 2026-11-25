import { grade } from './grader';
import { randomSolution } from './solver';
import { hasTranslationSymmetry } from './symmetry';
import { createRng, type Rng } from './rng';
import { TIERS, tierTileSets, type TierId } from './tiers';
import { tileClass, type Tile } from './tiles';

export interface Puzzle {
  tier: TierId;
  size: number;
  /** The allowed tile set, sorted ascending. */
  tiles: Tile[];
  /** Row-major. Null cells are for the player to fill. */
  givens: (Tile | null)[];
  /** The full solution. Daily puzzles always have it. A puzzle decoded from a share link does not: the link says nothing about it, and the puzzle may have none or many. */
  solution?: Tile[];
}

/** A puzzle the generator made, which always has its solution. */
export type DailyPuzzle = Puzzle & { solution: Tile[] };

/** `date` is a local-date string, YYYY-MM-DD. */
export function dailySeed(date: string, tier: TierId): string {
  return `pipedoku:v1:${date}:${tier}`;
}

export function localDateString(d: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Draws one of the tier's tile sets. */
export function tileSetFor(tier: TierId, rng: Rng): Tile[] {
  const sets = tierTileSets(tier);
  return sets[rng.int(sets.length)]!.slice();
}

/** Draws random solutions until one has no translation symmetry. Throws when `maxDraws` draws all have it, so a set that only allows symmetric solutions cannot hang the generator. */
export function asymmetricSolution(tier: TierId, size: number, tiles: Tile[], rng: Rng, maxDraws = 200): Tile[] {
  const set = [...new Set(tiles.map(tileClass))].join('+');
  for (let draw = 0; draw < maxDraws; draw++) {
    const solution = randomSolution({ size, tiles }, rng);
    if (solution === null) throw new Error(`no solution exists for tier ${tier} with tile set ${set}`);
    if (!hasTranslationSymmetry(solution, size)) return solution;
  }
  throw new Error(`no solution without translation symmetry in ${maxDraws} draws for tier ${tier} with tile set ${set}`);
}

/**
 * Deterministic per (tier, seed). Draws one of the tier's tile sets, then starts from a random full solution without translation symmetry and drops givens in random order
 * while the tier's grader rules still solve the puzzle, down to the tier's givens floor. The rules only remove
 * candidates no solution can use and the givens come from a real solution, so a full grader solve implies the
 * solution is unique. Removal is monotone (a given that cannot be dropped now cannot be dropped after more are
 * gone), so one pass leaves a minimal set.
 */
export function generate(tier: TierId, seed: string): DailyPuzzle {
  const { size, rules, minGivens } = TIERS[tier];
  const rng = createRng(seed);
  const tiles = tileSetFor(tier, rng);
  const solution = asymmetricSolution(tier, size, tiles, rng);
  const givens: (Tile | null)[] = solution.slice();
  const order = rng.shuffle(Array.from({ length: size * size }, (_, i) => i));
  let remaining = size * size;
  for (const cell of order) {
    if (remaining <= minGivens) break;
    const kept = givens[cell]!;
    givens[cell] = null;
    const ok = grade({ size, tiles, givens }, rules).solved;
    if (ok) remaining--;
    else givens[cell] = kept;
  }
  return { tier, size, tiles, givens, solution };
}
