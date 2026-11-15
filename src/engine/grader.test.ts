import { describe, expect, it } from 'vitest';
import { grade } from './grader';
import { randomSolution } from './solver';
import { createRng } from './rng';
import { tilesOfClasses } from './tiles';

const spec = { size: 6, tiles: tilesOfClasses(['L', 'T']) };

describe('grader', () => {
  it('solves a fully given grid with no deductions', () => {
    const sol = randomSolution(spec, createRng('g'))!;
    const r = grade({ ...spec, givens: sol }, ['edge', 'single']);
    expect(r.solved).toBe(true);
    expect(r.rulesUsed).toEqual({});
  });

  it('does not solve an empty grid with only the basic rules', () => {
    const r = grade({ ...spec, givens: new Array(36).fill(null) }, ['edge', 'single']);
    expect(r.solved).toBe(false);
  });

  it('solves a grid with one missing given using edge forcing and singles', () => {
    const sol = randomSolution(spec, createRng('g2'))!;
    const givens: (number | null)[] = [...sol];
    givens[14] = null;
    const r = grade({ ...spec, givens }, ['edge', 'single']);
    expect(r.solved).toBe(true);
    expect(Object.keys(r.rulesUsed).length).toBeGreaterThan(0);
  });

  it('reports a contradiction for inconsistent givens', () => {
    const givens: (number | null)[] = new Array(36).fill(null);
    givens[0] = 3;
    givens[1] = 3;
    expect(grade({ ...spec, givens }, ['edge', 'single']).solved).toBe(false);
  });

  it('keeps one entry per cell when a given is not in the tile set', () => {
    const givens: (number | null)[] = new Array(36).fill(null);
    givens[0] = 0;
    const r = grade({ ...spec, givens }, ['edge', 'single']);
    expect(r.solved).toBe(false);
    expect(r.tiles).toEqual(new Array(36).fill(null));
  });
});
