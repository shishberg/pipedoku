import { asymmetricSolution, tileSetFor, type DailyPuzzle } from './generator';
import { PATTERNS, PATTERNS_V3, type Pattern } from './patterns';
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
 * A generator that is deterministic per (tier, seed). It draws the tile set and an asymmetric solution as `generate` does, then tries the patterns
 * in `patterns` that fit the tile set and tier in random order and takes the first whose givens come within the cap. When none does, it removes givens with
 * no pattern and accepts the result even over the cap.
 */
const generateFrom =
  (patterns: readonly Pattern[]) =>
  (tier: TierId, seed: string): Generated => {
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
    for (const pattern of rng.shuffle(patterns.filter((p) => p.applies(classes) && (p.tiers?.includes(tier) ?? true)))) {
      const cap = patternCap(pattern, tier);
      const cells = pattern.run(context(cap));
      if (cells !== null && cells.length <= cap) return build(cells, pattern.id);
    }
    const cells = removeBest(context(CAPS[tier]), allCells(size));
    if (cells === null) throw new Error(`no givens solve tier ${tier}`);
    return build(cells, null);
  };

/** Generator v2, from 2026-12-02: every pattern in `PATTERNS`. Its output is locked. */
export const generateV2 = generateFrom(PATTERNS);

/** Generator v3, from 2026-12-04: v2 without the patterns in `DROPPED_IN_V3`. */
export const generateV3 = generateFrom(PATTERNS_V3);
