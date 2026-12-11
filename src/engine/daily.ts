import { generate, type Generated, type GeneratorConfig } from './generator';
import { PATTERNS, type PatternId } from './patterns';
import type { DailyPuzzle } from './puzzle';
import type { TierId } from './tiers';

export interface Version extends GeneratorConfig {
  /** First local date, YYYY-MM-DD, the version applies to. */
  from: string;
}

const patternsOf = (...ids: PatternId[]): Version['patterns'] => ids.map((id) => PATTERNS[id]);

const V2_PATTERNS: PatternId[] = [
  'rot180', 'rot90', 'mirror-lr', 'mirror-diag', 'mirror-both', 'd4', 'frame', 'x', 'colour-stub', 'colour-straight', 'colour-L', 'colour-T', 'colour-violet',
  'no-direction', 'isolated', 'isolated-diagonal', 'closed-outline', 'whole-pipes',
];
const SCATTERED: PatternId[] = ['mirror-lr', 'mirror-diag', 'isolated', 'isolated-diagonal'];
const V3_PATTERNS = patternsOf(...V2_PATTERNS.filter((id) => !SCATTERED.includes(id)), 'inward', 'outward');

/**
 * Generator versions in date order. A date uses the latest version that starts on or before it, so a generator change never alters an earlier day.
 * Never change a version's output: a change to the generator, its patterns, caps or rng use goes into a new version with a later start date, and the lock tests in `daily.test.ts` must keep passing.
 * v1 removes givens from a random order. v2 makes the givens follow a pattern. v3 drops the patterns whose givens look scattered and adds inward and outward.
 * v4 makes Nightmare's solution with the arm walk instead of the cell-clearing walk; the other tiers and the patterns are v3's.
 */
export const VERSIONS: readonly Version[] = [
  { from: '2026-01-01', patterns: [], orders: 1, walk: 'cells' },
  { from: '2026-12-02', patterns: patternsOf(...V2_PATTERNS), orders: 5, walk: 'cells' },
  { from: '2026-12-04', patterns: V3_PATTERNS, orders: 5, walk: 'cells' },
  { from: '2026-12-14', patterns: V3_PATTERNS, orders: 5, walk: 'arms' },
];

/** The version for a date. A date before the first version gets the first. */
export function versionFor(date: string): Version {
  return [...VERSIONS].reverse().find((v) => v.from <= date) ?? VERSIONS[0]!;
}

/** `date` is a local-date string, YYYY-MM-DD. */
export function dailySeed(date: string, tier: TierId): string {
  return `pipedoku:v1:${date}:${tier}`;
}

export function localDateString(d: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The year, month (1 to 12) and day of a `YYYY-MM-DD` string, or null when it is not in that form. */
export function parseLocalDate(date: string): [year: number, month: number, day: number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m && [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function generateDaily(date: string, tier: TierId): Generated {
  return generate(versionFor(date), tier, dailySeed(date, tier));
}

export function dailyPuzzle(date: string, tier: TierId): DailyPuzzle {
  return generateDaily(date, tier).puzzle;
}
