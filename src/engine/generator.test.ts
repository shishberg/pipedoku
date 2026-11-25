import { describe, expect, it } from 'vitest';
import { asymmetricSolution, dailySeed, generate, tileSetFor } from './generator';
import { createRng } from './rng';
import { countSolutions, randomSolution } from './solver';
import { grade } from './grader';
import { TIERS, TIER_IDS, tierTileSets } from './tiers';
import { tilesOfClasses } from './tiles';
import { hasTranslationSymmetry } from './symmetry';

describe('dailySeed', () => {
  it('formats the seed', () => {
    expect(dailySeed('2026-11-16', 'hard')).toBe('pipedoku:v1:2026-11-16:hard');
  });
});

describe('tier sets', () => {
  // The generator redraws until a solution has no translation symmetry, so a set whose solutions all have it would never finish.
  for (const tier of TIER_IDS) {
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
    expect(() => asymmetricSolution('expert', 10, tiles, createRng('symmetric'), 3)).toThrow(/tier expert with tile set stub\+straight\+T/);
  });

  it.each(TIER_IDS)('%s: tileSetFor draws every set of the tier and nothing else', (tier) => {
    const allowed = tierTileSets(tier).map((t) => JSON.stringify(t));
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) seen.add(JSON.stringify(tileSetFor(tier, createRng(`pipedoku:v1:day-${i}:${tier}`))));
    expect([...seen].sort()).toEqual([...allowed].sort());
  });

  it('tileSetFor is deterministic per seed', () => {
    expect(tileSetFor('hard', createRng('s'))).toEqual(tileSetFor('hard', createRng('s')));
  });
});

describe('generate', () => {
  it('is deterministic per seed and JSON-serialisable', () => {
    const a = generate('easy', 'pipedoku:v1:2026-01-01:easy');
    const b = generate('easy', 'pipedoku:v1:2026-01-01:easy');
    expect(a).toEqual(b);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    const c = generate('easy', 'pipedoku:v1:2026-01-02:easy');
    expect(c).not.toEqual(a);
  });

  for (const tier of TIER_IDS) {
    it(`${tier}: unique, consistent with its solution, solvable by the tier's grader`, () => {
      for (const day of ['2026-03-01', '2026-03-02']) {
        const p = generate(tier, `pipedoku:v1:${day}:${tier}`);
        expect(p.tier).toBe(tier);
        expect(p.size).toBe(TIERS[tier].size);
        expect(tierTileSets(tier)).toContainEqual(p.tiles);
        expect(p.givens).toHaveLength(p.size * p.size);
        expect(p.tiles).toEqual([...p.tiles].sort((x, y) => x - y));
        p.givens.forEach((g, i) => {
          if (g !== null) expect(g).toBe(p.solution[i]);
        });
        expect(countSolutions(p, p.givens, 2)).toBe(1);
        const r = grade(p, TIERS[tier].rules);
        expect(r.solved).toBe(true);
        expect(r.tiles).toEqual(p.solution);
        const given = p.givens.filter((g) => g !== null).length;
        expect(given).toBeLessThanOrEqual(p.size * p.size * 0.5);
        expect(given).toBeGreaterThanOrEqual(TIERS[tier].minGivens);
      }
    }, 60_000);
  }

  for (const tier of TIER_IDS) {
    it(`${tier}: daily solutions have no translation symmetry`, () => {
      for (let d = 1; d <= (TIERS[tier].size === 10 ? 12 : 30); d++) {
        const day = `2026-04-${String(d).padStart(2, '0')}`;
        const p = generate(tier, `pipedoku:v1:${day}:${tier}`);
        expect(hasTranslationSymmetry(p.solution, p.size), day).toBe(false);
      }
    }, 120_000);
  }
});
