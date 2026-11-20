import type { RuleId } from './grader';
import { tilesOfClasses, type Tile, type TileClass } from './tiles';

export type TierId = 'easy' | 'medium' | 'hard' | 'expert';

export const TIER_IDS: readonly TierId[] = ['easy', 'medium', 'hard', 'expert'];

export interface TierSpec {
  size: number;
  /** Allowed tile sets, each a list of classes. Every set has exactly `size` tiles: every row and column holds each tile once. A day uses one of them. */
  sets: readonly (readonly TileClass[])[];
  /** Grader rules a puzzle of this tier may need. */
  rules: readonly RuleId[];
  /** Givens are never removed below this count, so easier tiers stay friendly. */
  minGivens: number;
}

export const TIERS: Record<TierId, TierSpec> = {
  easy: {
    size: 8,
    sets: [
      ['stub', 'L'],
      ['stub', 'T'],
      ['L', 'T'],
      ['empty', 'cross', 'straight', 'L'],
    ],
    rules: ['edge', 'single', 'hidden'],
    minGivens: 14,
  },
  medium: {
    size: 9,
    sets: [
      ['empty', 'stub', 'L'],
      ['empty', 'L', 'T'],
      ['cross', 'stub', 'L'],
      ['cross', 'L', 'T'],
    ],
    rules: ['edge', 'single', 'hidden', 'agree'],
    minGivens: 0,
  },
  hard: {
    size: 10,
    sets: [
      ['straight', 'stub', 'L'],
      ['straight', 'L', 'T'],
      ['empty', 'cross', 'stub', 'L'],
      ['empty', 'cross', 'L', 'T'],
    ],
    rules: ['edge', 'single', 'hidden', 'agree', 'subset'],
    minGivens: 0,
  },
  expert: {
    size: 10,
    sets: [
      ['straight', 'stub', 'L'],
      ['straight', 'L', 'T'],
      ['empty', 'cross', 'stub', 'L'],
      ['empty', 'cross', 'L', 'T'],
    ],
    rules: ['edge', 'single', 'hidden', 'agree', 'subset', 'probe'],
    minGivens: 0,
  },
};

const tileLists = (tier: TierId): Tile[][] => TIERS[tier].sets.map((s) => tilesOfClasses(s));
const TILE_SETS: Record<TierId, readonly Tile[][]> = { easy: tileLists('easy'), medium: tileLists('medium'), hard: tileLists('hard'), expert: tileLists('expert') };

/** A tier's allowed tile sets as sorted tile lists, in the order of `TIERS[tier].sets`. */
export const tierTileSets = (tier: TierId): readonly Tile[][] => TILE_SETS[tier];
