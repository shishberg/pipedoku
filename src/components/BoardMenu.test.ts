import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { cellArms, finishedTile, modelOf } from '../engine/board';
import { generate } from '../engine/generator';
import { createGame } from '../game/game';
import { smallPuzzle, solve } from '../game/testing';
import BoardView from './BoardView.vue';
import { hasArm, tileLabel } from '../engine/tiles';
import { hotbarTiles } from './placement';
import { trackGesture } from './pointerGesture';

type Wrapper = ReturnType<typeof setup>['wrapper'];
const setup = () => {
  const game = createGame(smallPuzzle());
  const wrapper = mount(BoardView, { props: { game, tiles: hotbarTiles(game.puzzle, 'horizontal') }, attachTo: document.body });
  return { game, wrapper };
};
const hit = (w: Wrapper, cell: number, dir: number) => w.find(`[data-hit][data-cell="${cell}"][data-dir="${dir}"]`);
const gridCell = (w: Wrapper, cell: number) => w.find(`[data-gridcell="${cell}"]`);
const menu = (w: Wrapper) => w.find('[role="menu"]');
const items = (w: Wrapper) => w.findAll('[role="menuitem"]');
/** The tiles in the order the menu and the hotbar show them. */
const order = () => hotbarTiles(smallPuzzle(), 'horizontal');
/** The menu item for a tile, wherever the tile sits in the order. */
const itemFor = (w: Wrapper, tile: number) => items(w)[order().indexOf(tile)]!;
const openMenu = async (w: Wrapper, cell: number) => {
  await gridCell(w, cell).trigger('contextmenu');
  await w.vm.$nextTick();
};
const mouse = { pointerType: 'mouse' };
const arms = (g: ReturnType<typeof setup>['game'], cell: number) => [...cellArms(modelOf(g.puzzle), g.board, cell)];

describe('right-click tile menu', () => {
  it('opens on contextmenu over an open cell, lists every tile in hotbar order and stops the browser menu', async () => {
    const { wrapper } = setup();
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    gridCell(wrapper, 5).element.dispatchEvent(event);
    await wrapper.vm.$nextTick();
    expect(event.defaultPrevented).toBe(true);
    expect(menu(wrapper).exists()).toBe(true);
    expect(items(wrapper)).toHaveLength(4);
    expect(items(wrapper).map((i) => i.find('[data-tile]').attributes('data-tile'))).toEqual(order().map(String));
  });

  it('names each item by its tile class and arms', async () => {
    const { wrapper } = setup();
    await openMenu(wrapper, 5);
    expect(items(wrapper).map((i) => i.attributes('aria-label'))).toEqual(order().map(tileLabel));
    expect(items(wrapper).map((i) => i.attributes('aria-label'))).toContain('L, north and east');
  });

  it('leaves the browser menu alone on a given cell and on a locked board', async () => {
    const { wrapper } = setup();
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    gridCell(wrapper, 0).element.dispatchEvent(event);
    await wrapper.vm.$nextTick();
    expect(event.defaultPrevented).toBe(false);
    expect(menu(wrapper).exists()).toBe(false);

    const game = createGame(generate('easy', 'play-seed'));
    const locked = mount(BoardView, { props: { game, tiles: hotbarTiles(game.puzzle, 'horizontal') }, attachTo: document.body });
    solve(game);
    await locked.vm.$nextTick();
    const open = game.puzzle.givens.findIndex((g) => g === null);
    const e2 = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    gridCell(locked, open).element.dispatchEvent(e2);
    await locked.vm.$nextTick();
    expect(e2.defaultPrevented).toBe(false);
    expect(menu(locked).exists()).toBe(false);
  });

  it('fades tiles that do not fit and ignores a click on them', async () => {
    const { wrapper, game } = setup();
    await openMenu(wrapper, 1); // west is a pipe, fixed by the given in cell 0
    const lacksWest = order().map((t) => !hasArm(t, 3));
    expect(lacksWest).toContain(true);
    expect(lacksWest).toContain(false);
    expect(items(wrapper).map((i) => i.attributes('aria-disabled'))).toEqual(lacksWest.map((out) => (out ? 'true' : undefined)));
    expect(items(wrapper).map((i) => i.classes('out'))).toEqual(lacksWest);
    expect(wrapper.find('[data-crossed]').exists()).toBe(false);
    const before = game.board;
    await itemFor(wrapper, 3).trigger('click'); // north and east: no west arm
    expect(game.board).toBe(before);
    expect(menu(wrapper).exists()).toBe(true);
  });

  it('places the chosen tile as one undo step and closes', async () => {
    const { wrapper, game } = setup();
    await openMenu(wrapper, 1);
    await itemFor(wrapper, 9).trigger('click');
    expect(game.tiles[1]).toBe(9);
    expect(menu(wrapper).exists()).toBe(false);
    game.undo();
    expect(arms(game, 1)).toEqual(['ghost', 'ghost', 'ghost', 'pipe']);
  });

  it('still shows every tile, all faded, when none fits', async () => {
    const { wrapper, game } = setup();
    // Cell 5 is a finished straight, which is not in the set, and its four neighbours are finished, so none of its walls may change.
    // The straight N+S is not in the set, so it is placed by calling `game.placeTile` directly: neither the hotbar nor wall clicks can make it.
    game.placeTile(5, 5);
    // Cell 0 is a given N+E elbow, so cell 1's west wall is a pipe and cell 1 needs a west arm.
    for (const [cell, tile] of [[1, 12], [4, 12], [6, 3], [9, 3]] as const) game.placeTile(cell, tile);
    const m = modelOf(game.puzzle);
    for (const c of [1, 4, 5, 6, 9]) expect(finishedTile(m, game.board, c)).not.toBeNull();
    await wrapper.vm.$nextTick();
    await openMenu(wrapper, 5);
    expect(items(wrapper)).toHaveLength(4);
    expect(items(wrapper).every((i) => i.attributes('aria-disabled') === 'true')).toBe(true);
  });

  it('focuses the first enabled item on open, and moves between items with the arrow keys', async () => {
    const { wrapper } = setup();
    await openMenu(wrapper, 1);
    const first = order().findIndex((t) => hasArm(t, 3)); // west is a pipe, so the first tile with a west arm is the first enabled
    const at = (i: number) => items(wrapper)[(i + 4) % 4]!;
    expect(document.activeElement).toBe(at(first).element);
    await at(first).trigger('keydown', { key: 'ArrowRight' });
    expect(document.activeElement).toBe(at(first + 1).element);
    await at(first + 1).trigger('keydown', { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(at(first).element);
    await items(wrapper)[0]!.trigger('keydown', { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(items(wrapper)[3]!.element);
    await items(wrapper)[3]!.trigger('keydown', { key: 'ArrowRight' });
    expect(document.activeElement).toBe(items(wrapper)[0]!.element);
    await items(wrapper)[0]!.trigger('keydown', { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items(wrapper)[3]!.element);
    await items(wrapper)[3]!.trigger('keydown', { key: 'Home' });
    expect(document.activeElement).toBe(items(wrapper)[0]!.element);
    await items(wrapper)[0]!.trigger('keydown', { key: 'End' });
    expect(document.activeElement).toBe(items(wrapper)[3]!.element);
  });

  it('closes on Escape and returns focus to the cell', async () => {
    const { wrapper } = setup();
    await openMenu(wrapper, 5);
    await items(wrapper)[0]!.trigger('keydown', { key: 'Escape' });
    expect(menu(wrapper).exists()).toBe(false);
    expect(document.activeElement).toBe(gridCell(wrapper, 5).element);
  });

  it('closes on a pointerdown outside the menu, but not inside it', async () => {
    const { wrapper } = setup();
    await openMenu(wrapper, 5);
    items(wrapper)[0]!.element.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await wrapper.vm.$nextTick();
    expect(menu(wrapper).exists()).toBe(true);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await wrapper.vm.$nextTick();
    expect(menu(wrapper).exists()).toBe(false);
  });

  it('closes when the board locks and when the game changes', async () => {
    const game = createGame(generate('easy', 'play-seed'));
    const wrapper = mount(BoardView, { props: { game, tiles: hotbarTiles(game.puzzle, 'horizontal') }, attachTo: document.body });
    const open = game.puzzle.givens.findIndex((g) => g === null);
    await openMenu(wrapper, open);
    expect(menu(wrapper).exists()).toBe(true);
    solve(game);
    await wrapper.vm.$nextTick();
    expect(menu(wrapper).exists()).toBe(false);

    game.reset();
    await wrapper.vm.$nextTick();
    await openMenu(wrapper, open);
    expect(menu(wrapper).exists()).toBe(true);
    const other = createGame(generate('easy', 'other-seed'));
    await wrapper.setProps({ game: other, tiles: hotbarTiles(other.puzzle, 'horizontal') });
    expect(menu(wrapper).exists()).toBe(false);
  });

  it('opens one menu at a time, for the last cell chosen', async () => {
    const { wrapper, game } = setup();
    await openMenu(wrapper, 5);
    await openMenu(wrapper, 6);
    expect(wrapper.findAll('[role="menu"]')).toHaveLength(1);
    await items(wrapper)[0]!.trigger('click');
    expect(game.tiles[6]).toBe(3);
    expect(game.tiles[5]).toBeNull();
  });

  it('does not cycle a wall, or show the pressed preview, for the right mouse button', async () => {
    const { wrapper, game } = setup();
    const before = game.board;
    await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
    await hit(wrapper, 5, 1).trigger('pointerdown', { ...mouse, button: 2 });
    expect(wrapper.find('[data-wall-hover][data-pressed]').exists()).toBe(false);
    await hit(wrapper, 5, 1).trigger('click', { button: 2 });
    expect(game.board).toBe(before);
  });

  it('hides the wall preview while the menu is open', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(true);
    await openMenu(wrapper, 5);
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(false);
  });
});

describe('wall preview and click skip a state outside the set', () => {
  const decide = (game: ReturnType<typeof setup>['game']) => {
    // Cell 5: north pipe, south none, west none. East none would make a stub.
    game.cycleWall(5, 0);
    for (const d of [2, 3] as const) {
      game.cycleWall(5, d);
      game.cycleWall(5, d);
    }
  };
  const nexts = (w: Wrapper) => w.findAll('[data-wall-hover] > g')[4]!.findAll('[data-wall-half]').map((h) => h.attributes('data-next'));

  it('previews and applies the same next state', async () => {
    const { wrapper, game } = setup();
    decide(game);
    await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
    expect(nexts(wrapper)).toEqual(['pipe', 'pipe']);
    await hit(wrapper, 5, 1).trigger('click');
    expect(arms(game, 5)[1]).toBe('pipe');
    expect(nexts(wrapper)).toEqual(['ghost', 'ghost']); // none is skipped
    await hit(wrapper, 5, 1).trigger('click');
    expect(arms(game, 5)[1]).toBe('ghost');
  });

  it('applies it to Shift+arrow on a focused cell too', async () => {
    const { wrapper, game } = setup();
    decide(game);
    await gridCell(wrapper, 5).trigger('keydown', { key: 'ArrowRight', shiftKey: true });
    await gridCell(wrapper, 5).trigger('keydown', { key: 'ArrowRight', shiftKey: true });
    expect(arms(game, 5)[1]).toBe('ghost');
  });

  it('treats Ctrl+click with the mouse as a right click: no press, no pressed preview, no wall cycle', async () => {
    const { wrapper, game } = setup();
    const before = game.board;
    await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
    await hit(wrapper, 5, 1).trigger('pointerdown', { ...mouse, button: 0, ctrlKey: true });
    expect(wrapper.emitted('press')).toBeUndefined();
    expect(wrapper.find('[data-wall-hover][data-pressed]').exists()).toBe(false);
    await hit(wrapper, 5, 1).trigger('click', { button: 0, ctrlKey: true });
    expect(game.board).toBe(before);
  });

  it('cancels a drag in progress when the menu opens', async () => {
    const game = createGame(smallPuzzle());
    const gesture = { onStart: vi.fn(), onMove: vi.fn(), onEnd: vi.fn(), onCancel: vi.fn() };
    const wrapper = mount(BoardView, {
      props: { game, tiles: hotbarTiles(game.puzzle, 'horizontal'), onPress: (e: PointerEvent) => trackGesture(e, gesture) },
      attachTo: document.body,
    });
    const zone = hit(wrapper, 5, 1).element;
    const down = new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: 10, clientY: 10 });
    zone.dispatchEvent(down);
    window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: 60, clientY: 10 }));
    expect(gesture.onStart).toHaveBeenCalled();
    await openMenu(wrapper, 5);
    expect(gesture.onCancel).toHaveBeenCalledOnce();
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: 60, clientY: 10 }));
    expect(gesture.onEnd).not.toHaveBeenCalled();
  });

  it('keeps Escape in the menu from reaching document listeners, such as the hotbar deselect', async () => {
    const { wrapper } = setup();
    const seen = vi.fn();
    document.addEventListener('keydown', seen);
    await openMenu(wrapper, 5);
    await items(wrapper)[0]!.trigger('keydown', { key: 'Escape' });
    document.removeEventListener('keydown', seen);
    expect(seen).not.toHaveBeenCalled();
    expect(menu(wrapper).exists()).toBe(false);
  });

  it('only closes the menu on a press outside it: the click that follows does nothing', async () => {
    const { wrapper, game } = setup();
    const before = game.board;
    await openMenu(wrapper, 6);
    const zone = hit(wrapper, 5, 1).element;
    zone.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0 }));
    await wrapper.vm.$nextTick();
    expect(menu(wrapper).exists()).toBe(false);
    zone.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    expect(game.board).toBe(before);
    // The next press and click behave normally.
    zone.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0 }));
    zone.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    expect(game.board).not.toBe(before);
  });

  it('brings the wall preview back when the menu closes', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
    await openMenu(wrapper, 5);
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(false);
    await items(wrapper)[0]!.trigger('keydown', { key: 'Escape' });
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(true);
  });

  describe('on a finished cell', () => {
    const finished = async () => {
      const ctx = setup();
      ctx.game.placeTile(5, 6);
      await ctx.wrapper.vm.$nextTick();
      await openMenu(ctx.wrapper, 5);
      return ctx;
    };

    it('enables the alternatives and marks the current tile', async () => {
      const { wrapper } = await finished();
      expect(items(wrapper).map((i) => i.attributes('aria-disabled'))).toEqual([undefined, undefined, undefined, undefined]);
      expect(items(wrapper).map((i) => i.attributes('aria-current'))).toEqual(order().map((t) => (t === 6 ? 'true' : undefined)));
      expect(items(wrapper).map((i) => i.classes('current'))).toEqual(order().map((t) => t === 6));
    });

    it('marks no tile on an unfinished cell', async () => {
      const { wrapper } = setup();
      await openMenu(wrapper, 5);
      expect(items(wrapper).some((i) => i.attributes('aria-current') !== undefined)).toBe(false);
    });

    it('focuses the current tile on open', async () => {
      const { wrapper } = await finished();
      expect(document.activeElement).toBe(itemFor(wrapper, 6).element);
    });

    it('places an alternative as one undo step', async () => {
      const { wrapper, game } = await finished();
      await itemFor(wrapper, 9).trigger('click');
      expect(game.tiles[5]).toBe(9);
      expect(menu(wrapper).exists()).toBe(false);
      game.undo();
      expect(game.tiles[5]).toBe(6);
    });

    it('closes without an undo step or a board change when the current tile is chosen', async () => {
      const { wrapper, game } = await finished();
      const before = game.board;
      await itemFor(wrapper, 6).trigger('click');
      expect(menu(wrapper).exists()).toBe(false);
      expect(game.board).toBe(before);
      game.undo(); // undoes the placement of the tile, not a no-op step
      expect(game.tiles[5]).toBe(null);
    });
  });
});
