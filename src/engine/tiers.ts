import type { RuleId } from './grader';
import type { TileClass } from './tiles';

export type TierId = 'easy' | 'medium' | 'hard';

export const TIER_IDS: readonly TierId[] = ['easy', 'medium', 'hard'];

export interface TierSpec {
  size: number;
  /** Tile classes in the set. The set has exactly `size` tiles: every row and column holds each tile once. */
  classes: readonly TileClass[];
  /** Grader rules a puzzle of this tier may need. */
  rules: readonly RuleId[];
  /** Givens are never removed below this count, so easier tiers stay friendly. */
  minGivens: number;
}

export const TIERS: Record<TierId, TierSpec> = {
  easy: { size: 8, classes: ['stub', 'T'], rules: ['edge', 'single', 'hidden'], minGivens: 14 },
  medium: { size: 8, classes: ['L', 'T'], rules: ['edge', 'single', 'hidden', 'agree', 'subset'], minGivens: 0 },
  hard: {
    size: 9,
    classes: ['empty', 'L', 'T'],
    rules: ['edge', 'single', 'hidden', 'agree', 'subset', 'probe'],
    minGivens: 0,
  },
};
