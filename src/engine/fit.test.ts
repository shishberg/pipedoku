import { describe, expect, it } from 'vitest';
import { initialBoard, modelOf, wallIndex, type Wall } from './board';
import { tileFits } from './fit';
import type { Puzzle } from './generator';
import { DIRS, hasArm } from './tiles';

/** 4x4, the four elbows, cell 0 is a given N+E elbow. */
const puzzle: Puzzle = {
  tier: 'medium',
  size: 4,
  tiles: [3, 6, 9, 12],
  givens: Array.from({ length: 16 }, (_, i) => (i === 0 ? 3 : null)),
};
const m = modelOf(puzzle);
const start = initialBoard(puzzle);

const withTile = (board: readonly Wall[], cell: number, tile: number): Wall[] => {
  const next = [...board];
  for (const d of DIRS) next[wallIndex(m, cell, d)] = hasArm(tile, d) ? 'pipe' : 'none';
  return next;
};
const withWalls = (board: readonly Wall[], cell: number, walls: readonly (readonly [0 | 1 | 2 | 3, Wall])[]): Wall[] => {
  const next = [...board];
  for (const [d, w] of walls) next[wallIndex(m, cell, d)] = w;
  return next;
};

describe('tileFits', () => {
  it('fits every tile of the set in an open cell of an empty board', () => {
    for (const t of puzzle.tiles) expect(tileFits(puzzle, start, 10, t)).toBe(true);
  });

  it('refuses a given, and a tile that disagrees with a wall a given fixes', () => {
    expect(tileFits(puzzle, start, 0, 3)).toBe(false);
    expect(tileFits(puzzle, start, 1, 6)).toBe(false); // west must be a pipe
    expect(tileFits(puzzle, start, 1, 9)).toBe(true);
  });

  it('refuses a tile that would overwrite a wall the player decided', () => {
    const b = withWalls(start, 5, [[1, 'pipe']]);
    expect(tileFits(puzzle, b, 5, 3)).toBe(true);
    expect(tileFits(puzzle, b, 5, 9)).toBe(false);
    const c = withWalls(start, 5, [[1, 'none']]);
    expect(tileFits(puzzle, c, 5, 3)).toBe(false);
    expect(tileFits(puzzle, c, 5, 9)).toBe(true);
  });

  it("refuses a tile already in the cell's row", () => {
    const b = withTile(start, 5, 6);
    expect(tileFits(puzzle, b, 7, 6)).toBe(false);
    expect(tileFits(puzzle, b, 7, 3)).toBe(true);
  });

  it("refuses a tile already in the cell's column", () => {
    const b = withTile(start, 5, 6);
    expect(tileFits(puzzle, b, 13, 6)).toBe(false);
    expect(tileFits(puzzle, b, 13, 3)).toBe(true);
  });

  it('refuses a tile that would finish a neighbour as a tile outside the set', () => {
    // Cell 6 has north pipe, east and south none: its west wall decides between the elbow N+W and the stub N.
    const b = withWalls(start, 6, [[0, 'pipe'], [1, 'none'], [2, 'none']]);
    expect(tileFits(puzzle, b, 5, 3)).toBe(true); // east arm: cell 6 becomes 9
    expect(tileFits(puzzle, b, 5, 12)).toBe(false); // no east arm: cell 6 becomes a stub
  });

  it('refuses a tile that would finish a neighbour as a duplicate', () => {
    const b = withWalls(start, 6, [[0, 'pipe'], [1, 'none'], [2, 'none']]);
    const dup = withTile(b, 14, 9); // a 9 in cell 6's column
    expect(tileFits(puzzle, b, 5, 3)).toBe(true);
    expect(tileFits(puzzle, dup, 5, 3)).toBe(false);
  });

  it('ignores violations that were already on the board elsewhere', () => {
    const b = withTile(withTile(start, 8, 3), 10, 3); // two 3s in row 2
    expect(tileFits(puzzle, b, 5, 6)).toBe(true);
  });

  describe('on a finished cell', () => {
    it('fits the other tiles when its neighbours are unfinished', () => {
      const b = withTile(start, 5, 3);
      for (const t of puzzle.tiles) expect(tileFits(puzzle, b, 5, t)).toBe(true);
    });

    it('refuses a tile that would change a wall shared with a finished neighbour', () => {
      // Cell 6 is a finished 9 (north and west arms), so cell 5's east wall is a pipe it keeps.
      const b = withTile(withTile(start, 5, 3), 6, 9);
      expect(tileFits(puzzle, b, 5, 3)).toBe(true);
      expect(tileFits(puzzle, b, 5, 12)).toBe(false); // no east arm
      expect(tileFits(puzzle, b, 5, 9)).toBe(false); // no east arm
    });

    it('still refuses a tile that disagrees with a wall a given fixes', () => {
      const b = withTile(start, 1, 12); // west is a pipe, fixed by the given in cell 0
      expect(tileFits(puzzle, b, 1, 6)).toBe(false); // no west arm
      expect(tileFits(puzzle, b, 1, 12)).toBe(true);
    });

    it('still refuses a tile that creates a violation', () => {
      const b = withTile(withTile(start, 5, 3), 7, 6); // a 6 in cell 5's row
      expect(tileFits(puzzle, b, 5, 6)).toBe(false);
      expect(tileFits(puzzle, b, 5, 9)).toBe(true);
    });
  });
});
