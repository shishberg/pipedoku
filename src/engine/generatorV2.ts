import { asymmetricSolution, tileSetFor, type DailyPuzzle } from './generator';
import { PATTERNS, type Pattern } from './patterns';
import { allCells, givensOf, removeBest, type SearchContext } from './removal';
import { createRng } from './rng';
import { TIERS, type TierId } from './tiers';
import { tileClass } from './tiles';

/** A generated puzzle and the id of the pattern its givens follow, or null when none applies. */
export interface Generated {
  puzzle: DailyPuzzle;
  pattern: string | null;
}

/** The most givens a pattern may leave, per tier. */
export const CAPS: Record<TierId, number> = { easy: 16, medium: 8, hard: 11, expert: 13 };

export const patternCap = (pattern: Pattern, tier: TierId): number => CAPS[tier] + pattern.capBonus;

/**
 * Deterministic per (tier, seed). Draws the tile set and an asymmetric solution as `generate` does, then tries the patterns that fit the tile set
 * in random order and takes the first whose givens come within the cap. When none does, it removes givens with no pattern and accepts the result
 * even over the cap.
 */
export function generateV2(tier: TierId, seed: string): Generated {
  const { size, rules, minGivens } = TIERS[tier];
  const rng = createRng(seed);
  const tiles = tileSetFor(tier, rng);
  const solution = asymmetricSolution(tier, size, tiles, rng);
  const classes = [...new Set(tiles.map(tileClass))];
  const context = (cap: number): SearchContext => ({ size, tiles, rules, minGivens, cap, rng, solution });
  const build = (cells: readonly number[], pattern: string | null): Generated => ({
    puzzle: { tier, size, tiles, givens: givensOf(solution, cells), solution },
    pattern,
  });
  for (const pattern of rng.shuffle(PATTERNS.filter((p) => p.applies(classes)))) {
    const cap = patternCap(pattern, tier);
    const cells = pattern.run(context(cap));
    if (cells !== null && cells.length <= cap) return build(cells, pattern.id);
  }
  const cells = removeBest(context(CAPS[tier]), allCells(size));
  if (cells === null) throw new Error(`no givens solve tier ${tier}`);
  return build(cells, null);
}
