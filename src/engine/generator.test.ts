import { describe, expect, it } from 'vitest';
import { dailySeed, VERSIONS } from './daily';
import { asymmetricSolution, CAPS, generate, tileSetFor, type Generated } from './generator';
import { grade } from './grader';
import { createRng } from './rng';
import { countSolutions, randomSolution } from './solver';
import { hasTranslationSymmetry } from './symmetry';
import { TIERS, TIER_IDS, tierTileSets, type TierId } from './tiers';
import { tilesOfClasses } from './tiles';

describe('tier sets', () => {
  // The generator redraws until a solution has no translation symmetry, so a set whose solutions all have it would never finish.
  // Nightmare's solutions come from the walk, which `walk.test.ts` covers.
  for (const tier of TIER_IDS.filter((t) => TIERS[t].solution === 'search')) {
    tierTileSets(tier).forEach((tiles, i) => {
      it(`${tier} set ${TIERS[tier].sets[i]!.join('+')} has solutions without translation symmetry`, () => {
        const rng = createRng(`symmetry-probe:${tier}:${i}`);
        const spec = { size: TIERS[tier].size, tiles };
        let found = false;
        for (let draw = 0; draw < 100 && !found; draw++) found = !hasTranslationSymmetry(randomSolution(spec, rng)!, spec.size);
        expect(found).toBe(true);
      }, 60_000);
    });
  }

  it('asymmetricSolution throws instead of looping when every solution has translation symmetry', () => {
    // 10x10 straight+stub+T has only translation-symmetric solutions.
    const tiles = tilesOfClasses(['straight', 'stub', 'T']);
    expect(() => asymmetricSolution(10, tiles, createRng('symmetric'), 3)).toThrow(/tile set stub\+straight\+T/);
  });

  it.each(TIER_IDS)('%s: tileSetFor draws every set of the tier and nothing else', (tier) => {
    const allowed = tierTileSets(tier).map((t) => JSON.stringify(t));
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) seen.add(JSON.stringify(tileSetFor(TIERS[tier], createRng(dailySeed(`day-${i}`, tier)))));
    expect([...seen].sort()).toEqual([...allowed].sort());
  });

  it('tileSetFor is deterministic per seed', () => {
    expect(tileSetFor(TIERS.hard, createRng('s'))).toEqual(tileSetFor(TIERS.hard, createRng('s')));
  });
});

/** Seeds per version and tier: the larger grids take longer to generate. */
const SEEDS: Record<TierId, number>[] = [
  { easy: 6, medium: 6, hard: 4, expert: 3, nightmare: 1 },
  { easy: 40, medium: 40, hard: 30, expert: 20, nightmare: 1 },
  { easy: 10, medium: 10, hard: 10, expert: 6, nightmare: 2 },
  // Only Nightmare differs from v3, and `daily.test.ts` checks that the other tiers match it exactly.
  { easy: 3, medium: 3, hard: 3, expert: 2, nightmare: 2 },
];

describe.each(VERSIONS.map((v, i) => [i + 1, v] as const))('generator v%i', (_n, version) => {
  it('is deterministic per seed and JSON-serialisable', () => {
    const seed = dailySeed(version.from, 'medium');
    const a = generate(version, 'medium', seed);
    expect(generate(version, 'medium', seed)).toEqual(a);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    expect(generate(version, 'medium', dailySeed('2030-01-01', 'medium'))).not.toEqual(a);
  });

  for (const tier of TIER_IDS) {
    it(`${tier}: valid puzzles within the cap, following the pattern they name`, () => {
      const seeds = SEEDS[VERSIONS.indexOf(version)]![tier];
      const spec = TIERS[tier];
      let accepted = 0;
      for (let k = 0; k < seeds; k++) {
        const { puzzle: p, pattern }: Generated = generate(version, tier, dailySeed(`2027-01-${String(k + 1).padStart(2, '0')}`, tier));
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
          const used = version.patterns.find((q) => q.id === pattern);
          expect(used, label).toBeDefined();
          expect(count, label).toBeLessThanOrEqual(CAPS[tier] + used!.capBonus);
          expect(used!.holds(p.size, p.solution, p.givens), label).toBe(true);
        }
      }
      if (version.patterns.length > 0) expect(accepted).toBeGreaterThan(0);
      else expect(accepted).toBe(0);
    }, 300_000);
  }
});

describe('generator v3', () => {
  it('never uses inward or outward on easy', () => {
    // Without the tier limit, v3 picks inward for this date's easy puzzle.
    expect(generate(VERSIONS[2]!, 'easy', dailySeed('2027-12-14', 'easy')).pattern).not.toMatch(/^(inward|outward)$/);
  });
});
