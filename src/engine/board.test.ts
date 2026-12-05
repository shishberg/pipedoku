import { describe, expect, it } from 'vitest';
import { canPlace, canPlaceOn, cellArms, finishedTile, initialBoard, nextWall, pipeMask, wallIndex, wallsFit, type Wall } from './board';
import type { Puzzle } from './puzzle';

/** 4x4, the four elbows, cell 0 is a given N+E elbow. */
const puzzle: Puzzle = {
  tier: 'medium',
  size: 4,
  tiles: [3, 6, 9, 12],
  givens: Array.from({ length: 16 }, (_, i) => (i === 0 ? 3 : null)),
};

describe('wallIndex', () => {
  it('gives a cell its own east and south walls', () => {
    expect(wallIndex(puzzle, 5, 1)).toBe(10);
    expect(wallIndex(puzzle, 5, 2)).toBe(11);
  });

  it('shares each wall with the neighbour that faces it', () => {
    expect(wallIndex(puzzle, 6, 3)).toBe(wallIndex(puzzle, 5, 1));
    expect(wallIndex(puzzle, 9, 0)).toBe(wallIndex(puzzle, 5, 2));
  });

  it('shares walls across the wrap', () => {
    expect(wallIndex(puzzle, 4, 3)).toBe(wallIndex(puzzle, 7, 1));
    expect(wallIndex(puzzle, 1, 0)).toBe(wallIndex(puzzle, 13, 2));
  });
});

describe('initial board', () => {
  it('are the four walls of every given, set from its arms', () => {
    const initial = initialBoard(puzzle);
    expect(cellArms(puzzle, initial, 0)).toEqual(['pipe', 'pipe', 'none', 'none']);
    expect(initial.filter((w) => w !== 'ghost')).toHaveLength(4);
  });

  it('start the board, with every other wall ghosted', () => {
    const board = initialBoard(puzzle);
    expect(board).toHaveLength(32);
    expect(finishedTile(puzzle, board, 0)).toBe(3);
    expect(cellArms(puzzle, board, 1)).toEqual(['ghost', 'ghost', 'ghost', 'pipe']);
    expect(finishedTile(puzzle, board, 5)).toBeNull();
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

describe('canPlaceOn', () => {
  /** The board with `tile` set on all four walls of `cell`, whatever was there. */
  const withTile = (board: readonly Wall[], cell: number, tile: number): Wall[] => {
    const b = [...board];
    for (const d of [0, 1, 2, 3] as const) b[wallIndex(puzzle, cell, d)] = tile & (1 << d) ? 'pipe' : 'none';
    return b;
  };
  const start = initialBoard(puzzle);

  it('keeps the given rules', () => {
    expect(canPlaceOn(puzzle, start, 0, 3)).toBe(false);
    expect(canPlaceOn(puzzle, start, 1, 6)).toBe(false);
    expect(canPlaceOn(puzzle, start, 1, 9)).toBe(true);
  });

  it('allows a tile on an empty board and next to unfinished cells', () => {
    expect(canPlaceOn(puzzle, start, 10, 6)).toBe(true);
    // Cell 11 has only its west wall decided, so it is unfinished and may change.
    expect(canPlaceOn(puzzle, withTile(start, 10, 6), 11, 12)).toBe(true);
  });

  it('refuses a tile that would change a wall of a finished neighbour, on each side', () => {
    const board = withTile(start, 10, 6); // E+S elbow: north none, east pipe, south pipe, west none
    expect(canPlaceOn(puzzle, board, 6, 12)).toBe(false); // above: a south pipe would replace 10's north none
    expect(canPlaceOn(puzzle, board, 6, 9)).toBe(true);
    expect(canPlaceOn(puzzle, board, 14, 6)).toBe(false); // below: no north arm would replace 10's south pipe
    expect(canPlaceOn(puzzle, board, 14, 9)).toBe(true);
    expect(canPlaceOn(puzzle, board, 9, 6)).toBe(false); // west: an east arm would replace 10's west none
    expect(canPlaceOn(puzzle, board, 9, 12)).toBe(true);
    expect(canPlaceOn(puzzle, board, 11, 3)).toBe(false); // east: no west arm would replace 10's east pipe
    expect(canPlaceOn(puzzle, board, 11, 12)).toBe(true);
  });

  it('refuses across the wrap', () => {
    const east = withTile(start, 7, 12); // S+W elbow at the east edge: its east wall is none
    expect(canPlaceOn(puzzle, east, 4, 12)).toBe(false); // 4's west arm would replace it
    expect(canPlaceOn(puzzle, east, 4, 6)).toBe(true);
    const bottom = withTile(start, 13, 6); // its south wall is a pipe, and is cell 1's north wall
    expect(canPlaceOn(puzzle, bottom, 1, 12)).toBe(false);
    expect(canPlaceOn(puzzle, bottom, 1, 9)).toBe(true);
  });

  it('allows replacing the cell own tile when no finished neighbour is affected', () => {
    const board = withTile(start, 10, 6);
    expect(canPlaceOn(puzzle, board, 10, 6)).toBe(true);
    expect(canPlaceOn(puzzle, board, 10, 12)).toBe(true);
  });

  it('refuses replacing the cell own tile when a finished neighbour shares a changing wall', () => {
    const board = withTile(withTile(start, 10, 6), 11, 12); // 11 is finished and shares a pipe with 10
    expect(canPlaceOn(puzzle, board, 10, 12)).toBe(false); // 12 has no east arm, so the shared wall would change
    expect(canPlaceOn(puzzle, board, 10, 3)).toBe(true); // keeps the shared east pipe
  });
});

describe('nextWall', () => {
  const start = initialBoard(puzzle);
  /** Cell 5's north, south and west walls decided; its east wall (shared with cell 6) is left to the test. */
  const around5 = (n: Wall, s: Wall, w: Wall): Wall[] => {
    const b = [...start];
    b[wallIndex(puzzle, 5, 0)] = n;
    b[wallIndex(puzzle, 5, 2)] = s;
    b[wallIndex(puzzle, 5, 3)] = w;
    return b;
  };
  const withEast = (b: readonly Wall[], v: Wall): Wall[] => b.map((x, i) => (i === wallIndex(puzzle, 5, 1) ? v : x));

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

  it('skips a state that no tile fits even while a wall of the cell is still undecided', () => {
    const b = [...start];
    b[wallIndex(puzzle, 5, 0)] = 'pipe';
    b[wallIndex(puzzle, 5, 3)] = 'pipe'; // south is ghost. East pipe would give N+E+W, which no elbow matches; east none fits N+W.
    expect(nextWall(puzzle, b, 5, 1)).toBe('none');
    expect(nextWall(puzzle, withEast(b, 'pipe'), 5, 1)).toBe('none');
    expect(nextWall(puzzle, withEast(b, 'none'), 5, 1)).toBe('ghost');
  });

  it('uses the normal cycle when both states leave a cell with no matching tile', () => {
    const b = [...start];
    b[wallIndex(puzzle, 5, 0)] = 'pipe';
    b[wallIndex(puzzle, 5, 2)] = 'pipe'; // N and S pipes: no elbow, whatever the east wall is
    expect(nextWall(puzzle, b, 5, 1)).toBe('pipe');
    expect(nextWall(puzzle, withEast(b, 'pipe'), 5, 1)).toBe('none');
  });

  it('uses the normal cycle when a cell has one decided wall and every state still matches', () => {
    const b = [...start];
    b[wallIndex(puzzle, 5, 0)] = 'pipe';
    expect(nextWall(puzzle, b, 5, 1)).toBe('pipe');
    expect(nextWall(puzzle, withEast(b, 'pipe'), 5, 1)).toBe('none');
    expect(nextWall(puzzle, withEast(b, 'none'), 5, 1)).toBe('ghost');
  });

  it('checks the neighbour across the wall when it has ghost walls', () => {
    const b = [...start];
    b[wallIndex(puzzle, 6, 0)] = 'pipe';
    b[wallIndex(puzzle, 6, 1)] = 'pipe'; // cell 6: N and E pipes, south ghost. A west pipe would give N+E+W, which no elbow matches.
    expect(nextWall(puzzle, b, 5, 1)).toBe('none');
    expect(nextWall(puzzle, b, 6, 3)).toBe('none');
    expect(nextWall(puzzle, withEast(b, 'none'), 5, 1)).toBe('ghost');
  });

  it('ignores a cell that rules out both states and still applies the skip from the other cell', () => {
    const b = [...start];
    b[wallIndex(puzzle, 5, 0)] = 'pipe';
    b[wallIndex(puzzle, 5, 2)] = 'pipe'; // cell 5 matches no elbow, so it rules out both states
    b[wallIndex(puzzle, 6, 0)] = 'pipe';
    b[wallIndex(puzzle, 6, 1)] = 'pipe'; // cell 6 rules out a west pipe, which would make a T
    expect(nextWall(puzzle, b, 5, 1)).toBe('none');
    expect(nextWall(puzzle, b, 6, 3)).toBe('none');
  });

  it('uses the normal cycle when the cell already sits in a pattern no tile matches', () => {
    const b = around5('pipe', 'pipe', 'none'); // N and S pipes, with west none: no tile, whatever the east wall is
    expect(nextWall(puzzle, b, 5, 1)).toBe('pipe');
    expect(nextWall(puzzle, withEast(b, 'pipe'), 5, 1)).toBe('none');
    expect(nextWall(puzzle, withEast(b, 'none'), 5, 1)).toBe('ghost');
  });

  it('rules a state out because of the neighbour that shares the wall', () => {
    const b = [...start];
    for (const [d, w] of [[0, 'pipe'], [1, 'none'], [2, 'none']] as const) b[wallIndex(puzzle, 6, d)] = w;
    // Cell 6 would be the stub N if its west wall were none.
    expect(nextWall(puzzle, b, 5, 1)).toBe('pipe');
    expect(nextWall(puzzle, b, 6, 3)).toBe('pipe');
    expect(nextWall(puzzle, withEast(b, 'pipe'), 5, 1)).toBe('ghost');
  });

  it('works across the wrap', () => {
    const b = [...start];
    for (const [d, w] of [[0, 'pipe'], [2, 'none'], [1, 'none']] as const) b[wallIndex(puzzle, 4, d)] = w;
    // Cell 7's east wall is cell 4's west wall, and cell 4 would be the stub N if that wall were none.
    expect(nextWall(puzzle, b, 7, 1)).toBe('pipe');
  });
});

describe('wallsFit', () => {
  const solved = (): Wall[] => [...initialBoard(puzzle)];

  it('rejects walls of the wrong length', () => {
    for (const walls of [solved().slice(0, 31), [...solved(), 'ghost' as const], []]) expect(wallsFit(puzzle, walls)).toBe(false);
    expect(wallsFit(puzzle, solved())).toBe(true);
  });

  it('rejects a wall beside a given that differs from it', () => {
    const walls = solved();
    const i = wallIndex(puzzle, 0, 1);
    walls[i] = walls[i] === 'pipe' ? 'none' : 'pipe';
    expect(wallsFit(puzzle, walls)).toBe(false);
  });
});

describe('pipeMask', () => {
  it('sets the bit of each pipe arm and ignores ghosts and sealed walls', () => {
    expect(pipeMask(['pipe', 'none', 'pipe', 'ghost'])).toBe(5);
    expect(pipeMask(['ghost', 'ghost', 'ghost', 'ghost'])).toBe(0);
    expect(pipeMask(['none', 'pipe', 'none', 'pipe'])).toBe(10);
  });

  it('is the tile of a finished cell', () => {
    const start = initialBoard(puzzle);
    expect(pipeMask(cellArms(puzzle, start, 0))).toBe(finishedTile(puzzle, start, 0));
  });
});
