import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountApp } from './appTesting';
import { installSolutionToggle } from './devSolution';
import { encodeShare } from './game/share';
import { createStore } from './game/storage';
import { fixturePuzzle, memoryBackend, withoutSolution } from './game/testing';
import type { PuzzleLoader } from './game/loader';
import type { TierId } from './engine/tiers';

const DAY = '2026-12-10';
const puzzles: Partial<Record<TierId, ReturnType<typeof fixturePuzzle>>> = {
  easy: fixturePuzzle('easy', 'dev-solution-easy'),
  medium: fixturePuzzle('medium', 'dev-solution-medium'),
};
const loader: PuzzleLoader = { load: async (tier) => puzzles[tier]! };

let dispose = (): void => {};
const bars: HTMLElement[] = [];
afterEach(() => {
  dispose();
  dispose = () => {};
  for (const bar of bars.splice(0)) bar.remove();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

/** Mounts the app and installs the toggle on the same store, as `main.ts` does. */
async function setup() {
  const backend = memoryBackend();
  const store = createStore(backend);
  const wrapper = mountApp({ loader, store, today: () => DAY });
  const bar = document.body.appendChild(document.createElement('div'));
  bars.push(bar);
  dispose = installSolutionToggle({ root: wrapper.element, bar, date: () => DAY, store });
  await flushPromises();
  const button = bar.querySelector('button')!;
  const tiles = () => [...document.querySelectorAll('[data-dev-solution] [data-tile]')].map((e) => Number(e.getAttribute('data-tile')));
  const panel = () => document.querySelector<HTMLElement>('[data-dev-solution]')!;
  return { wrapper, backend, store, button, tiles, panel, bar };
}

const snapshot = (backend: ReturnType<typeof memoryBackend>) => JSON.stringify([...backend.data.entries()].sort());

describe('dev solution toggle', () => {
  it('shows every solution tile in cell order, with the givens marked, and hides them again', async () => {
    const { button, tiles, panel } = await setup();
    const { solution, givens } = puzzles.easy!;
    expect(panel().style.display).toBe('none');
    button.click();
    await flushPromises();
    expect(panel().style.display).toBe('block');
    expect(tiles()).toEqual(solution);
    const marked = [...document.querySelectorAll('[data-solution-cell][data-given]')].map((e) => Number(e.getAttribute('data-solution-cell')));
    expect(marked).toEqual(givens.flatMap((g, i) => (g === null ? [] : [i])));
    button.click();
    await flushPromises();
    expect(panel().style.display).toBe('none');
  });

  it('changes nothing the player has: no saved progress, no solved mark, no unlocked Nightmare, no win', async () => {
    const { wrapper, backend, store, button } = await setup();
    const before = snapshot(backend);
    const board = wrapper.find('[data-board]').html();
    button.click();
    await flushPromises();
    button.click();
    await flushPromises();
    expect(snapshot(backend)).toBe(before);
    expect(store.nightmareUnlocked()).toBe(false);
    expect(store.load(DAY, 'easy')!.solved).toBe(false);
    expect(wrapper.find('[data-board]').html()).toBe(board);
    expect(wrapper.find('[data-badge]').exists()).toBe(false);
  });

  it('follows the tier on screen while on', async () => {
    const { wrapper, tiles, button } = await setup();
    button.click();
    await flushPromises();
    expect(tiles()).toEqual(puzzles.easy!.solution);
    await wrapper.find('[data-value="medium"]').trigger('click');
    await flushPromises();
    expect(tiles()).toEqual(puzzles.medium!.solution);
  });

  it('is disabled while the puzzle loads and enables once it is saved', async () => {
    const store = createStore(memoryBackend());
    let finish: (p: Awaited<ReturnType<PuzzleLoader['load']>>) => void = () => {};
    const slow: PuzzleLoader = { load: () => new Promise((resolve) => (finish = resolve)) };
    const wrapper = mountApp({ loader: slow, store, today: () => DAY });
    const bar = document.body.appendChild(document.createElement('div'));
    bars.push(bar);
    dispose = installSolutionToggle({ root: wrapper.element, bar, date: () => DAY, store });
    await flushPromises();
    const button = bar.querySelector('button')!;
    expect(button.disabled).toBe(true);
    finish(puzzles.easy!);
    await flushPromises();
    expect(button.disabled).toBe(false);
  });

  it('does nothing for a shared puzzle, which has no stored solution, and returns when a tier is chosen', async () => {
    const shared = encodeShare({ puzzle: withoutSolution(puzzles.medium!), origin: { tier: 'medium', date: DAY } });
    window.history.replaceState(null, '', `/#${shared}`);
    const { wrapper, button, panel } = await setup();
    expect(wrapper.find('[data-shared-label]').exists()).toBe(true);
    expect(button.disabled).toBe(true);
    expect(() => button.click()).not.toThrow();
    await flushPromises();
    expect(panel().style.display).toBe('none');
    await wrapper.find('[data-value="easy"]').trigger('click');
    await flushPromises();
    expect(button.disabled).toBe(false);
  });

  it('hides the panel when a shared puzzle replaces the daily one while on', async () => {
    const { wrapper, button, panel } = await setup();
    button.click();
    await flushPromises();
    expect(panel().style.display).toBe('block');
    const shared = encodeShare({ puzzle: withoutSolution(puzzles.medium!), origin: { tier: 'medium', date: DAY } });
    window.history.replaceState(null, '', `/#${shared}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await flushPromises();
    expect(wrapper.find('[data-shared-label]').exists()).toBe(true);
    expect(panel().style.display).toBe('none');
  });

  it('removes its button and panel when disposed', async () => {
    const { bar } = await setup();
    dispose();
    dispose = () => {};
    expect(bar.querySelector('button')).toBeNull();
    expect(document.querySelector('[data-dev-solution]')).toBeNull();
  });

  it('follows the board without a frame loop, and stops listening when hidden', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const { button } = await setup();
    raf.mockClear();
    add.mockClear();
    button.click();
    await flushPromises();
    expect(raf).not.toHaveBeenCalled();
    const added = add.mock.calls.filter(([type]) => type === 'resize' || type === 'scroll');
    expect(added.map(([type]) => type).sort()).toEqual(['resize', 'scroll']);
    button.click();
    await flushPromises();
    for (const [type, fn] of added) expect(remove.mock.calls.some(([t, f]) => t === type && f === fn)).toBe(true);
  });
});
