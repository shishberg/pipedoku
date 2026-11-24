import { describe, expect, it } from 'vitest';
import { canPlace, cellArms, finishedTile, fixedWalls, initialBoard, modelOf, nextWall, wallIndex, type Wall } from './board';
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

describe('nextWall', () => {
  const start = initialBoard(puzzle);
  /** Cell 5's north, south and west walls decided; its east wall (shared with cell 6) is left to the test. */
  const around5 = (n: Wall, s: Wall, w: Wall): Wall[] => {
    const b = [...start];
    b[wallIndex(m, 5, 0)] = n;
    b[wallIndex(m, 5, 2)] = s;
    b[wallIndex(m, 5, 3)] = w;
    return b;
  };
  const withEast = (b: readonly Wall[], v: Wall): Wall[] => b.map((x, i) => (i === wallIndex(m, 5, 1) ? v : x));

  it('follows ghost, pipe, none, ghost when nothing is ruled out', () => {
    expect(nextWall(puzzle, start, 5, 1)).toBe('pipe');
    expect(nextWall(puzzle, withEast(start, 'pipe'), 5, 1)).toBe('none');
    expect(nextWall(puzzle, withEast(start, 'none'), 5, 1)).toBe('ghost');
  });

  it('skips none when the cell would then be a stub, which is not in the set', () => {
    const b = around5('pipe', 'none', 'none'); // east pipe gives the elbow N+E, east none gives the stub N
    expect(nextWall(puzzle, b, 5, 1)).toBe('pipe');
    expect(nextWall(puzzle, withEast(b, 'pipe'), 5, 1)).toBe('ghost');
  });

  it('skips pipe when the cell would then be a T, which is not in the set', () => {
    const b = around5('pipe', 'none', 'pipe'); // east pipe gives the T N+E+W, east none gives the elbow N+W
    expect(nextWall(puzzle, b, 5, 1)).toBe('none');
    expect(nextWall(puzzle, withEast(b, 'none'), 5, 1)).toBe('ghost');
  });

  it('moves a wall that holds the ruled-out state on to the next allowed state', () => {
    const b = around5('pipe', 'none', 'pipe');
    expect(nextWall(puzzle, withEast(b, 'pipe'), 5, 1)).toBe('none'); // pipe is ruled out
    const c = around5('pipe', 'none', 'none');
    expect(nextWall(puzzle, withEast(c, 'none'), 5, 1)).toBe('ghost'); // none is ruled out
  });

  it('uses the normal cycle when both states are ruled out', () => {
    const b = around5('none', 'none', 'none'); // a stub or an empty tile, neither in the set
    expect(nextWall(puzzle, b, 5, 1)).toBe('pipe');
    expect(nextWall(puzzle, withEast(b, 'pipe'), 5, 1)).toBe('none');
  });

  it('uses the normal cycle while another wall of both cells is undecided', () => {
    const b = around5('pipe', 'none', 'ghost');
    expect(nextWall(puzzle, b, 5, 1)).toBe('pipe');
    expect(nextWall(puzzle, withEast(b, 'pipe'), 5, 1)).toBe('none');
  });

  it('rules a state out because of the neighbour that shares the wall', () => {
    const b = [...start];
    for (const [d, w] of [[0, 'pipe'], [1, 'none'], [2, 'none']] as const) b[wallIndex(m, 6, d)] = w;
    // Cell 6 would be the stub N if its west wall were none.
    expect(nextWall(puzzle, b, 5, 1)).toBe('pipe');
    expect(nextWall(puzzle, b, 6, 3)).toBe('pipe');
    expect(nextWall(puzzle, withEast(b, 'pipe'), 5, 1)).toBe('ghost');
  });

  it('works across the wrap', () => {
    const b = [...start];
    for (const [d, w] of [[0, 'pipe'], [2, 'none'], [1, 'none']] as const) b[wallIndex(m, 4, d)] = w;
    // Cell 7's east wall is cell 4's west wall, and cell 4 would be the stub N if that wall were none.
    expect(nextWall(puzzle, b, 7, 1)).toBe('pipe');
  });
});
