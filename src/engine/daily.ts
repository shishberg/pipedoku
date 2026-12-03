import { dailySeed, generate, type DailyPuzzle } from './generator';
import { generateV2, generateV3, type Generated } from './generatorV2';
import type { TierId } from './tiers';

export interface Version {
  /** First local date, YYYY-MM-DD, the version applies to. */
  from: string;
  generate(tier: TierId, seed: string): Generated;
}

/**
 * Generator versions in date order. A date uses the latest version that starts on or before it, so a generator change never alters an earlier day.
 * Never change a version's output: a change to the generator, its patterns, caps or rng use goes into a new version with a later start date, and the lock tests in `daily.test.ts` must keep passing.
 * v1 removes givens from a random order. v2 makes the givens follow a pattern. v3 drops the patterns whose givens look scattered.
 */
export const VERSIONS: readonly Version[] = [
  { from: '2026-01-01', generate: (tier, seed) => ({ puzzle: generate(tier, seed), pattern: null }) },
  { from: '2026-12-02', generate: generateV2 },
  { from: '2026-12-04', generate: generateV3 },
];

/** The version for a date. A date before the first version gets the first. */
export function versionFor(date: string): Version {
  return [...VERSIONS].reverse().find((v) => v.from <= date) ?? VERSIONS[0]!;
}

/** `date` is a local-date string, YYYY-MM-DD. */
export function generateDaily(date: string, tier: TierId): Generated {
  return versionFor(date).generate(tier, dailySeed(date, tier));
}

export function dailyPuzzle(date: string, tier: TierId): DailyPuzzle {
  return generateDaily(date, tier).puzzle;
}
