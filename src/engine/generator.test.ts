import { describe, expect, it } from 'vitest';
import { dailySeed, generate } from './generator';
import { countSolutions } from './solver';
import { grade } from './grader';
import { TIERS, TIER_IDS } from './tiers';
import { hasTranslationSymmetry } from './symmetry';

describe('dailySeed', () => {
  it('formats the seed', () => {
    expect(dailySeed('2026-11-16', 'hard')).toBe('pipedoku:v1:2026-11-16:hard');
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
      for (let d = 1; d <= 30; d++) {
        const day = `2026-04-${String(d).padStart(2, '0')}`;
        const p = generate(tier, `pipedoku:v1:${day}:${tier}`);
        expect(hasTranslationSymmetry(p.solution, p.size), day).toBe(false);
      }
    }, 120_000);
  }
});
