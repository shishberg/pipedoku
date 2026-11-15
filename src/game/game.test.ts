import { describe, expect, it } from 'vitest';
import { generate } from '../engine/generator';
import { createGame, initialBoard } from './game';
import { smallPuzzle, solve } from './testing';

const arms = (g: ReturnType<typeof createGame>, cell: number) => {
  const c = g.board[cell]!;
  if (c.kind !== 'arms') throw new Error('expected arms');
  return c.arms;
};

describe('createGame', () => {
  it('starts with givens locked and every other arm ghosted', () => {
    const g = createGame(smallPuzzle());
    expect(g.board[0]).toEqual({ kind: 'given', tile: 3 });
    expect(arms(g, 1)).toEqual(['ghost', 'ghost', 'ghost', 'ghost']);
    expect(g.board).toHaveLength(16);
  });

  it('cycles an arm ghost, pipe, none, ghost', () => {
    const g = createGame(smallPuzzle());
    g.cycleArm(5, 1);
    expect(arms(g, 5)[1]).toBe('pipe');
    g.cycleArm(5, 1);
    expect(arms(g, 5)[1]).toBe('none');
    g.cycleArm(5, 1);
    expect(arms(g, 5)[1]).toBe('ghost');
  });

  it('keeps arms independent between neighbours', () => {
    const g = createGame(smallPuzzle());
    g.cycleArm(5, 1);
    expect(arms(g, 6)[3]).toBe('ghost');
    expect(arms(g, 5)).toEqual(['ghost', 'pipe', 'ghost', 'ghost']);
  });

  it('ignores cycling a given', () => {
    const g = createGame(smallPuzzle());
    g.cycleArm(0, 2);
    expect(g.board[0]).toEqual({ kind: 'given', tile: 3 });
  });

  it('places a tile as four set arms and clears it back to ghosts', () => {
    const g = createGame(smallPuzzle());
    g.placeTile(4, 6);
    expect(arms(g, 4)).toEqual(['none', 'pipe', 'pipe', 'none']);
    g.clearCell(4);
    expect(arms(g, 4)).toEqual(['ghost', 'ghost', 'ghost', 'ghost']);
  });

  it('ignores placing on and clearing a given', () => {
    const g = createGame(smallPuzzle());
    g.placeTile(0, 12);
    g.clearCell(0);
    expect(g.board[0]).toEqual({ kind: 'given', tile: 3 });
  });

  it('resets to the givens', () => {
    const g = createGame(smallPuzzle());
    g.cycleArm(5, 0);
    g.placeTile(7, 9);
    g.reset();
    expect(arms(g, 5)).toEqual(['ghost', 'ghost', 'ghost', 'ghost']);
    expect(arms(g, 7)).toEqual(['ghost', 'ghost', 'ghost', 'ghost']);
  });

  it('derives validation from the board', () => {
    const g = createGame(smallPuzzle());
    expect(g.validation.violations).toEqual([]);
    g.placeTile(1, 12);
    expect(g.validation.violations.some((v) => v.type === 'mismatch')).toBe(false);
    g.placeTile(3, 3);
    expect(g.validation.violations.some((v) => v.type === 'mismatch')).toBe(true);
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

    it('tells listeners which cell the solving edit changed', () => {
      const g = createGame(puzzle);
      const cells: number[] = [];
      g.onSolved((cell) => cells.push(cell));
      solve(g);
      const last = puzzle.givens.map((x, i) => (x === null ? i : -1)).filter((i) => i >= 0).at(-1);
      expect(cells).toEqual([last]);
    });

    it('ignores every edit while locked', () => {
      const g = createGame(puzzle);
      solve(g);
      const before = g.board;
      const open = puzzle.givens.findIndex((x) => x === null);
      g.cycleArm(open, 0);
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
      g.cycleArm(puzzle.givens.findIndex((x) => x === null), 0);
      expect(g.board).not.toEqual(initialBoard(puzzle));
    });

    it('reports every change to the saver, including reset', () => {
      const states: boolean[] = [];
      const g = createGame(puzzle, { onChange: (s) => states.push(s.solved) });
      g.cycleArm(puzzle.givens.findIndex((x) => x === null), 0);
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
});
