import { describe, expect, it } from 'vitest';
import { asymmetricSolution, dailySeed, tileSetFor } from './generator';
import { CAPS, generateV2, generateV3, patternCap, type Generated } from './generatorV2';
import { grade } from './grader';
import { DROPPED_IN_V3, PATTERNS, PATTERNS_V3, type Pattern } from './patterns';
import { givensOf } from './removal';
import { createRng } from './rng';
import { countSolutions } from './solver';
import { hasTranslationSymmetry } from './symmetry';
import { TIERS, TIER_IDS, tierTileSets, type TierId } from './tiers';
import { tileClass } from './tiles';

/** Seeds per tier: the larger grids take longer to generate. */
const SEEDS: Record<TierId, number> = { easy: 40, medium: 40, hard: 30, expert: 20 };
const V3_SEEDS: Record<TierId, number> = { easy: 10, medium: 10, hard: 10, expert: 6 };

/** Generates `seeds` puzzles and checks each is valid, within its pattern's cap, and uses a pattern from `patterns` (or none). */
function checkGenerator(generate: (tier: TierId, seed: string) => Generated, patterns: readonly Pattern[], tier: TierId, seeds: number): void {
  const spec = TIERS[tier];
  let accepted = 0;
  for (let k = 0; k < seeds; k++) {
    const { puzzle: p, pattern } = generate(tier, dailySeed(`2027-01-${String(k + 1).padStart(2, '0')}`, tier));
    const label = `${tier} ${k} ${pattern}`;
    expect(p.tier).toBe(tier);
    expect(p.size).toBe(spec.size);
    expect(tierTileSets(tier)).toContainEqual(p.tiles);
    expect(p.givens).toHaveLength(p.size * p.size);
    p.givens.forEach((g, i) => {
      if (g !== null) expect(g, label).toBe(p.solution[i]);
    });
    expect(countSolutions(p, p.givens, 2), label).toBe(1);
    const r = grade(p, spec.rules);
    expect(r.solved, label).toBe(true);
    expect(r.tiles, label).toEqual(p.solution);
    expect(hasTranslationSymmetry(p.solution, p.size), label).toBe(false);
    const count = p.givens.filter((g) => g !== null).length;
    expect(count, label).toBeGreaterThanOrEqual(spec.minGivens);
    if (pattern !== null) {
      accepted++;
      const pat = patterns.find((q) => q.id === pattern);
      expect(pat, label).toBeDefined();
      expect(count, label).toBeLessThanOrEqual(patternCap(pat!, tier));
      expect(pat!.holds(p.size, p.solution, p.givens), label).toBe(true);
    }
  }
  expect(accepted).toBeGreaterThan(0);
}

describe('caps', () => {
  it('has the per-tier caps', () => {
    expect(CAPS).toEqual({ easy: 16, medium: 8, hard: 11, expert: 13 });
  });
  it('gives whole pipes three more', () => {
    const pipes = PATTERNS.find((p) => p.id === 'whole-pipes')!;
    const frame = PATTERNS.find((p) => p.id === 'frame')!;
    expect(patternCap(pipes, 'hard')).toBe(14);
    expect(patternCap(frame, 'hard')).toBe(11);
  });
});

describe('generateV2', () => {
  it('is deterministic per seed', () => {
    const a = generateV2('medium', 'pipedoku:v1:2026-12-02:medium');
    const b = generateV2('medium', 'pipedoku:v1:2026-12-02:medium');
    expect(a).toEqual(b);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    expect(generateV2('medium', 'pipedoku:v1:2026-12-03:medium')).not.toEqual(a);
  });

  for (const tier of TIER_IDS) {
    it(`${tier}: valid puzzles, within the cap, matching the accepted pattern`, () => {
      checkGenerator(generateV2, PATTERNS, tier, SEEDS[tier]);
    }, 300_000);
  }
});

describe('generateV3', () => {
  it('is deterministic per seed', () => {
    const a = generateV3('medium', 'pipedoku:v1:2026-12-04:medium');
    expect(generateV3('medium', 'pipedoku:v1:2026-12-04:medium')).toEqual(a);
  });

  it('never uses inward or outward on easy', () => {
    // Without the tier limit, v3 picks inward for this date's easy puzzle.
    expect(generateV3('easy', dailySeed('2027-12-14', 'easy')).pattern).not.toMatch(/^(inward|outward)$/);
    expect(PATTERNS_V3.filter((p) => p.tiers?.includes('easy') === false).map((p) => p.id)).toEqual(['inward', 'outward']);
  });

  for (const tier of TIER_IDS) {
    it(`${tier}: valid puzzles whose pattern is none or one v3 keeps`, () => {
      checkGenerator(generateV3, PATTERNS_V3, tier, V3_SEEDS[tier]);
    }, 300_000);
  }
});

describe('PATTERNS_V3', () => {
  it('is the v2 patterns without the four scattered ones, in the same order, then inward and outward', () => {
    expect(DROPPED_IN_V3).toEqual(['mirror-lr', 'mirror-diag', 'isolated', 'isolated-diagonal']);
    expect(PATTERNS_V3.map((p) => p.id)).toEqual([...PATTERNS.map((p) => p.id).filter((id) => !DROPPED_IN_V3.includes(id)), 'inward', 'outward']);
    expect(PATTERNS_V3).toHaveLength(PATTERNS.length - 4 + 2);
  });
});

describe('every pattern', () => {
  // Runs each pattern directly, so the ones the generator rarely reaches are checked too. A result may be over the cap.
  const all = [...new Map([...PATTERNS, ...PATTERNS_V3].map((p) => [p.id, p])).values()];
  it.each(all.map((p) => p.id))('%s: any set it returns follows the rule and is solved by the grader', (id) => {
    const pattern = all.find((p) => p.id === id)!;
    let found = 0;
    for (const tier of ['medium', 'hard'] as const) {
      const { size, rules, minGivens } = TIERS[tier];
      for (let k = 0; k < 12; k++) {
        const rng = createRng(`pattern:${id}:${tier}:${k}`);
        const tiles = tileSetFor(tier, rng);
        const solution = asymmetricSolution(tier, size, tiles, rng);
        if (!pattern.applies([...new Set(tiles.map(tileClass))])) continue;
        const cells = pattern.run({ size, tiles, rules, minGivens, cap: CAPS[tier] + pattern.capBonus, rng, solution });
        if (cells === null) continue;
        found++;
        const givens = givensOf(solution, cells);
        expect(pattern.holds(size, solution, givens), `${tier} ${k}`).toBe(true);
        expect(grade({ size, tiles, givens }, rules).solved, `${tier} ${k}`).toBe(true);
        expect(cells.length).toBeGreaterThanOrEqual(minGivens);
      }
    }
    expect(found).toBeGreaterThan(0);
  }, 120_000);
});
