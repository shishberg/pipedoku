import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { fixturePuzzle, smallPuzzle, solve } from '../game/testing';
import { createGame } from '../game/game';
import BoardView from './BoardView.vue';
import { hasArm, tileLabel } from '../engine/tiles';
import { hotbarOrder } from '../engine/hotbarOrder';
import { trackGesture } from './pointerGesture';

type Wrapper = ReturnType<typeof setup>['wrapper'];
const setup = () => {
  const game = createGame(smallPuzzle());
  const wrapper = mount(BoardView, { props: { game, tiles: hotbarOrder(game.puzzle.tiles, 'row') }, attachTo: document.body });
  return { game, wrapper };
};
const hit = (w: Wrapper, cell: number, dir: number) => w.find(`[data-hit][data-cell="${cell}"][data-dir="${dir}"]`);
const gridCell = (w: Wrapper, cell: number) => w.find(`[data-gridcell="${cell}"]`);
const menu = (w: Wrapper) => w.find('[role="menu"]');
const items = (w: Wrapper) => w.findAll('[role="menuitem"]');
/** The tiles in the order the menu and the hotbar show them. */
const order = () => hotbarOrder(smallPuzzle().tiles, 'row');
/** The menu item for a tile, wherever the tile sits in the order. */
const itemFor = (w: Wrapper, tile: number) => items(w)[order().indexOf(tile)]!;
const openMenu = async (w: Wrapper, cell: number) => {
  await gridCell(w, cell).trigger('contextmenu');
  await w.vm.$nextTick();
};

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

    const game = createGame(fixturePuzzle('easy', 'play-seed'));
    const locked = mount(BoardView, { props: { game, tiles: hotbarOrder(game.puzzle.tiles, 'row') }, attachTo: document.body });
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
    expect(game.arms(1)).toEqual(['ghost', 'ghost', 'ghost', 'pipe']);
  });

  it('still shows every tile, all faded, when none fits', async () => {
    const { wrapper, game } = setup();
    // Cell 5 is a finished straight, which is not in the set, and its four neighbours are finished, so none of its walls may change.
    // The straight N+S is not in the set, so it is placed by calling `game.placeTile` directly: neither the hotbar nor wall clicks can make it.
    game.placeTile(5, 5);
    // Cell 0 is a given N+E elbow, so cell 1's west wall is a pipe and cell 1 needs a west arm.
    for (const [cell, tile] of [[1, 12], [4, 12], [6, 3], [9, 3]] as const) game.placeTile(cell, tile);
    for (const c of [1, 4, 5, 6, 9]) expect(game.tiles[c]).not.toBeNull();
    await wrapper.vm.$nextTick();
    await openMenu(wrapper, 5);
    expect(items(wrapper)).toHaveLength(4);
    expect(items(wrapper).every((i) => i.attributes('aria-disabled') === 'true')).toBe(true);
  });

  it('focuses the first enabled item on open', async () => {
    const { wrapper } = setup();
    await openMenu(wrapper, 1);
    const first = order().findIndex((t) => hasArm(t, 3)); // west is a pipe, so the first tile with a west arm is the first enabled
    expect(document.activeElement).toBe(items(wrapper)[first]!.element);
  });

  it('closes on Escape and returns focus to the cell', async () => {
    const { wrapper } = setup();
    await openMenu(wrapper, 5);
    await items(wrapper)[0]!.trigger('keydown', { key: 'Escape' });
    expect(menu(wrapper).exists()).toBe(false);
    expect(document.activeElement).toBe(gridCell(wrapper, 5).element);
  });

  it('closes when the board locks and when the game changes', async () => {
    const game = createGame(fixturePuzzle('easy', 'play-seed'));
    const wrapper = mount(BoardView, { props: { game, tiles: hotbarOrder(game.puzzle.tiles, 'row') }, attachTo: document.body });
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
    const other = createGame(fixturePuzzle('easy', 'other-seed'));
    await wrapper.setProps({ game: other, tiles: hotbarOrder(other.puzzle.tiles, 'row') });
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

  it('stays beside its cell when the window is resized', async () => {
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });
    const { wrapper } = setup();
    await openMenu(wrapper, 5);
    const left = (): number => parseFloat(menu(wrapper).attributes('style')!.match(/left: ([\d.]+)px/)![1]!);
    expect(left()).toBe(8);
    gridCell(wrapper, 5).element.getBoundingClientRect = () => ({ left: 300, top: 100, bottom: 140, width: 40 }) as DOMRect;
    window.dispatchEvent(new Event('resize'));
    await wrapper.vm.$nextTick();
    expect(menu(wrapper).exists()).toBe(true);
    expect(left()).toBe(320);
  });

  it('closes when focus moves out of it, and not when it moves between its items', async () => {
    const { wrapper } = setup();
    await openMenu(wrapper, 5);
    const outside = document.createElement('button');
    document.body.append(outside);
    await items(wrapper)[0]!.trigger('focusout', { relatedTarget: items(wrapper)[1]!.element });
    expect(menu(wrapper).exists()).toBe(true);
    await items(wrapper)[0]!.trigger('focusout', { relatedTarget: outside });
    expect(menu(wrapper).exists()).toBe(false);
  });
});

describe('tile menu and the board', () => {
  it('cancels a drag in progress when the menu opens', async () => {
    const game = createGame(smallPuzzle());
    const gesture = { onStart: vi.fn(), onMove: vi.fn(), onEnd: vi.fn(), onCancel: vi.fn() };
    const wrapper = mount(BoardView, {
      props: { game, tiles: hotbarOrder(game.puzzle.tiles, 'row'), onPress: (e: PointerEvent) => trackGesture(e, gesture) },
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
