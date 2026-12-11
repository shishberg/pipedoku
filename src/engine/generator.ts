import type { Pattern } from './patterns';
import { allCells, givensOf, removeBest, type SearchContext } from './removal';
import { createRng, type Rng } from './rng';
import { randomSolution } from './solver';
import { hasTranslationSymmetry } from './symmetry';
import { TIERS, type TierId, type TierSpec } from './tiers';
import { tileClass, tilesOfClasses, type Tile } from './tiles';
import { armWalkedSolution, walkedSolution } from './walk';
import type { DailyPuzzle } from './puzzle';

/** What differs between generator versions. */
export interface GeneratorConfig {
  /** Tried in a random order before plain removal. Their order decides what the rng shuffle returns, so it is part of the version's output. */
  patterns: readonly Pattern[];
  /** Random removal orders tried when no pattern applies; the one that leaves the fewest givens wins. */
  orders: number;
  /** Which walk makes a `'walk'` tier's solution: `'cells'` clears cells and re-solves them (`walkedSolution`), `'arms'` keeps two arms of every cell and re-solves the other two (`armWalkedSolution`). */
  walk: 'cells' | 'arms';
}

/** A generated puzzle and the id of the pattern its givens follow, or null when none applies. */
export interface Generated {
  puzzle: DailyPuzzle;
  pattern: string | null;
}

/** The most givens a pattern may leave, per tier. */
export const CAPS: Record<TierId, number> = { easy: 16, medium: 8, hard: 11, expert: 13, nightmare: 48 };

/** Draws one of the spec's tile sets. */
export function tileSetFor(spec: TierSpec, rng: Rng): Tile[] {
  return tilesOfClasses(spec.sets[rng.int(spec.sets.length)]!);
}

/** Draws random solutions until one has no translation symmetry. Throws when `maxDraws` draws all have it, so a set that only allows symmetric solutions cannot hang the generator. */
export function asymmetricSolution(size: number, tiles: Tile[], rng: Rng, maxDraws = 200): Tile[] {
  const set = [...new Set(tiles.map(tileClass))].join('+');
  for (let draw = 0; draw < maxDraws; draw++) {
    const solution = randomSolution({ size, tiles }, rng);
    if (solution === null) throw new Error(`no solution exists for tile set ${set}`);
    if (!hasTranslationSymmetry(solution, size)) return solution;
  }
  throw new Error(`no solution without translation symmetry in ${maxDraws} draws for tile set ${set}`);
}

/**
 * Deterministic per (config, tier, seed). Draws one of the spec's tile sets, then starts from a random full solution without translation symmetry (from a search, or from the walk when the spec says so).
 * It tries the patterns that fit the tile set and tier in random order and takes the first whose givens come within the cap. When none does, it
 * drops givens in random order with no pattern and accepts the result even over the cap. Removal stops while the grader's rules still solve the
 * puzzle, at the spec's givens floor. The rules only remove candidates no solution can use and the givens come from a real solution, so a full
 * grader solve implies the solution is unique. `spec` defaults to the tier's.
 */
export function generate(config: GeneratorConfig, tier: TierId, seed: string, spec: TierSpec = TIERS[tier]): Generated {
  const { size, rules, minGivens } = spec;
  const rng = createRng(seed);
  const tiles = tileSetFor(spec, rng);
  const solution = spec.solution === 'walk' ? (config.walk === 'arms' ? armWalkedSolution(rng) : walkedSolution(rng)) : asymmetricSolution(size, tiles, rng);
  const classes = [...new Set(tiles.map(tileClass))];
  const context = (cap: number): SearchContext => ({ size, tiles, rules, minGivens, cap, rng, solution });
  const build = (cells: readonly number[], pattern: string | null): Generated => ({
    puzzle: { tier, size, tiles, givens: givensOf(solution, cells), solution },
    pattern,
  });
  for (const pattern of rng.shuffle(config.patterns.filter((p) => p.applies(classes, tier)))) {
    const cap = CAPS[tier] + pattern.capBonus;
    const cells = pattern.run(context(cap));
    if (cells !== null && cells.length <= cap) return build(cells, pattern.id);
  }
  const cells = removeBest(context(CAPS[tier]), allCells(size), undefined, config.orders);
  if (cells === null) throw new Error(`no givens solve tier ${tier}`);
  return build(cells, null);
}
