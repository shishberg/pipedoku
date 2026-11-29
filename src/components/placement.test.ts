import { injectLayout, provideLayout } from '../ui/index.ts';
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createGame } from '../game/game';
import { smallPuzzle } from '../game/testing';
import { hotbarTiles, usePlacement } from './placement';

afterEach(() => vi.unstubAllGlobals());

/** Mounts `usePlacement` in a shell that tracks the layout, and returns a function that flips it. */
function setup(side: boolean) {
  let flip: () => void = () => {};
  const query = { matches: side, addEventListener: (_: string, f: () => void) => (flip = f), removeEventListener() {} };
  vi.stubGlobal('matchMedia', () => query);
  const game = createGame(smallPuzzle());
  let placement!: ReturnType<typeof usePlacement>;
  const Inner = defineComponent({
    setup() {
      placement = usePlacement(game, injectLayout());
      return () => h('div');
    },
  });
  const Shell = defineComponent({
    setup() {
      provideLayout();
      return () => h(Inner);
    },
  });
  mount(Shell);
  const setHeight = (h: number) => {
    vi.stubGlobal('innerHeight', h);
    window.dispatchEvent(new Event('resize'));
  };
  return { game, placement, setSide: (v: boolean) => ((query.matches = v), flip()), setHeight };
}

describe('usePlacement tile order', () => {
  it('lays tiles out for a row under the board, and for a column in the side layout', async () => {
    const { game, placement, setSide } = setup(false);
    expect(placement.tiles.value).toEqual(hotbarTiles(game.puzzle, 'row'));
    setSide(true);
    await Promise.resolve();
    expect(placement.tiles.value).toEqual(hotbarTiles(game.puzzle, 'column'));
    expect(placement.tiles.value).not.toEqual(hotbarTiles(game.puzzle, 'row'));
  });

  it('starts in the column order when the side layout is already on', () => {
    const { game, placement } = setup(true);
    expect(placement.tiles.value).toEqual(hotbarTiles(game.puzzle, 'column'));
  });

  it('keeps the same tile selected when the layout flips', async () => {
    const { game, placement, setSide } = setup(false);
    const tile = hotbarTiles(game.puzzle, 'row')[2]!;
    placement.toggle(2);
    expect(placement.armed.value).toBe(tile);
    setSide(true);
    await Promise.resolve();
    expect(placement.tiles.value[placement.selected.value!]).toBe(tile);
    expect(placement.armed.value).toBe(tile);
  });

  it('selects the dragged tile, not its old slot, when the layout flips during a drag released off the board', async () => {
    const { game, placement, setSide } = setup(false);
    const tile = hotbarTiles(game.puzzle, 'row')[2]!;
    const down = new PointerEvent('pointerdown', { pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, clientX: 0, clientY: 0 });
    Object.defineProperty(down, 'currentTarget', { value: document.createElement('button') });
    placement.pressSlot(down, 2);
    const at = (type: string, x: number) => window.dispatchEvent(new PointerEvent(type, { pointerId: 1, isPrimary: true, pointerType: 'mouse', clientX: x, clientY: 0 }));
    at('pointermove', 50);
    setSide(true);
    await Promise.resolve();
    at('pointerup', 50); // over no board cell
    expect(placement.tiles.value[placement.selected.value!]).toBe(tile);
  });

  it('leaves nothing selected when nothing was', async () => {
    const { placement, setSide } = setup(false);
    setSide(true);
    await Promise.resolve();
    expect(placement.selected.value).toBeNull();
  });

  describe('two columns', () => {
    it('uses the two-column order in the side layout when the window is too short for one column', async () => {
      const { game, placement, setHeight } = setup(true);
      expect(placement.columns.value).toBe(1);
      setHeight(120);
      await Promise.resolve();
      expect(placement.columns.value).toBe(2);
      expect(placement.tiles.value).toEqual(hotbarTiles(game.puzzle, 'two-columns'));
      setHeight(900);
      await Promise.resolve();
      expect(placement.columns.value).toBe(1);
      expect(placement.tiles.value).toEqual(hotbarTiles(game.puzzle, 'column'));
    });

    it('keeps the row order under the board however short the window is', async () => {
      const { game, placement, setHeight } = setup(false);
      setHeight(120);
      await Promise.resolve();
      expect(placement.columns.value).toBe(1);
      expect(placement.tiles.value).toEqual(hotbarTiles(game.puzzle, 'row'));
    });

    it('keeps the same tile selected when the column count flips', async () => {
      const { game, placement, setHeight } = setup(true);
      const tile = hotbarTiles(game.puzzle, 'column')[3]!;
      placement.toggle(3);
      setHeight(120);
      await Promise.resolve();
      expect(placement.tiles.value[placement.selected.value!]).toBe(tile);
      expect(placement.armed.value).toBe(tile);
    });

    it('selects the dragged tile when the column count flips during a drag released off the board', async () => {
      const { game, placement, setHeight } = setup(true);
      const tile = hotbarTiles(game.puzzle, 'column')[3]!;
      const down = new PointerEvent('pointerdown', { pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, clientX: 0, clientY: 0 });
      Object.defineProperty(down, 'currentTarget', { value: document.createElement('button') });
      placement.pressSlot(down, 3);
      const at = (type: string, x: number) => window.dispatchEvent(new PointerEvent(type, { pointerId: 1, isPrimary: true, pointerType: 'mouse', clientX: x, clientY: 0 }));
      at('pointermove', 50);
      setHeight(120);
      await Promise.resolve();
      at('pointerup', 50);
      expect(placement.tiles.value[placement.selected.value!]).toBe(tile);
    });
  });
});
