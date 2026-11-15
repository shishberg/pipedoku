import type { RuleId } from './grader';
import type { TileClass } from './tiles';

export type TierId = 'easy' | 'medium' | 'hard' | 'expert';

export const TIER_IDS: readonly TierId[] = ['easy', 'medium', 'hard', 'expert'];

export interface TierSpec {
  size: number;
  classes: readonly TileClass[];
  /** Grader rules a puzzle of this tier may need. */
  rules: readonly RuleId[];
  /** Givens are never removed below this count, so easier tiers stay friendly. */
  minGivens: number;
}

export const TIERS: Record<TierId, TierSpec> = {
  easy: { size: 6, classes: ['stub', 'T'], rules: ['edge', 'single'], minGivens: 12 },
  medium: { size: 6, classes: ['L', 'T'], rules: ['edge', 'single', 'agree'], minGivens: 8 },
  hard: { size: 8, classes: ['L', 'T'], rules: ['edge', 'single', 'hidden', 'agree', 'subset'], minGivens: 0 },
  expert: {
    size: 9,
    classes: ['empty', 'L', 'T'],
    rules: ['edge', 'single', 'hidden', 'agree', 'subset', 'probe'],
    minGivens: 0,
  },
};
