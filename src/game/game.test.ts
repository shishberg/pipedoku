import { describe, expect, it } from 'vitest';
import { createGame } from './game';
import { smallPuzzle } from './testing';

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
});
