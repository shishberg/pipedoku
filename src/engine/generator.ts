import { grade } from './grader';
import { createRng } from './rng';
import { randomSolution } from './solver';
import { hasTranslationSymmetry } from './symmetry';
import { TIERS, type TierId } from './tiers';
import { tilesOfClasses, type Tile } from './tiles';

export interface Puzzle {
  tier: TierId;
  size: number;
  /** The allowed tile set, sorted ascending. */
  tiles: Tile[];
  /** Row-major. Null cells are for the player to fill. */
  givens: (Tile | null)[];
  solution: Tile[];
}

/** `date` is a local-date string, YYYY-MM-DD. */
export function dailySeed(date: string, tier: TierId): string {
  return `pipedoku:v1:${date}:${tier}`;
}

export function localDateString(d: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Deterministic per (tier, seed). Starts from a random full solution without translation symmetry and drops givens in random order
 * while the tier's grader rules still solve the puzzle, down to the tier's givens floor. The rules only remove
 * candidates no solution can use and the givens come from a real solution, so a full grader solve implies the
 * solution is unique. Removal is monotone (a given that cannot be dropped now cannot be dropped after more are
 * gone), so one pass leaves a minimal set.
 */
export function generate(tier: TierId, seed: string): Puzzle {
  const { size, classes, rules, minGivens } = TIERS[tier];
  const tiles = tilesOfClasses(classes);
  const rng = createRng(seed);
  let solution: Tile[] | null;
  do {
    solution = randomSolution({ size, tiles }, rng);
    if (solution === null) throw new Error(`no solution exists for tier ${tier}`);
  } while (hasTranslationSymmetry(solution, size));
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
