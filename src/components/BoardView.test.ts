import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { generate } from '../engine/generator';
import { createGame } from '../game/game';
import { smallPuzzle, solve } from '../game/testing';
import BoardView from './BoardView.vue';
import { hotbarTiles } from './placement';

const setup = (order?: (tiles: number[]) => number[]) => {
  const game = createGame(smallPuzzle());
  const tiles = hotbarTiles(game.puzzle);
  const wrapper = mount(BoardView, { props: { game, tiles: order ? order(tiles) : tiles }, attachTo: document.body });
  return { game, wrapper };
};
const hit = (w: ReturnType<typeof setup>['wrapper'], cell: number, dir: number) =>
  w.find(`[data-hit][data-cell="${cell}"][data-dir="${dir}"]`);
const arm = (w: ReturnType<typeof setup>['wrapper'], cell: number, dir: number) =>
  w.find(`[data-art] [data-cell="${cell}"] [data-arm][data-dir="${dir}"]`);
const cellEl = (w: ReturnType<typeof setup>['wrapper'], cell: number) =>
  w.find(`[data-art] [data-cell="${cell}"]`);
const place = async (w: ReturnType<typeof setup>['wrapper'], cell: number, tile: number) => {
  // clicks arms until each matches the tile: pipe is one click, none is two
  for (let d = 0; d < 4; d++) {
    const clicks = tile & (1 << d) ? 1 : 2;
    for (let i = 0; i < clicks; i++) await hit(w, cell, d).trigger('click');
  }
};

describe('BoardView', () => {
  it('is a labelled grid of rows and cells, with no visible text', () => {
    const { wrapper } = setup();
    expect(wrapper.find('svg[role="grid"]').attributes('role')).toBe('grid');
    expect(wrapper.findAll('[role="row"]')).toHaveLength(4);
    expect(wrapper.findAll('[role="gridcell"]')).toHaveLength(16);
    expect(wrapper.find('[data-gridcell="6"]').attributes('aria-label')).toMatch(/^row 2 column 3/);
    expect(wrapper.find('[data-gridcell="0"]').attributes('aria-label')).toBe('row 1 column 1, given');
    expect(wrapper.find('svg[role="grid"]').text()).toBe('');
  });

  it('describes the arm states of an open cell in its label', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 5, 1).trigger('click');
    expect(wrapper.find('[data-gridcell="5"]').attributes('aria-label')).toBe(
      'row 2 column 2, north undecided, east pipe, south undecided, west undecided',
    );
  });

  it('gives each open cell four pointer-only arm zones hidden from assistive tech', () => {
    const { wrapper } = setup();
    const zones = wrapper.findAll('[data-hit][data-cell="5"]');
    expect(zones).toHaveLength(4);
    for (const z of zones) expect(z.attributes('aria-hidden')).toBe('true');
    expect(wrapper.findAll('[role="button"]')).toHaveLength(0);
  });

  it('cycles an arm ghost, pipe, none, ghost when clicked', async () => {
    const { wrapper } = setup();
    const states: (string | undefined)[] = [arm(wrapper, 5, 1).attributes('data-state')];
    for (let i = 0; i < 3; i++) {
      await hit(wrapper, 5, 1).trigger('click');
      states.push(arm(wrapper, 5, 1).attributes('data-state'));
    }
    expect(states).toEqual(['ghost', 'pipe', 'none', 'ghost']);
    expect(arm(wrapper, 6, 3).attributes('data-state')).toBe('ghost');
  });

  it('shows an untouched cell as four ghost arms around a hub that turns solid with the first pipe', async () => {
    const { wrapper } = setup();
    expect(cellEl(wrapper, 5).findAll('.ghost-fill')).toHaveLength(4);
    expect(cellEl(wrapper, 5).find('[data-ghost-hub]').exists()).toBe(true);
    expect(cellEl(wrapper, 5).find('[data-hub]').exists()).toBe(false);
    await hit(wrapper, 5, 1).trigger('click');
    expect(cellEl(wrapper, 5).findAll('.ghost-fill')).toHaveLength(3);
    expect(cellEl(wrapper, 5).find('[data-ghost-hub]').exists()).toBe(false);
    expect(cellEl(wrapper, 5).find('[data-hub]').exists()).toBe(true);
    await hit(wrapper, 5, 1).trigger('click');
    expect(cellEl(wrapper, 5).find('.cap').exists()).toBe(true);
    expect(cellEl(wrapper, 5).findAll('.ghost-fill')).toHaveLength(3);
  });

  it('renders a finished tile once all four arms are set', async () => {
    const { wrapper } = setup();
    expect(cellEl(wrapper, 5).attributes('data-view')).toBe('arms');
    await place(wrapper, 5, 6);
    const cell = cellEl(wrapper, 5);
    expect(cell.attributes('data-view')).toBe('tile');
    expect(cell.find('[data-tile]').attributes('data-tile')).toBe('6');
  });

  it('turns a finished tile into the matching new tile or back to arms when an arm is cycled', async () => {
    const { wrapper } = setup();
    await place(wrapper, 5, 6);
    await hit(wrapper, 5, 1).trigger('click');
    expect(cellEl(wrapper, 5).find('[data-tile]').attributes('data-tile')).toBe('4');
    await hit(wrapper, 5, 3).trigger('click');
    expect(cellEl(wrapper, 5).attributes('data-view')).toBe('arms');
    expect(arm(wrapper, 5, 3).attributes('data-state')).toBe('ghost');
    expect(arm(wrapper, 5, 2).attributes('data-state')).toBe('pipe');
    expect(arm(wrapper, 5, 1).attributes('data-state')).toBe('none');
  });

  it('shows a given as a locked tile with no hit zones', async () => {
    const { wrapper, game } = setup();
    const cell = cellEl(wrapper, 0);
    expect(cell.attributes('data-view')).toBe('given');
    expect(cell.find('[data-tile]').attributes('data-tile')).toBe('3');
    expect(wrapper.findAll('[data-hit][data-cell="0"]')).toHaveLength(0);
    game.cycleArm(0, 0);
    expect(game.board[0]).toEqual({ kind: 'given', tile: 3 });
  });

  it('has no hit zones on a solved, locked board, and brings them back on reset', async () => {
    const game = createGame(generate('easy', 'play-seed'));
    const wrapper = mount(BoardView, { props: { game, tiles: hotbarTiles(game.puzzle) }, attachTo: document.body });
    solve(game);
    await wrapper.vm.$nextTick();
    expect(game.locked).toBe(true);
    expect(wrapper.findAll('[data-hit]')).toHaveLength(0);
    game.reset();
    await wrapper.vm.$nextTick();
    expect(wrapper.findAll('[data-hit]').length).toBeGreaterThan(0);
  });

  it('marks both arm ends of a mismatch, across the wrap too', async () => {
    const { wrapper } = setup();
    // cell 3 east pipe meets cell 0 (given N+E) west none, via the wrap
    await hit(wrapper, 3, 1).trigger('click');
    const marked = wrapper.findAll('[data-art] [data-mismatch]').map((m) => `${m.attributes('data-cell')}:${m.attributes('data-dir')}`);
    expect(marked.sort()).toEqual(['0:3', '3:1']);
  });

  it('marks nothing when neighbours agree', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 1, 3).trigger('click'); // pipe west, given cell 0 has east pipe
    expect(wrapper.findAll('[data-mismatch]')).toHaveLength(0);
  });

  it('marks both copies of a tile repeated in a row', async () => {
    const { wrapper } = setup();
    await place(wrapper, 4, 6);
    await place(wrapper, 6, 6);
    const flagged = wrapper.findAll('[data-art] [data-violation="duplicate"]').map((e) => e.attributes('data-cell'));
    expect(flagged.sort()).toEqual(['4', '6']);
  });

  it('marks a finished tile outside the allowed set', async () => {
    const { wrapper } = setup();
    await place(wrapper, 5, 5);
    expect(cellEl(wrapper, 5).attributes('data-violation')).toBe('not-allowed');
    await place(wrapper, 9, 6);
    expect(cellEl(wrapper, 9).attributes('data-violation')).toBeUndefined();
  });

  it('shows the wrap strip as non-interactive copies of the board', () => {
    const { wrapper } = setup();
    expect(wrapper.findAll('[data-wrap] use')).toHaveLength(20);
    expect(wrapper.find('[data-wrap]').attributes('pointer-events')).toBe('none');
  });

  it('keeps every flag on a cell that is both not-allowed and a duplicate', async () => {
    const { wrapper } = setup();
    await place(wrapper, 4, 5);
    await place(wrapper, 6, 5);
    const cell = cellEl(wrapper, 4);
    expect(cell.attributes('data-violation')?.split(' ').sort()).toEqual(['duplicate', 'not-allowed']);
    expect(cell.findAll('.flag').map((f) => f.classes().filter((c) => c !== 'flag')[0]).sort()).toEqual(['duplicate', 'not-allowed']);
  });

  describe('keyboard', () => {
    const cellKey = (w: ReturnType<typeof setup>['wrapper'], cell: number) => w.find(`[data-gridcell="${cell}"]`);
    const tabStops = (w: ReturnType<typeof setup>['wrapper']) =>
      w.findAll('[tabindex="0"]').map((e) => e.attributes('data-gridcell'));

    it('is a single tab stop, and the focused cell carries it', async () => {
      const { wrapper } = setup();
      expect(tabStops(wrapper)).toEqual(['0']);
      expect(wrapper.findAll('[data-hit][tabindex]')).toHaveLength(0);
      await cellKey(wrapper, 5).trigger('focus');
      expect(tabStops(wrapper)).toEqual(['5']);
    });

    it('moves focus with the arrow keys and wraps around the torus', async () => {
      const { wrapper } = setup();
      await cellKey(wrapper, 0).trigger('keydown', { key: 'ArrowRight' });
      expect(tabStops(wrapper)).toEqual(['1']);
      expect(document.activeElement).toBe(cellKey(wrapper, 1).element);
      await cellKey(wrapper, 1).trigger('keydown', { key: 'ArrowLeft' });
      await cellKey(wrapper, 0).trigger('keydown', { key: 'ArrowLeft' });
      expect(tabStops(wrapper)).toEqual(['3']);
      await cellKey(wrapper, 3).trigger('keydown', { key: 'ArrowUp' });
      expect(tabStops(wrapper)).toEqual(['15']);
      await cellKey(wrapper, 15).trigger('keydown', { key: 'ArrowDown' });
      expect(tabStops(wrapper)).toEqual(['3']);
    });

    it('cycles the arm in the arrow direction with Shift, leaving focus where it is', async () => {
      const { wrapper, game } = setup();
      await cellKey(wrapper, 5).trigger('keydown', { key: 'ArrowRight', shiftKey: true });
      expect(arm(wrapper, 5, 1).attributes('data-state')).toBe('pipe');
      await cellKey(wrapper, 5).trigger('keydown', { key: 'ArrowRight', shiftKey: true });
      expect(arm(wrapper, 5, 1).attributes('data-state')).toBe('none');
      await cellKey(wrapper, 5).trigger('keydown', { key: 'ArrowUp', shiftKey: true });
      await cellKey(wrapper, 5).trigger('keydown', { key: 'ArrowDown', shiftKey: true });
      await cellKey(wrapper, 5).trigger('keydown', { key: 'ArrowLeft', shiftKey: true });
      const cell = game.board[5];
      expect(cell?.kind === 'arms' ? [...cell.arms] : []).toEqual(['pipe', 'none', 'pipe', 'pipe']);
    });

    it('places the tile at the digit\'s position in the tile order it was given', async () => {
      const { wrapper, game } = setup((t) => [...t].reverse());
      await cellKey(wrapper, 5).trigger('keydown', { key: '1' });
      const reversedFirst = hotbarTiles(game.puzzle).at(-1)!;
      expect(wrapper.find('[data-art] [data-cell="5"] [data-tile]').attributes('data-tile')).toBe(String(reversedFirst));
    });

    it('clears the cell with Backspace or Delete, and leaves givens alone', async () => {
      const { wrapper, game } = setup();
      game.cycleArm(5, 0);
      game.cycleArm(6, 1);
      await cellKey(wrapper, 5).trigger('keydown', { key: 'Backspace' });
      await cellKey(wrapper, 6).trigger('keydown', { key: 'Delete' });
      expect(arm(wrapper, 5, 0).attributes('data-state')).toBe('ghost');
      expect(arm(wrapper, 6, 1).attributes('data-state')).toBe('ghost');
      await cellKey(wrapper, 0).trigger('keydown', { key: 'Delete' });
      await cellKey(wrapper, 0).trigger('keydown', { key: 'ArrowUp', shiftKey: true });
      expect(game.board[0]).toEqual({ kind: 'given', tile: 3 });
    });

    it('prevents default scrolling only for keys it handles', async () => {
      const { wrapper } = setup();
      const handled = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true, bubbles: true });
      cellKey(wrapper, 0).element.dispatchEvent(handled);
      expect(handled.defaultPrevented).toBe(true);
      const other = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true, bubbles: true });
      cellKey(wrapper, 0).element.dispatchEvent(other);
      expect(other.defaultPrevented).toBe(false);
    });

    it('advertises its shortcuts and draws a focus ring in every cell', () => {
      const { wrapper } = setup();
      expect(wrapper.find('svg[role="grid"]').attributes('aria-keyshortcuts')).toContain('Shift+ArrowRight');
      expect(wrapper.findAll('[data-focus-ring]')).toHaveLength(16);
    });
  });
});
