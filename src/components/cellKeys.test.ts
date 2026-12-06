import { describe, expect, it, vi } from 'vitest';
import { createGame } from '../game/game';
import { smallPuzzle } from '../game/testing';
import { hotbarOrder } from '../engine/hotbarOrder';
import { keyShortcuts, onCellKeydown } from './cellKeys';

const setup = (tiles = hotbarOrder(smallPuzzle().tiles, 'row')) => {
  const game = createGame(smallPuzzle());
  const moveFocus = vi.fn();
  const press = (cell: number, key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true, ...init });
    onCellKeydown(e, cell, game, tiles, moveFocus);
    return e;
  };
  return { game, moveFocus, press };
};

describe('onCellKeydown', () => {
  it('moves focus with the arrow keys, in the key\'s direction', () => {
    const { press, moveFocus } = setup();
    press(5, 'ArrowUp');
    press(5, 'ArrowRight');
    press(5, 'ArrowDown');
    press(5, 'ArrowLeft');
    expect(moveFocus.mock.calls).toEqual([[5, 0], [5, 1], [5, 2], [5, 3]]);
  });

  it('cycles the arm in the arrow direction with Shift, leaving focus where it is', () => {
    const { press, game, moveFocus } = setup();
    press(5, 'ArrowRight', { shiftKey: true });
    expect(game.arms(5)[1]).toBe('pipe');
    press(5, 'ArrowRight', { shiftKey: true });
    expect(game.arms(5)[1]).toBe('none');
    press(5, 'ArrowUp', { shiftKey: true });
    press(5, 'ArrowDown', { shiftKey: true });
    press(5, 'ArrowLeft', { shiftKey: true });
    expect([...game.arms(5)]).toEqual(['pipe', 'none', 'none', 'pipe']); // south skips pipe: north and south pipes match no elbow
    expect(moveFocus).not.toHaveBeenCalled();
  });

  it('skips a state the puzzle rules out when it cycles', () => {
    const { press, game } = setup();
    // Cell 5: north pipe, south none, west none. East none would make a stub.
    game.cycleWall(5, 0);
    for (const d of [2, 3] as const) {
      game.cycleWall(5, d);
      game.cycleWall(5, d);
    }
    press(5, 'ArrowRight', { shiftKey: true });
    press(5, 'ArrowRight', { shiftKey: true });
    expect(game.arms(5)[1]).toBe('ghost');
  });

  it('places the tile at the digit\'s position in the tile order it was given', () => {
    const order = hotbarOrder(smallPuzzle().tiles, 'row');
    const { press, game } = setup([...order].reverse());
    press(5, '1');
    expect(game.tiles[5]).toBe(order.at(-1));
  });

  it('places the tenth tile with the 0 key', () => {
    const order = hotbarOrder(smallPuzzle().tiles, 'row');
    const { press, game } = setup(Array.from({ length: 10 }, (_, i) => order[i === 9 ? 3 : 0]!));
    press(5, '0');
    expect(game.tiles[5]).toBe(order[3]);
  });

  it('ignores a digit with no tile, and a digit key that would change the finished neighbour', () => {
    const { press, game } = setup();
    const order = hotbarOrder(smallPuzzle().tiles, 'row');
    const before = game.board;
    press(5, '9');
    expect(game.board).toBe(before);
    game.placeTile(5, 6);
    const placed = game.board;
    // Cell 5 is E+S, so cell 6 must keep its west arm. Tile 3 (N+E) has none and would change cell 5.
    press(6, String((order.indexOf(3) + 1) % 10));
    expect(game.board).toBe(placed);
    press(6, String((order.indexOf(12) + 1) % 10));
    expect(game.board).not.toBe(placed);
  });

  it('clears the cell with Backspace or Delete, and leaves givens alone', () => {
    const { press, game } = setup();
    game.cycleWall(5, 0);
    game.cycleWall(6, 1);
    press(5, 'Backspace');
    press(6, 'Delete');
    expect(game.arms(5)[0]).toBe('ghost');
    expect(game.arms(6)[1]).toBe('ghost');
    const before = game.board;
    press(0, 'Delete');
    press(0, 'ArrowUp', { shiftKey: true });
    expect(game.board).toBe(before);
  });

  it('prevents default scrolling only for keys it handles', () => {
    const { press } = setup();
    expect(press(0, 'ArrowDown').defaultPrevented).toBe(true);
    expect(press(0, 'Delete').defaultPrevented).toBe(true);
    expect(press(0, '1').defaultPrevented).toBe(true);
    expect(press(0, 'Tab').defaultPrevented).toBe(false);
  });

  it('leaves shortcuts with Ctrl, Alt or Meta to the browser', () => {
    const { press, moveFocus, game } = setup();
    const before = game.board;
    for (const init of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      expect(press(5, 'ArrowRight', init).defaultPrevented).toBe(false);
      press(5, '1', init);
    }
    expect(moveFocus).not.toHaveBeenCalled();
    expect(game.board).toBe(before);
  });
});

describe('onCellKeydown with 16 tiles', () => {
  it('places tiles 1, 9 and 10 with the digit keys 1, 9 and 0', () => {
    const tiles = Array.from({ length: 16 }, (_, i) => 15 - i);
    const game = createGame(smallPuzzle());
    const place = vi.spyOn(game, 'placeTile');
    for (const key of ['1', '9', '0']) onCellKeydown(new KeyboardEvent('keydown', { key, cancelable: true }), 5, game, tiles, vi.fn());
    expect(place.mock.calls).toEqual([[5, 15], [5, 7], [5, 6]]);
  });
});

describe('keyShortcuts', () => {
  it('lists the arrow and delete keys', () => {
    expect(keyShortcuts(4)).toContain('Shift+ArrowRight');
    expect(keyShortcuts(4)).toContain('Backspace');
  });

  it('lists only the digit keys that have a tile, 0 for the tenth', () => {
    const digits = (n: number) => keyShortcuts(n).split(' ').filter((k) => /^\d$/.test(k));
    expect(digits(4)).toEqual(['1', '2', '3', '4']);
    expect(digits(9)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
    expect(digits(10)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
    expect(digits(12)).toEqual(digits(10));
    expect(digits(16)).toEqual(digits(10));
  });
});
