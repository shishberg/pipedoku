import { describe, expect, it } from 'vitest';
import { validate } from './validate';
import { finishedTile, modelOf, wallIndex, type Wall, type Walls } from './board';
import { randomSolution } from './solver';
import { createRng } from './rng';
import { hasArm, tilesOfClasses, N, S, type Dir } from './tiles';
import type { Puzzle } from './generator';

const tiles = tilesOfClasses(['L']);
const size = 4;
const solution = randomSolution({ size, tiles }, createRng('validate'))!;
const puzzle: Puzzle = {
  tier: 'easy',
  size,
  tiles,
  givens: solution.map((t, i) => (i === 0 ? t : null)),
  solution,
};
const m = modelOf(puzzle);

const solvedWalls = (): Wall[] => {
  const walls: Wall[] = [];
  solution.forEach((t, cell) => {
    walls[cell * 2] = hasArm(t, 1) ? 'pipe' : 'none';
    walls[cell * 2 + 1] = hasArm(t, 2) ? 'pipe' : 'none';
  });
  return walls;
};
/** Sets all four walls of a cell to a tile, as a drop would. */
const set = (walls: Wall[], cell: number, tile: number): Walls => {
  for (const d of [0, 1, 2, 3] as Dir[]) walls[wallIndex(m, cell, d)] = hasArm(tile, d) ? 'pipe' : 'none';
  return walls;
};

describe('validate', () => {
  it('reports solved with no violations for the solution', () => {
    const r = validate(puzzle, solvedWalls());
    expect(r.violations).toEqual([]);
    expect(r.solved).toBe(true);
  });

  it('is not solved while a wall is ghosted, and that is not a violation', () => {
    const walls = solvedWalls();
    walls[wallIndex(m, 5, 1)] = 'ghost';
    const r = validate(puzzle, walls);
    expect(r.solved).toBe(false);
    expect(r.violations).toEqual([]);
    expect(finishedTile(m, walls, 5)).toBeNull();
    expect(finishedTile(m, walls, 6)).toBeNull();
  });

  it('flags every copy of a finished tile duplicated in a row', () => {
    const walls = solvedWalls();
    set(walls, 5, 6);
    set(walls, 7, 6);
    const row = validate(puzzle, walls).violations.find((v) => v.type === 'duplicate' && v.line === 'row' && v.index === 1 && v.tile === 6);
    if (row?.type !== 'duplicate') throw new Error('no duplicate');
    expect(row.cells).toEqual(expect.arrayContaining([5, 7]));
  });

  it('flags column duplicates', () => {
    const walls = set(solvedWalls(), 9, solution[1]!);
    const dup = validate(puzzle, walls).violations.find((v) => v.type === 'duplicate' && v.line === 'col' && v.index === 1);
    if (dup?.type !== 'duplicate') throw new Error('no duplicate');
    expect(dup.tile).toBe(solution[1]);
    expect(dup.cells).toEqual(expect.arrayContaining([1, 9]));
  });

  it('flags finished tiles outside the allowed set', () => {
    const r = validate(puzzle, set(solvedWalls(), 6, N | S));
    expect(r.violations.some((v) => v.type === 'not-allowed' && v.cell === 6 && v.tile === (N | S))).toBe(true);
    expect(r.solved).toBe(false);
  });

  it('marks walls of the wrong length as incompatible without throwing', () => {
    for (const walls of [solvedWalls().slice(0, 31), [...solvedWalls(), 'ghost' as const], []]) {
      const r = validate(puzzle, walls);
      expect(r.compatible).toBe(false);
      expect(r.solved).toBe(false);
      expect(r.violations).toEqual([]);
    }
    expect(validate(puzzle, solvedWalls()).compatible).toBe(true);
  });

  it('marks walls that disagree with a given as incompatible', () => {
    const walls = solvedWalls();
    const i = wallIndex(m, 0, 1);
    walls[i] = walls[i] === 'pipe' ? 'none' : 'pipe';
    expect(validate(puzzle, walls).compatible).toBe(false);
  });
});
