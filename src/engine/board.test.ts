import { describe, expect, it } from 'vitest';
import { canPlace, cellArms, finishedTile, fixedWalls, initialBoard, modelOf, wallIndex } from './board';
import type { Puzzle } from './generator';

/** 4x4, the four elbows, cell 0 is a given N+E elbow. */
const puzzle: Puzzle = {
  tier: 'medium',
  size: 4,
  tiles: [3, 6, 9, 12],
  givens: Array.from({ length: 16 }, (_, i) => (i === 0 ? 3 : null)),
  solution: [],
};
const m = modelOf(puzzle);

describe('wallIndex', () => {
  it('gives a cell its own east and south walls', () => {
    expect(wallIndex(m, 5, 1)).toBe(10);
    expect(wallIndex(m, 5, 2)).toBe(11);
  });

  it('shares each wall with the neighbour that faces it', () => {
    expect(wallIndex(m, 6, 3)).toBe(wallIndex(m, 5, 1));
    expect(wallIndex(m, 9, 0)).toBe(wallIndex(m, 5, 2));
  });

  it('shares walls across the wrap', () => {
    expect(wallIndex(m, 4, 3)).toBe(wallIndex(m, 7, 1));
    expect(wallIndex(m, 1, 0)).toBe(wallIndex(m, 13, 2));
  });
});

describe('fixed walls', () => {
  it('are the four walls of every given, set from its arms', () => {
    const fixed = fixedWalls(puzzle);
    expect(cellArms(m, fixed.map((f) => f ?? 'ghost'), 0)).toEqual(['pipe', 'pipe', 'none', 'none']);
    expect(fixed.filter((f) => f !== null)).toHaveLength(4);
  });

  it('start the board, with every other wall ghosted', () => {
    const board = initialBoard(puzzle);
    expect(board).toHaveLength(32);
    expect(finishedTile(m, board, 0)).toBe(3);
    expect(cellArms(m, board, 1)).toEqual(['ghost', 'ghost', 'ghost', 'pipe']);
    expect(finishedTile(m, board, 5)).toBeNull();
  });
});

describe('canPlace', () => {
  it('refuses a given', () => {
    expect(canPlace(puzzle, 0, 3)).toBe(false);
  });

  it('refuses a tile that contradicts a neighbouring given, and allows one that agrees', () => {
    expect(canPlace(puzzle, 1, 6)).toBe(false); // west must be a pipe
    expect(canPlace(puzzle, 1, 9)).toBe(true);
    expect(canPlace(puzzle, 4, 3)).toBe(false); // north must be sealed
    expect(canPlace(puzzle, 4, 6)).toBe(true);
  });

  it('allows anything away from the givens', () => {
    for (const t of puzzle.tiles) expect(canPlace(puzzle, 10, t)).toBe(true);
  });
});
