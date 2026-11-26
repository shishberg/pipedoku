import { describe, expect, it } from 'vitest';
import { generate } from '../engine/generator';
import { cellArms, fixedWalls, initialBoard, modelOf, wallIndex } from '../engine/board';
import { createGame } from './game';
import { smallPuzzle, solve } from './testing';

const arms = (g: ReturnType<typeof createGame>, cell: number) => [...cellArms(modelOf(g.puzzle), g.board, cell)];
const ghosts = ['ghost', 'ghost', 'ghost', 'ghost'];
/** An open cell and a direction whose wall no given fixes, so cycling it changes the board. */
const freeWall = (p: Parameters<typeof fixedWalls>[0]): [number, 0 | 1 | 2 | 3] => {
  const fixed = fixedWalls(p);
  const m = modelOf(p);
  for (let cell = 0; cell < p.givens.length; cell++) {
    if (p.givens[cell] !== null) continue;
    for (const dir of [0, 1, 2, 3] as const) if (fixed[wallIndex(m, cell, dir)] === null) return [cell, dir];
  }
  throw new Error('no free wall');
};

describe('cycleWall', () => {
  it('skips a state that would make a cell a tile outside the set', () => {
    // Cell 5 with north pipe, south and west none: east none would be a stub, which is not in the set.
    const g = createGame(smallPuzzle());
    g.cycleWall(5, 0);
    g.cycleWall(5, 2); // south pipe is skipped, since north and south pipes match no elbow
    g.cycleWall(5, 3);
    g.cycleWall(5, 3);
    expect(arms(g, 5)).toEqual(['pipe', 'ghost', 'none', 'none']);
    g.cycleWall(5, 1);
    expect(arms(g, 5)[1]).toBe('pipe');
    g.cycleWall(5, 1);
    expect(arms(g, 5)[1]).toBe('ghost');
  });
});

describe('createGame', () => {
  it('starts with the givens set and every other wall ghosted', () => {
    const g = createGame(smallPuzzle());
    expect(arms(g, 0)).toEqual(['pipe', 'pipe', 'none', 'none']);
    expect(g.tiles[0]).toBe(3);
    expect(arms(g, 5)).toEqual(ghosts);
    expect(g.board).toHaveLength(32);
  });

  it('cycles a wall ghost, pipe, none, ghost, on both cells that share it', () => {
    const g = createGame(smallPuzzle());
    g.cycleWall(5, 1);
    expect([arms(g, 5)[1], arms(g, 6)[3]]).toEqual(['pipe', 'pipe']);
    g.cycleWall(6, 3);
    expect([arms(g, 5)[1], arms(g, 6)[3]]).toEqual(['none', 'none']);
    g.cycleWall(5, 1);
    expect([arms(g, 5)[1], arms(g, 6)[3]]).toEqual(['ghost', 'ghost']);
  });

  it('cycles a wall across the wrap', () => {
    const g = createGame(smallPuzzle());
    g.cycleWall(7, 1);
    expect(arms(g, 4)[3]).toBe('pipe');
    g.cycleWall(13, 2);
    expect(arms(g, 1)[0]).toBe('pipe');
  });

  it('ignores cycling a given, or a wall beside one', () => {
    const g = createGame(smallPuzzle());
    const before = g.board;
    g.cycleWall(0, 2);
    g.cycleWall(1, 3);
    g.cycleWall(4, 0);
    g.cycleWall(3, 1);
    expect(g.board).toBe(before);
  });

  it('places a tile as four set walls, shared with the neighbours', () => {
    const g = createGame(smallPuzzle());
    g.placeTile(5, 6);
    expect(arms(g, 5)).toEqual(['none', 'pipe', 'pipe', 'none']);
    expect(arms(g, 6)[3]).toBe('pipe');
    expect(arms(g, 9)[0]).toBe('pipe');
    expect(arms(g, 1)[2]).toBe('none');
    expect(arms(g, 4)[1]).toBe('none');
  });

  it('rejects a placement that contradicts a given, leaving the board unchanged', () => {
    const g = createGame(smallPuzzle());
    g.placeTile(5, 6);
    const before = g.board;
    g.placeTile(1, 6);
    g.placeTile(4, 3);
    g.placeTile(0, 12);
    expect(g.board).toBe(before);
    expect(g.canPlace(1, 6)).toBe(false);
    expect(g.canPlace(1, 9)).toBe(true);
  });

  it('refuses a placement that would change a finished neighbour, and allows one that agrees', () => {
    const g = createGame(smallPuzzle());
    g.placeTile(5, 6); // east pipe, south pipe
    const before = g.board;
    expect(g.canPlace(6, 3)).toBe(false); // no west arm
    g.placeTile(6, 3);
    expect(g.board).toBe(before);
    expect(g.canPlace(6, 12)).toBe(true);
    g.placeTile(6, 12);
    expect(arms(g, 5)).toEqual(['none', 'pipe', 'pipe', 'none']);
    expect(arms(g, 6)[3]).toBe('pipe');
  });

  it('replaces the cell own tile when no finished neighbour is affected', () => {
    const g = createGame(smallPuzzle());
    g.placeTile(5, 6);
    g.placeTile(5, 12);
    expect(arms(g, 5)).toEqual(['none', 'none', 'pipe', 'pipe']);
  });

  it('accepts a placement that agrees with a neighbouring given', () => {
    const g = createGame(smallPuzzle());
    g.placeTile(1, 9);
    expect(arms(g, 1)).toEqual(['pipe', 'none', 'none', 'pipe']);
  });

  it('clears the non-fixed walls of a cell, including the neighbours\' facing arms', () => {
    const g = createGame(smallPuzzle());
    g.placeTile(5, 6);
    g.clearCell(5);
    expect(arms(g, 5)).toEqual(ghosts);
    expect(arms(g, 6)[3]).toBe('ghost');
    expect(arms(g, 9)[0]).toBe('ghost');
  });

  it('keeps fixed walls when clearing a cell beside a given, and ignores clearing a given', () => {
    const g = createGame(smallPuzzle());
    g.placeTile(1, 9);
    g.clearCell(1);
    expect(arms(g, 1)).toEqual(['ghost', 'ghost', 'ghost', 'pipe']);
    const before = g.board;
    g.clearCell(0);
    expect(g.board).toBe(before);
  });

  it('resets to the givens', () => {
    const g = createGame(smallPuzzle());
    g.cycleWall(5, 0);
    g.placeTile(7, 9);
    g.reset();
    expect(g.board).toEqual(initialBoard(g.puzzle));
  });

  it('derives validation and tiles from the board', () => {
    const g = createGame(smallPuzzle());
    expect(g.validation.violations).toEqual([]);
    g.placeTile(5, 6);
    expect(g.tiles[5]).toBe(6);
    expect(g.validation.violations.some((v) => v.type === 'duplicate')).toBe(false);
    g.placeTile(7, 6);
    expect(g.validation.violations.some((v) => v.type === 'duplicate')).toBe(true);
  });

  describe('solving', () => {
    const puzzle = generate('easy', 'game-solve');

    it('records solved, locks the board and tells listeners', () => {
      const g = createGame(puzzle);
      let heard = 0;
      g.onSolved(() => heard++);
      expect(g.solved).toBe(false);
      solve(g);
      expect(g.solved).toBe(true);
      expect(g.locked).toBe(true);
      expect(heard).toBe(1);
    });

    it('tells listeners once, with an edited open cell', () => {
      const g = createGame(puzzle);
      const cells: number[] = [];
      g.onSolved((cell) => cells.push(cell));
      solve(g);
      expect(cells).toHaveLength(1);
      expect(puzzle.givens[cells[0]!]).toBeNull();
    });

    it('ignores every edit while locked', () => {
      const g = createGame(puzzle);
      solve(g);
      const before = g.board;
      const open = puzzle.givens.findIndex((x) => x === null);
      g.cycleWall(open, 0);
      g.placeTile(open, 0);
      g.clearCell(open);
      expect(g.board).toBe(before);
    });

    it('unlocks on reset but remembers it was solved', () => {
      const g = createGame(puzzle);
      solve(g);
      g.reset();
      expect(g.locked).toBe(false);
      expect(g.solved).toBe(true);
      g.cycleWall(...freeWall(puzzle));
      expect(g.board).not.toEqual(initialBoard(puzzle));
    });

    it('reports every change to the saver, including reset', () => {
      const states: boolean[] = [];
      const g = createGame(puzzle, { onChange: (s) => states.push(s.solved) });
      g.cycleWall(...freeWall(puzzle));
      g.reset();
      expect(states).toEqual([false, false]);
    });

    it('starts locked and solved from a saved solved board', () => {
      const first = createGame(puzzle);
      solve(first);
      const g = createGame(puzzle, { board: first.board, solved: true });
      expect(g.locked).toBe(true);
      expect(g.solved).toBe(true);
    });
  });

  describe('undo and redo', () => {
    const puzzle = generate('easy', 'game-undo');
    const open = puzzle.givens.findIndex((x) => x === null);

    it('starts with nothing to undo or redo', () => {
      const g = createGame(smallPuzzle());
      expect([g.canUndo, g.canRedo]).toEqual([false, false]);
      g.undo();
      g.redo();
      expect(g.board).toEqual(initialBoard(g.puzzle));
    });

    it('undoes and redoes a cycled wall', () => {
      const g = createGame(smallPuzzle());
      g.cycleWall(5, 1);
      const after = g.board;
      expect([g.canUndo, g.canRedo]).toEqual([true, false]);
      g.undo();
      expect(g.board).toEqual(initialBoard(g.puzzle));
      expect([g.canUndo, g.canRedo]).toEqual([false, true]);
      g.redo();
      expect(g.board).toBe(after);
      expect([g.canUndo, g.canRedo]).toEqual([true, false]);
    });

    it('undoes and redoes a placed tile and a cleared cell, one step at a time', () => {
      const g = createGame(smallPuzzle());
      g.placeTile(5, 6);
      const placed = g.board;
      g.clearCell(5);
      g.undo();
      expect(g.board).toBe(placed);
      g.undo();
      expect(g.board).toEqual(initialBoard(g.puzzle));
      g.redo();
      expect(g.board).toBe(placed);
      g.redo();
      expect(arms(g, 5)).toEqual(ghosts);
    });

    it('undoes and redoes a reset', () => {
      const g = createGame(smallPuzzle());
      g.cycleWall(5, 0);
      g.placeTile(7, 9);
      const before = g.board;
      g.reset();
      expect(g.board).toEqual(initialBoard(g.puzzle));
      g.undo();
      expect(g.board).toBe(before);
      g.redo();
      expect(g.board).toEqual(initialBoard(g.puzzle));
    });

    it('clears redo when a new edit is made', () => {
      const g = createGame(smallPuzzle());
      g.cycleWall(5, 0);
      g.undo();
      expect(g.canRedo).toBe(true);
      g.cycleWall(6, 0);
      expect(g.canRedo).toBe(false);
      g.redo();
      expect(arms(g, 5)[0]).toBe('ghost');
      expect(arms(g, 6)[0]).toBe('pipe');
    });

    it('records nothing for rejected or unchanged edits, or a reset of the initial board', () => {
      const g = createGame(smallPuzzle());
      g.cycleWall(0, 2);
      g.placeTile(1, 6);
      g.clearCell(5);
      g.reset();
      expect(g.canUndo).toBe(false);
      g.cycleWall(5, 0);
      g.undo();
      g.cycleWall(0, 2);
      g.reset();
      expect(g.canRedo).toBe(true);
    });

    it('keeps nothing from a no-op reset on the redo stack either', () => {
      const g = createGame(smallPuzzle());
      g.cycleWall(5, 0);
      g.reset();
      g.reset();
      g.undo();
      expect(arms(g, 5)[0]).toBe('pipe');
    });

    it('reports undo and redo to the saver', () => {
      const boards: unknown[] = [];
      const g = createGame(smallPuzzle(), { onChange: (s) => boards.push(s.board) });
      g.cycleWall(5, 0);
      const edited = g.board;
      g.undo();
      g.redo();
      expect(boards).toHaveLength(3);
      expect(boards[1]).toEqual(initialBoard(g.puzzle));
      expect(boards[2]).toBe(edited);
    });

    it('cannot undo while the board is solved, until it is reset', () => {
      const g = createGame(puzzle);
      solve(g);
      const solvedBoard = g.board;
      expect(g.canUndo).toBe(false);
      g.undo();
      expect(g.board).toBe(solvedBoard);
      g.reset();
      expect(g.canUndo).toBe(true);
    });

    it('undoing a reset of a solved board locks it again without firing onSolved', () => {
      const g = createGame(puzzle);
      solve(g);
      const solvedBoard = g.board;
      g.reset();
      const cells: number[] = [];
      g.onSolved((c) => cells.push(c));
      g.undo();
      expect(g.board).toBe(solvedBoard);
      expect(g.locked).toBe(true);
      expect(g.solved).toBe(true);
      expect(cells).toEqual([]);
    });

    it('calls onChange with solved when undo lands on a solved board', () => {
      const states: { solved: boolean }[] = [];
      const h = createGame(puzzle, { onChange: (st) => states.push(st) });
      solve(h);
      h.reset();
      states.length = 0;
      h.undo();
      expect(states).toHaveLength(1);
      expect(states[0]!.solved).toBe(true);
    });

    it('does not redo while locked', () => {
      const g = createGame(puzzle);
      solve(g);
      const solvedBoard = g.board;
      g.reset();
      g.undo();
      expect(g.canRedo).toBe(false);
      g.redo();
      expect(g.board).toBe(solvedBoard);
    });

    it('starts without history from a saved board', () => {
      const g = createGame(puzzle, { board: createGame(puzzle).board });
      g.cycleWall(open, 0);
      expect(g.canUndo).toBe(true);
    });
  });
});
