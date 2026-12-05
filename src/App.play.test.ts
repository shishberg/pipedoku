import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { armsOf, hit, mountApp } from './appTesting';
import { hotbarOrder } from './engine/hotbarOrder';
import { TOUCH_LIFT } from './components/placement';
import { canPlace, neighbourCell } from './engine/board';
import { localDateString } from './engine/daily';
import { createStore, type Store } from './game/storage';
import { fixturePuzzle, memoryBackend } from './game/testing';

const puzzle = fixturePuzzle('easy', 'play-seed');
const open = puzzle.givens.flatMap((g, i) => (g === null ? [i] : []));
const tiles = hotbarOrder(puzzle.tiles, 'row');
/** Open cells with no given beside them, so a drop or click on them is never blocked by a fixed wall. */
const frees = open.filter((c) => ([0, 1, 2, 3] as const).every((d) => puzzle.givens[neighbourCell(puzzle, c, d)] === null));

const DAY = localDateString(new Date(2030, 0, 2));
const today = () => DAY;

const start = async (store: Store = createStore(memoryBackend())) => {
  const wrapper = mountApp({ loader: { load: async () => puzzle }, store, today });
  await flushPromises();
  return { wrapper, store };
};
const slot = (w: VueWrapper, i: number) => w.find(`[data-slot="${i}"]`);
const ghosts = ['ghost', 'ghost', 'ghost', 'ghost'];

afterEach(() => {
  vi.useRealTimers();
});

describe('hotbar', () => {
  it('has one finished-tile slot per allowed tile', async () => {
    const { wrapper } = await start();
    const slots = wrapper.findAll('[data-slot]');
    expect(slots).toHaveLength(puzzle.tiles.length);
    expect(slots.map((s) => Number(s.find('[data-tile]').attributes('data-tile')))).toEqual(tiles);
  });
});

describe('tap to place', () => {
  it('places the selected tile on a tapped cell and keeps the selection for more', async () => {
    const { wrapper } = await start();
    const fits = tiles.findIndex((t) => canPlace(puzzle, frees[0]!, t) && canPlace(puzzle, frees[1]!, t));
    expect(fits).toBeGreaterThanOrEqual(0);
    await slot(wrapper, fits).trigger('click');
    expect(slot(wrapper, fits).attributes('aria-pressed')).toBe('true');
    await hit(wrapper, frees[0]!).trigger('click');
    await hit(wrapper, frees[1]!).trigger('click');
    expect(wrapper.find(`[data-art] [data-cell="${frees[0]}"]`).attributes('data-view')).toBe('tile');
    expect(wrapper.find(`[data-art] [data-cell="${frees[1]}"] [data-tile]`).attributes('data-tile')).toBe(String(tiles[fits]));
    expect(slot(wrapper, fits).attributes('aria-pressed')).toBe('true');
  });

  it('cycles arms again after the selected slot is tapped a second time', async () => {
    const { wrapper } = await start();
    await slot(wrapper, 0).trigger('click');
    await slot(wrapper, 0).trigger('click');
    await hit(wrapper, frees[0]!).trigger('click');
    expect(armsOf(wrapper, frees[0]!)).toEqual(['pipe', 'ghost', 'ghost', 'ghost']);
  });

  it('deselects on Escape', async () => {
    const { wrapper } = await start();
    await slot(wrapper, 1).trigger('click');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flushPromises();
    expect(slot(wrapper, 1).attributes('aria-pressed')).toBe('false');
    await hit(wrapper, frees[0]!).trigger('click');
    expect(armsOf(wrapper, frees[0]!)).toEqual(['pipe', 'ghost', 'ghost', 'ghost']);
  });

  it('never places on a given', async () => {
    const { wrapper } = await start();
    await slot(wrapper, 0).trigger('click');
    const given = puzzle.givens.findIndex((g) => g !== null);
    expect(wrapper.find(`[data-hit][data-cell="${given}"]`).exists()).toBe(false);
  });

  it('leaves a finished neighbour alone when a tapped tile would change it', async () => {
    const { wrapper } = await start();
    const pair = frees.flatMap((a) => ([1, 2] as const).map((d) => ({ a, b: neighbourCell(puzzle, a, d), d }))).find(({ b }) => frees.includes(b))!;
    const east = pair.d === 1;
    const aTile = tiles.findIndex((t) => (east ? (t & 2) !== 0 : (t & 4) !== 0));
    const bBad = tiles.findIndex((t) => (east ? (t & 8) === 0 : (t & 1) === 0));
    await slot(wrapper, aTile).trigger('click');
    await hit(wrapper, pair.a).trigger('click');
    const cellA = () => wrapper.find(`[data-art] [data-cell="${pair.a}"]`);
    expect(cellA().attributes('data-view')).toBe('tile');
    const before = cellA().html();
    await slot(wrapper, bBad).trigger('click');
    await hit(wrapper, pair.b).trigger('click');
    expect(cellA().html()).toBe(before);
    expect(wrapper.find(`[data-art] [data-cell="${pair.b}"]`).attributes('data-view')).not.toBe('tile');
  });

  it('places the numbered hotbar tile from the keyboard', async () => {
    const { wrapper } = await start();
    await wrapper.find(`[data-gridcell="${frees[0]}"]`).trigger('keydown', { key: '3' });
    expect(wrapper.find(`[data-art] [data-cell="${frees[0]}"] [data-tile]`).attributes('data-tile')).toBe(String(tiles[2]));
  });
});

describe('reset', () => {
  it('needs a second tap within 3 seconds', async () => {
    const { wrapper } = await start();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const reset = wrapper.find('[data-reset]');
    await hit(wrapper, frees[0]!).trigger('click');
    await reset.trigger('click');
    expect(reset.attributes('data-armed')).toBe('true');
    expect(armsOf(wrapper, frees[0]!)).not.toEqual(ghosts);
    vi.advanceTimersByTime(3000);
    await flushPromises();
    await reset.trigger('click');
    expect(armsOf(wrapper, frees[0]!)).not.toEqual(ghosts);
    await reset.trigger('click');
    expect(armsOf(wrapper, frees[0]!)).toEqual(ghosts);
  });
});

describe('persistence', () => {
  it('restores progress on reload without asking the loader for a puzzle', async () => {
    const store = createStore(memoryBackend());
    const first = await start(store);
    await hit(first.wrapper, frees[0]!).trigger('click');
    first.wrapper.unmount();
    const load = vi.fn(async () => puzzle);
    const wrapper = mountApp({ loader: { load }, store, today });
    await flushPromises();
    expect(load).not.toHaveBeenCalled();
    expect(armsOf(wrapper, frees[0]!)).toEqual(['pipe', 'ghost', 'ghost', 'ghost']);
  });

  it('opens on the tier that was last selected', async () => {
    const store = createStore(memoryBackend());
    const first = await start(store);
    await first.wrapper.find('[data-value="hard"]').trigger('click');
    first.wrapper.unmount();
    const { wrapper } = await start(store);
    expect(wrapper.find('[data-value="hard"]').attributes('aria-pressed')).toBe('true');
  });
});

describe('solving', () => {
  /** Taps cells until the board solves, which can happen before every open cell is tapped. Returns the last cell tapped. */
  const solveByTapping = async (wrapper: VueWrapper) => {
    let last = -1;
    for (const cell of open) {
      const wanted = slot(wrapper, tiles.indexOf(puzzle.solution[cell]!));
      if (wanted.attributes('aria-pressed') !== 'true') await wanted.trigger('click');
      if (!hit(wrapper, cell).exists()) break;
      await hit(wrapper, cell).trigger('click');
      last = cell;
    }
    return last;
  };

  it('marks the tier once the win has played, records it, and locks the board', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { wrapper, store } = await start();
    expect(wrapper.find('[data-badge]').exists()).toBe(false);
    await solveByTapping(wrapper);
    expect(wrapper.find('[data-water]').exists()).toBe(true);
    expect(wrapper.find('[data-badge]').exists()).toBe(false);
    expect(store.load(DAY, 'easy')?.solved).toBe(true);
    await vi.advanceTimersByTimeAsync(3000);
    expect(wrapper.find('[data-value="easy"] [data-badge]').exists()).toBe(true);
    expect(store.load(DAY, 'easy')?.solved).toBe(true);
    const cell = frees[0]!;
    const before = wrapper.find(`[data-art] [data-cell="${cell}"]`).html();
    await slot(wrapper, (tiles.indexOf(puzzle.solution[cell]!) + 1) % tiles.length).trigger('click');
    expect(hit(wrapper, cell).exists()).toBe(false);
    expect(wrapper.find(`[data-art] [data-cell="${cell}"]`).html()).toBe(before);
  });

  it('shows the check for a tier switched away from mid-win', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { wrapper } = await start();
    await solveByTapping(wrapper);
    expect(wrapper.find('[data-value="easy"] [data-badge]').exists()).toBe(false);
    await wrapper.find('[data-value="hard"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-value="easy"] [data-badge]').exists()).toBe(true);
    await wrapper.find('[data-value="easy"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-value="easy"] [data-badge]').exists()).toBe(true);
  });

  it('unlocks on reset and keeps the check for the day', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { wrapper } = await start();
    await solveByTapping(wrapper);
    const reset = wrapper.find('[data-reset]');
    await reset.trigger('click');
    await reset.trigger('click');
    expect(armsOf(wrapper, frees[0]!)).toEqual(ghosts);
    expect(wrapper.find('[data-value="easy"] [data-badge]').exists()).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flushPromises();
    await hit(wrapper, frees[0]!, 1).trigger('click');
    expect(armsOf(wrapper, frees[0]!)).toEqual(['ghost', 'pipe', 'ghost', 'ghost']);
  });

  it('shows a saved solved tier as checked after a reload', async () => {
    const store = createStore(memoryBackend());
    const first = await start(store);
    await solveByTapping(first.wrapper);
    first.wrapper.unmount();
    const { wrapper } = await start(store);
    expect(wrapper.find('[data-value="easy"] [data-badge]').exists()).toBe(true);
  });

  it('shows a board solved before the page loaded as finished water, with no animation', async () => {
    const store = createStore(memoryBackend());
    const first = await start(store);
    await solveByTapping(first.wrapper);
    first.wrapper.unmount();
    const { wrapper } = await start(store);
    expect(wrapper.find('[data-water]').exists()).toBe(true);
    expect(wrapper.findAll('[data-water]').every((w) => w.attributes('data-mode') === 'static')).toBe(true);
    expect(wrapper.find('.bounce').exists()).toBe(false);
  });

  it('plays the win from the cell that was just edited, and drops the water on reset', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { wrapper } = await start();
    const last = await solveByTapping(wrapper);
    const started = wrapper.findAll('[data-art] [data-water]').filter((w) => w.attributes('data-mode') === 'animate');
    expect(started.length).toBeGreaterThan(0);
    expect(wrapper.find(`[data-art] [data-cell="${last}"] [data-water]`).attributes('style')).toContain('--delay: 0ms');
    await wrapper.find('[data-reset]').trigger('click');
    await wrapper.find('[data-reset]').trigger('click');
    expect(wrapper.find('[data-water]').exists()).toBe(false);
  });
});

describe('pointer drags', () => {
  const pointer = (type: string, x: number, y: number, pointerType = 'touch') =>
    new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType, clientX: x, clientY: y });

  /** Every point reports the board, except those above the viewport top. */
  const stubElementFromPoint = (wrapper: VueWrapper, cell: number) => {
    const target = wrapper.find(`[data-gridcell="${cell}"]`).element;
    const calls: [number, number][] = [];
    document.elementFromPoint = (x: number, y: number) => {
      calls.push([x, y]);
      return y < 0 ? document.body : target;
    };
    return calls;
  };

  const place = async (wrapper: VueWrapper, cell: number) => {
    await slot(wrapper, 0).trigger('click');
    await hit(wrapper, cell).trigger('click');
    await slot(wrapper, 0).trigger('click');
    expect(wrapper.find(`[data-art] [data-cell="${cell}"]`).attributes('data-view')).toBe('tile');
  };

  // A drag leaves a listener that swallows the next click, so this test comes first and clicks before any drag.
  it('shows the pencil sketch of an unfinished cell while it is dragged off the board', async () => {
    const { wrapper } = await start();
    await hit(wrapper, frees[0]!, 1).trigger('click');
    stubElementFromPoint(wrapper, frees[0]!);
    hit(wrapper, frees[0]!, 1).element.dispatchEvent(pointer('pointerdown', 100, 400, 'mouse'));
    window.dispatchEvent(pointer('pointermove', 100, 300, 'mouse'));
    await flushPromises();
    const preview = wrapper.find('[data-drag-preview]');
    expect(preview.find('[data-class="draft"]').attributes('data-mask')).toBe('2');
    const fill = preview.find('.draft-body').attributes('fill')!;
    expect(preview.find(fill.slice(4, -1)).exists()).toBe(true);
    const onBoard = wrapper.find(`[data-art] [data-cell="${frees[0]}"] .draft-outline`).attributes('d');
    expect(preview.find('.draft-outline').attributes('d')).toBe(onBoard);
  });

  it('releasing a touch drag of a placed cell over the board, near the top edge, keeps the tile', async () => {
    const { wrapper } = await start();
    await place(wrapper, frees[0]!);
    stubElementFromPoint(wrapper, frees[0]!);
    hit(wrapper, frees[0]!).element.dispatchEvent(pointer('pointerdown', 100, 100));
    window.dispatchEvent(pointer('pointermove', 100, 130));
    window.dispatchEvent(pointer('pointermove', 100, TOUCH_LIFT - 20));
    window.dispatchEvent(pointer('pointerup', 100, TOUCH_LIFT - 20));
    await flushPromises();
    expect(wrapper.find(`[data-art] [data-cell="${frees[0]}"]`).attributes('data-view')).toBe('tile');
  });

  it('shows a drop that conflicts with a given as blocked, and leaves the board unchanged on release', async () => {
    const { wrapper } = await start();
    const blocked = open.flatMap((cell) => tiles.map((_, i) => ({ cell, i }))).find(({ cell, i }) => !canPlace(puzzle, cell, tiles[i]!))!;
    const art = () => wrapper.find(`[data-art] [data-cell="${blocked.cell}"]`);
    const before = art().attributes('data-view');
    stubElementFromPoint(wrapper, blocked.cell);
    slot(wrapper, blocked.i).element.dispatchEvent(pointer('pointerdown', 100, 400));
    window.dispatchEvent(pointer('pointermove', 100, 300));
    await flushPromises();
    expect(wrapper.find('[data-drop-target]').attributes('data-blocked')).toBe('true');
    window.dispatchEvent(pointer('pointerup', 100, 300));
    await flushPromises();
    expect(art().attributes('data-view')).toBe(before);
    expect(wrapper.find('[data-drop-target]').exists()).toBe(false);
    expect(armsOf(wrapper, blocked.cell).filter((a) => a === 'ghost').length).toBeGreaterThan(0);
  });

  describe('a slot drag released off the board', () => {
    const drag = async (wrapper: VueWrapper, i: number, over: Element | null, end = 'pointerup') => {
      document.elementFromPoint = () => over;
      slot(wrapper, i).element.dispatchEvent(pointer('pointerdown', 100, 400, 'mouse'));
      window.dispatchEvent(pointer('pointermove', 100, 300, 'mouse'));
      window.dispatchEvent(pointer(end, 100, 300, 'mouse'));
      await flushPromises();
    };
    const pressed = (wrapper: VueWrapper, i: number) => slot(wrapper, i).attributes('aria-pressed');

    it('selects the slot when released on the page', async () => {
      const { wrapper } = await start();
      await drag(wrapper, 1, document.body);
      expect(pressed(wrapper, 1)).toBe('true');
    });

    it('selects the slot when released back on the hotbar', async () => {
      const { wrapper } = await start();
      await drag(wrapper, 2, slot(wrapper, 0).element);
      expect(pressed(wrapper, 2)).toBe('true');
    });

    it('keeps an already selected slot selected', async () => {
      const { wrapper } = await start();
      await slot(wrapper, 1).trigger('click');
      await drag(wrapper, 1, document.body);
      expect(pressed(wrapper, 1)).toBe('true');
    });

    it('does not select the slot when the gesture is cancelled', async () => {
      const { wrapper } = await start();
      await drag(wrapper, 1, document.body, 'pointercancel');
      expect(pressed(wrapper, 1)).toBe('false');
    });

    it('places the tile, and does not select the slot, when released on a cell', async () => {
      const { wrapper } = await start();
      await drag(wrapper, 1, wrapper.find(`[data-gridcell="${frees[0]}"]`).element);
      expect(wrapper.find(`[data-art] [data-cell="${frees[0]}"] [data-tile]`).attributes('data-tile')).toBe(String(tiles[1]));
      expect(pressed(wrapper, 1)).toBe('false');
    });
  });

  it('shows a drop that would change a finished neighbour as blocked, and leaves the board unchanged on release', async () => {
    const { wrapper } = await start();
    const pair = frees.flatMap((a) => ([1, 2] as const).map((d) => ({ a, b: neighbourCell(puzzle, a, d), d }))).find(({ b }) => frees.includes(b))!;
    const east = pair.d === 1;
    const aTile = tiles.findIndex((t) => (east ? (t & 2) !== 0 : (t & 4) !== 0));
    const bBad = tiles.findIndex((t) => (east ? (t & 8) === 0 : (t & 1) === 0));
    // Both tiles are allowed on the start board, so only the finished-neighbour rule can block the second drop.
    expect(canPlace(puzzle, pair.a, tiles[aTile]!)).toBe(true);
    expect(canPlace(puzzle, pair.b, tiles[bBad]!)).toBe(true);
    stubElementFromPoint(wrapper, pair.a);
    slot(wrapper, aTile).element.dispatchEvent(pointer('pointerdown', 100, 400));
    window.dispatchEvent(pointer('pointermove', 100, 300));
    window.dispatchEvent(pointer('pointerup', 100, 300));
    await flushPromises();
    const art = () => wrapper.find(`[data-art] [data-cell="${pair.a}"]`);
    const before = armsOf(wrapper, pair.a);
    stubElementFromPoint(wrapper, pair.b);
    slot(wrapper, bBad).element.dispatchEvent(pointer('pointerdown', 100, 400));
    window.dispatchEvent(pointer('pointermove', 100, 300));
    await flushPromises();
    expect(wrapper.find('[data-drop-target]').attributes('data-blocked')).toBe('true');
    window.dispatchEvent(pointer('pointerup', 100, 300));
    await flushPromises();
    expect(armsOf(wrapper, pair.a)).toEqual(before);
    expect(art().attributes('data-view')).toBe('tile');
  });

  it('does not start a drag from an untouched open cell whose only set walls are fixed by a given', async () => {
    const { wrapper } = await start();
    const cell = open.find((c) => !frees.includes(c))!;
    stubElementFromPoint(wrapper, cell);
    hit(wrapper, cell).element.dispatchEvent(pointer('pointerdown', 100, 100));
    window.dispatchEvent(pointer('pointermove', 100, 160));
    await flushPromises();
    expect(wrapper.find('[data-drag-preview]').exists()).toBe(false);
    window.dispatchEvent(pointer('pointerup', 100, 160));
  });

  it('shows a valid drop as not blocked', async () => {
    const { wrapper } = await start();
    stubElementFromPoint(wrapper, frees[0]!);
    slot(wrapper, 0).element.dispatchEvent(pointer('pointerdown', 100, 400));
    window.dispatchEvent(pointer('pointermove', 100, 300));
    await flushPromises();
    expect(wrapper.find('[data-drop-target]').attributes('data-blocked')).toBeUndefined();
    window.dispatchEvent(pointer('pointerup', 100, 300));
  });

  it('aims a touch drag of a hotbar slot above the finger', async () => {
    const { wrapper } = await start();
    const calls = stubElementFromPoint(wrapper, frees[0]!);
    slot(wrapper, 0).element.dispatchEvent(pointer('pointerdown', 100, 400));
    window.dispatchEvent(pointer('pointermove', 100, 300));
    window.dispatchEvent(pointer('pointerup', 100, 300));
    expect(calls.at(-1)).toEqual([100, 300 - TOUCH_LIFT]);
  });

  it('sizes the drag preview from the board width, not from the first cell', async () => {
    const { wrapper } = await start();
    const grid = wrapper.find('[data-board] [role="grid"]').element;
    const width = 100 * puzzle.size;
    grid.getBoundingClientRect = () => ({ width, height: width, x: 0, y: 0, top: 0, left: 0, right: width, bottom: width, toJSON: () => ({}) });
    wrapper.find('[data-gridcell="0"]').element.getBoundingClientRect = () => ({ width: 1 }) as DOMRect;
    stubElementFromPoint(wrapper, frees[0]!);
    slot(wrapper, 0).element.dispatchEvent(pointer('pointerdown', 100, 400));
    window.dispatchEvent(pointer('pointermove', 100, 300));
    await flushPromises();
    expect(wrapper.find('[data-drag-preview]').attributes('style')).toContain('width: 100px');
  });
});

describe('undo and redo', () => {
  const undo = (w: VueWrapper) => w.find('[data-undo]');
  const redo = (w: VueWrapper) => w.find('[data-redo]');
  const key = (init: KeyboardEventInit): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    document.dispatchEvent(e);
    return e;
  };

  it('has labelled buttons that start disabled', async () => {
    const { wrapper } = await start();
    expect(undo(wrapper).attributes('aria-label')).toBe('Undo');
    expect(redo(wrapper).attributes('aria-label')).toBe('Redo');
    expect(undo(wrapper).attributes('aria-disabled')).toBe('true');
    expect(redo(wrapper).attributes('aria-disabled')).toBe('true');
  });

  it('is disabled while no game has loaded', () => {
    const wrapper = mountApp({ loader: { load: () => new Promise(() => undefined) }, today });
    expect(undo(wrapper).attributes('aria-disabled')).toBe('true');
    expect(redo(wrapper).attributes('aria-disabled')).toBe('true');
  });

  it('undoes and redoes a wall with the buttons, enabling each when it can act', async () => {
    const { wrapper } = await start();
    await hit(wrapper, frees[0]!).trigger('click');
    expect(armsOf(wrapper, frees[0]!)[0]).toBe('pipe');
    expect(undo(wrapper).attributes('aria-disabled')).toBeUndefined();
    expect(redo(wrapper).attributes('aria-disabled')).toBe('true');
    await undo(wrapper).trigger('click');
    expect(armsOf(wrapper, frees[0]!)).toEqual(ghosts);
    expect(undo(wrapper).attributes('aria-disabled')).toBe('true');
    expect(redo(wrapper).attributes('aria-disabled')).toBeUndefined();
    await redo(wrapper).trigger('click');
    expect(armsOf(wrapper, frees[0]!)[0]).toBe('pipe');
  });

  it('undoes a reset', async () => {
    const { wrapper } = await start();
    await hit(wrapper, frees[0]!).trigger('click');
    await wrapper.find('[data-reset]').trigger('click');
    await wrapper.find('[data-reset]').trigger('click');
    expect(armsOf(wrapper, frees[0]!)).toEqual(ghosts);
    await undo(wrapper).trigger('click');
    expect(armsOf(wrapper, frees[0]!)[0]).toBe('pipe');
  });

  it('keeps each tier\'s history separate', async () => {
    const { wrapper } = await start();
    await hit(wrapper, frees[0]!).trigger('click');
    await wrapper.findAll('[data-value]')[1]!.trigger('click');
    await flushPromises();
    expect(undo(wrapper).attributes('aria-disabled')).toBe('true');
    await wrapper.findAll('[data-value]')[0]!.trigger('click');
    await flushPromises();
    expect(undo(wrapper).attributes('aria-disabled')).toBeUndefined();
  });

  it('undoes on Ctrl+Z or Cmd+Z, and redoes on Ctrl+Shift+Z, Cmd+Shift+Z or Ctrl+Y', async () => {
    const { wrapper } = await start();
    await hit(wrapper, frees[0]!).trigger('click');
    const arm = () => armsOf(wrapper, frees[0]!)[0];
    expect(key({ key: 'z', ctrlKey: true }).defaultPrevented).toBe(true);
    await flushPromises();
    expect(arm()).toBe('ghost');
    expect(key({ key: 'z', ctrlKey: true, shiftKey: true }).defaultPrevented).toBe(true);
    await flushPromises();
    expect(arm()).toBe('pipe');
    key({ key: 'z', metaKey: true });
    await flushPromises();
    expect(arm()).toBe('ghost');
    key({ key: 'Z', metaKey: true, shiftKey: true });
    await flushPromises();
    expect(arm()).toBe('pipe');
    key({ key: 'z', ctrlKey: true });
    await flushPromises();
    key({ key: 'y', ctrlKey: true });
    await flushPromises();
    expect(arm()).toBe('pipe');
  });

  it('leaves other keys alone, and does not prevent default when there is nothing to undo', async () => {
    const { wrapper } = await start();
    expect(key({ key: 'z', ctrlKey: true }).defaultPrevented).toBe(false);
    await hit(wrapper, frees[0]!).trigger('click');
    expect(key({ key: 'z' }).defaultPrevented).toBe(false);
    expect(key({ key: 'ArrowUp', shiftKey: true }).defaultPrevented).toBe(false);
    expect(key({ key: 'z', ctrlKey: true, altKey: true }).defaultPrevented).toBe(false);
    expect(armsOf(wrapper, frees[0]!)[0]).toBe('pipe');
  });

  it('undoes with Ctrl+Z on a non-Latin layout, where key is not z', async () => {
    const { wrapper } = await start();
    await hit(wrapper, frees[0]!).trigger('click');
    const arm = () => armsOf(wrapper, frees[0]!)[0];
    expect(key({ key: 'я', code: 'KeyZ', ctrlKey: true }).defaultPrevented).toBe(true);
    await flushPromises();
    expect(arm()).toBe('ghost');
    key({ key: 'Я', code: 'KeyZ', ctrlKey: true, shiftKey: true });
    await flushPromises();
    expect(arm()).toBe('pipe');
    key({ key: 'н', code: 'KeyY', ctrlKey: true });
    await flushPromises();
    expect(arm()).toBe('pipe');
    key({ key: 'z', code: 'KeyZ', ctrlKey: true });
    await flushPromises();
    key({ key: 'н', code: 'KeyY', ctrlKey: true });
    await flushPromises();
    expect(arm()).toBe('pipe');
  });

  it('follows the typed letter on a Latin layout where Z is not on KeyZ (AZERTY)', async () => {
    const { wrapper } = await start();
    await hit(wrapper, frees[0]!).trigger('click');
    const arm = () => armsOf(wrapper, frees[0]!)[0];
    expect(key({ key: 'w', code: 'KeyZ', ctrlKey: true }).defaultPrevented).toBe(false);
    await flushPromises();
    expect(arm()).toBe('pipe');
    expect(key({ key: 'z', code: 'KeyW', ctrlKey: true }).defaultPrevented).toBe(true);
    await flushPromises();
    expect(arm()).toBe('ghost');
  });

  it('keeps focus on Undo after the last undo, and the click then does nothing', async () => {
    const { wrapper } = await start();
    await hit(wrapper, frees[0]!).trigger('click');
    const el = undo(wrapper).element as HTMLButtonElement;
    el.focus();
    await undo(wrapper).trigger('click');
    expect(undo(wrapper).attributes('aria-disabled')).toBe('true');
    expect(undo(wrapper).attributes('disabled')).toBeUndefined();
    expect(document.activeElement).toBe(el);
    await redo(wrapper).trigger('click');
    await undo(wrapper).trigger('click');
    await undo(wrapper).trigger('click');
    expect(armsOf(wrapper, frees[0]!)).toEqual(ghosts);
    await redo(wrapper).trigger('click');
    expect(armsOf(wrapper, frees[0]!)[0]).toBe('pipe');
    await redo(wrapper).trigger('click');
    expect(armsOf(wrapper, frees[0]!)[0]).toBe('pipe');
    expect(redo(wrapper).attributes('aria-disabled')).toBe('true');
  });

  it('stops listening once unmounted', async () => {
    const { wrapper } = await start();
    await hit(wrapper, frees[0]!).trigger('click');
    wrapper.unmount();
    expect(key({ key: 'z', ctrlKey: true }).defaultPrevented).toBe(false);
  });
});
