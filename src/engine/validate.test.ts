import { describe, expect, it } from 'vitest';
import { armsFromTile, validate, type PlayerBoard, type PlayerCell } from './validate';
import { randomSolution } from './solver';
import { createRng } from './rng';
import { tilesOfClasses, E, N, S } from './tiles';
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

const finished = (t: number): PlayerCell => ({ kind: 'arms', arms: armsFromTile(t) });
const solvedBoard = (): PlayerCell[] =>
  solution.map((t, i) => (i === 0 ? { kind: 'given', tile: t } : finished(t)));

describe('validate', () => {
  it('reports solved with no violations for the solution', () => {
    const r = validate(puzzle, solvedBoard());
    expect(r.violations).toEqual([]);
    expect(r.solved).toBe(true);
  });

  it('is not solved when a cell still has a ghost arm, and that is not a violation', () => {
    const board = solvedBoard();
    board[5] = { kind: 'arms', arms: ['ghost', 'pipe', 'none', 'none'] };
    const r = validate(puzzle, board);
    expect(r.solved).toBe(false);
    expect(r.violations.filter((v) => v.type === 'duplicate' || v.type === 'not-allowed')).toEqual([]);
  });

  it('flags an interior neighbour mismatch on both sides', () => {
    const board = solvedBoard();
    const c = 5;
    const east = solution[c]! & E;
    const arms = [...armsFromTile(solution[c]!)];
    arms[1] = east ? 'none' : 'pipe';
    board[c] = { kind: 'arms', arms: arms as never };
    const r = validate(puzzle, board);
    const mm = r.violations.filter((v) => v.type === 'mismatch');
    expect(mm).toHaveLength(1);
    const v = mm[0]!;
    if (v.type !== 'mismatch') throw new Error();
    expect(new Set([v.a.cell, v.b.cell])).toEqual(new Set([5, 6]));
    expect(r.solved).toBe(false);
  });

  it('flags mismatches across the horizontal and vertical wrap', () => {
    const board = solvedBoard();
    const flip = (cell: number, dir: number) => {
      const arms = [...armsFromTile(solution[cell]!)];
      arms[dir] = arms[dir] === 'pipe' ? 'none' : 'pipe';
      board[cell] = { kind: 'arms', arms: arms as never };
    };
    flip(4, 3);
    const h = validate(puzzle, board).violations.filter((v) => v.type === 'mismatch');
    expect(h).toHaveLength(1);
    const hv = h[0]!;
    if (hv.type !== 'mismatch') throw new Error();
    expect(new Set([hv.a.cell, hv.b.cell])).toEqual(new Set([4, 7]));

    const board2 = solvedBoard();
    const arms = [...armsFromTile(solution[13]!)];
    arms[2] = arms[2] === 'pipe' ? 'none' : 'pipe';
    board2[13] = { kind: 'arms', arms: arms as never };
    const v = validate(puzzle, board2).violations.filter((x) => x.type === 'mismatch');
    expect(v).toHaveLength(1);
    const vv = v[0]!;
    if (vv.type !== 'mismatch') throw new Error();
    expect(new Set([vv.a.cell, vv.b.cell])).toEqual(new Set([13, 1]));
  });

  it('ignores a disagreement where one side is still a ghost', () => {
    const board = solvedBoard();
    board[5] = { kind: 'arms', arms: ['ghost', 'ghost', 'ghost', 'ghost'] };
    expect(validate(puzzle, board).violations).toEqual([]);
  });

  it('flags every copy of a finished tile duplicated in a row or column', () => {
    const board = solvedBoard();
    board[1] = finished(solution[2]!);
    board[3] = finished(solution[2]!);
    const dups = validate(puzzle, board).violations.filter((v) => v.type === 'duplicate');
    const row = dups.find((v) => v.type === 'duplicate' && v.line === 'row' && v.index === 0);
    expect(row).toBeDefined();
    if (row?.type !== 'duplicate') throw new Error();
    expect(row.tile).toBe(solution[2]);
    expect([...row.cells].sort()).toEqual([1, 2, 3]);
  });

  it('flags column duplicates', () => {
    const board = solvedBoard();
    board[4] = finished(solution[0]!);
    const dups = validate(puzzle, board).violations.filter((v) => v.type === 'duplicate');
    expect(dups.some((v) => v.type === 'duplicate' && v.line === 'col' && v.index === 0 && v.cells.length === 2)).toBe(true);
  });

  it('flags finished tiles outside the allowed set', () => {
    const board = solvedBoard();
    board[6] = finished(N | S);
    const r = validate(puzzle, board);
    expect(r.violations.some((v) => v.type === 'not-allowed' && v.cell === 6 && v.tile === (N | S))).toBe(true);
    expect(r.solved).toBe(false);
  });

  it('marks a board of the wrong length as incompatible without throwing', () => {
    for (const board of [solvedBoard().slice(0, 15), [...solvedBoard(), finished(0)], []]) {
      const r = validate(puzzle, board);
      expect(r.compatible).toBe(false);
      expect(r.solved).toBe(false);
      expect(r.violations).toEqual([]);
    }
    expect(validate(puzzle, solvedBoard()).compatible).toBe(true);
  });

  it('is not solved when a given cell holds a different tile', () => {
    const board = solvedBoard();
    const other = tiles.find((t) => t !== solution[0])!;
    board[0] = { kind: 'given', tile: other };
    const r = validate(puzzle, board);
    expect(r.solved).toBe(false);
    expect(r.violations.some((v) => v.type === 'given-changed' && v.cell === 0)).toBe(true);
  });

  it('is not solved when a given cell was replaced by arms of another tile', () => {
    const board = solvedBoard();
    board[0] = finished(solution[1] === solution[0] ? solution[2]! : solution[1]!);
    expect(validate(puzzle, board).solved).toBe(false);
  });

  it('accepts a given cell expressed as matching arms', () => {
    const board = solvedBoard();
    board[0] = finished(solution[0]!);
    expect(validate(puzzle, board).solved).toBe(true);
  });
});
