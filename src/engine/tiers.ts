import type { RuleId } from './grader';
import { tilesOfClasses, type Tile, type TileClass } from './tiles';

export type TierId = 'easy' | 'medium' | 'hard' | 'expert' | 'nightmare';

export const TIER_IDS: readonly TierId[] = ['easy', 'medium', 'hard', 'expert', 'nightmare'];

export interface TierSpec {
  size: number;
  /** Allowed tile sets, each a list of classes. Every set has exactly `size` tiles: every row and column holds each tile once. A day uses one of them. */
  sets: readonly (readonly TileClass[])[];
  /** Grader rules a puzzle of this tier may need. */
  rules: readonly RuleId[];
  /** Givens are never removed below this count, so easier tiers stay friendly. */
  minGivens: number;
  /** How the generator makes the full solution it removes givens from: a random search, or the walk in `walk.ts` for sizes the search cannot solve. */
  solution: 'search' | 'walk';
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
    solution: 'search',
  },
  medium: {
    size: 8,
    sets: [
      ['stub', 'L'],
      ['stub', 'T'],
      ['L', 'T'],
      ['empty', 'cross', 'straight', 'L'],
    ],
    rules: ['edge', 'single', 'hidden', 'agree'],
    minGivens: 0,
    solution: 'search',
  },
  hard: {
    size: 9,
    sets: [
      ['empty', 'stub', 'L'],
      ['empty', 'L', 'T'],
      ['cross', 'stub', 'L'],
      ['cross', 'L', 'T'],
    ],
    rules: ['edge', 'single', 'hidden', 'agree'],
    minGivens: 0,
    solution: 'search',
  },
  expert: {
    size: 10,
    sets: [
      ['straight', 'stub', 'L'],
      ['straight', 'L', 'T'],
      ['empty', 'cross', 'stub', 'L'],
      ['empty', 'cross', 'L', 'T'],
    ],
    rules: ['edge', 'single', 'hidden', 'agree', 'subset'],
    minGivens: 0,
    solution: 'search',
  },
  nightmare: {
    size: 16,
    sets: [['empty', 'cross', 'stub', 'straight', 'L', 'T']],
    rules: ['edge', 'single', 'hidden', 'agree', 'subset'],
    minGivens: 0,
    solution: 'walk',
  },
};

const tileLists = (tier: TierId): Tile[][] => TIERS[tier].sets.map((s) => tilesOfClasses(s));
const TILE_SETS: Record<TierId, readonly Tile[][]> = {
  easy: tileLists('easy'),
  medium: tileLists('medium'),
  hard: tileLists('hard'),
  expert: tileLists('expert'),
  nightmare: tileLists('nightmare'),
};

/** A tier's allowed tile sets as sorted tile lists, in the order of `TIERS[tier].sets`. */
export const tierTileSets = (tier: TierId): readonly Tile[][] => TILE_SETS[tier];
