import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App.vue';
import { generate } from './engine/generator';
import { createGame } from './game/game';
import type { PuzzleLoader } from './game/loader';
import { codeFromHash, decodeShare, encodeShare, type ShareOrigin } from './game/share';
import { createStore } from './game/storage';
import { memoryBackend, smallPuzzle, solve, withoutSolution } from './game/testing';

const mounted: { unmount(): void }[] = [];
const mountApp = (props: Record<string, unknown>) => {
  const wrapper = mount(App, { props: { store: createStore(memoryBackend()), ...props } as never });
  mounted.push(wrapper);
  return wrapper;
};
type Wrapper = ReturnType<typeof mountApp>;

const origin: ShareOrigin = { tier: 'medium', date: '2026-11-21' };
const puzzle = generate('medium', 'app-share');
const startCode = encodeShare({ puzzle, origin });
const open = puzzle.givens.findIndex((g) => g === null);
const played = () => {
  const g = createGame(puzzle);
  g.cycleWall(open, 0);
  return g.board;
};
const wallsCode = encodeShare({ puzzle, walls: played(), origin });
const daily = generate('easy', 'app-share-daily');

/** Serves a real puzzle for Easy and the small test puzzle for the other tiers. */
const loader = (): PuzzleLoader => ({ load: async (tier) => (tier === 'easy' ? daily : { ...smallPuzzle(), tier }) });

const at = (hash: string) => window.history.replaceState(null, '', `/pipedoku/${hash}`);
const label = (w: Wrapper) => w.find('[data-shared-label]');
const pressed = (w: Wrapper) => w.findAll('[data-value]').map((t) => t.attributes('aria-pressed'));
const setClipboard = (value: unknown) => Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
const urlOf = (call: unknown): string => {
  const url = call as string;
  return url.slice(url.indexOf('#') + 1);
};

afterEach(() => {
  for (const w of mounted.splice(0)) w.unmount();
  at('');
  setClipboard(undefined);
});

describe('share link button', () => {
  it('is in the top bar and labelled', async () => {
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    const button = wrapper.find('[data-share]');
    expect(button.attributes('aria-label')).toBe('Share link');
    expect(button.attributes('aria-disabled')).toBeUndefined();
  });

  it('is aria-disabled and opens nothing while the game is loading', async () => {
    const wrapper = mountApp({ loader: { load: () => new Promise(() => {}) } });
    expect(wrapper.find('[data-share]').attributes('aria-disabled')).toBe('true');
    await wrapper.find('[data-share]').trigger('click');
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);
  });

  it('is aria-disabled when the puzzle failed to load', async () => {
    const wrapper = mountApp({ loader: { load: () => Promise.reject(new Error('x')) } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await flushPromises();
    expect(wrapper.find('[data-share]').attributes('aria-disabled')).toBe('true');
  });
});

describe('opening a link', () => {
  it('shows the address\'s puzzle as shared, with no tier selected and its origin labelled', async () => {
    at(`#${startCode}`);
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    expect(pressed(wrapper)).toEqual(['false', 'false', 'false', 'false']);
    expect(label(wrapper).text()).toBe('Shared · Medium · 21 Nov 2026');
    expect(wrapper.findAll('[data-art] [data-view="given"]')).toHaveLength(puzzle.givens.filter((g) => g !== null).length);
    expect(wrapper.findAll('[data-art] [data-cell]')).toHaveLength(puzzle.size ** 2);
  });

  it('opens a link to a board of crosses, which has no solution, and draws every given', async () => {
    const p = { tier: 'hard' as const, size: 8, tiles: [0, 3, 5, 6, 9, 10, 12, 15], givens: new Array(64).fill(15) };
    at(`#${encodeShare({ puzzle: p, origin })}`);
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    expect(label(wrapper).text()).toBe('Shared · Medium · 21 Nov 2026');
    expect(wrapper.find('[data-board]').exists()).toBe(true);
    expect(wrapper.findAll('[data-art] [data-view="given"]')).toHaveLength(64);
  });

  it('opens a link to a puzzle with many solutions', async () => {
    const p = { ...puzzle, givens: puzzle.givens.map(() => null) };
    at(`#${encodeShare({ puzzle: p, origin })}`);
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    expect(label(wrapper).exists()).toBe(true);
    expect(wrapper.findAll('[data-art] [data-cell]')).toHaveLength(puzzle.size ** 2);
  });

  it('replaces the address with the start code, and applies the walls of a link that has them', async () => {
    at(`#${wallsCode}`);
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    expect(codeFromHash(window.location.hash)).toBe(startCode);
    expect(wrapper.find(`[data-art] [data-cell="${open}"] [data-arm][data-dir="0"]`).attributes('data-state')).toBe('pipe');
  });

  it('ignores and clears an address that is not a valid link', async () => {
    at('#nonsense');
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    expect(window.location.hash).toBe('');
    expect(label(wrapper).exists()).toBe(false);
    expect(pressed(wrapper)[0]).toBe('true');
  });

  it('opens a link pasted into the same tab', async () => {
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    expect(label(wrapper).exists()).toBe(false);
    at(`#${startCode}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await flushPromises();
    expect(label(wrapper).exists()).toBe(true);
    const other = generate('medium', 'app-share-2');
    at(`#${encodeShare({ puzzle: other, origin })}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await flushPromises();
    expect(codeFromHash(window.location.hash)).toBe(encodeShare({ puzzle: other, origin }));
    expect(wrapper.findAll('[data-art] [data-view="given"]')).toHaveLength(other.givens.filter((g) => g !== null).length);
  });

  it('leaves shared mode when the address changes to an invalid link', async () => {
    at(`#${startCode}`);
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    at('#garbage');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await flushPromises();
    expect(window.location.hash).toBe('');
    expect(label(wrapper).exists()).toBe(false);
    expect(pressed(wrapper)[0]).toBe('true');
  });

  it('leaves shared mode when the address changes to an empty hash, as Back does', async () => {
    at(`#${startCode}`);
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    expect(label(wrapper).exists()).toBe(true);
    at('');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await flushPromises();
    expect(label(wrapper).exists()).toBe(false);
    expect(pressed(wrapper)[0]).toBe('true');
    expect(wrapper.find('[data-board]').exists()).toBe(true);
  });

  it('keeps the daily puzzle when an empty or invalid hash arrives and no link is open', async () => {
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    at('');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await flushPromises();
    expect(label(wrapper).exists()).toBe(false);
    expect(pressed(wrapper)[0]).toBe('true');
  });

  it('stops listening for hash changes when unmounted', async () => {
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    wrapper.unmount();
    at(`#${startCode}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(window.location.hash).toBe(`#${startCode}`);
  });

  it.each([0, 1, 2, 3])('returns to the daily puzzle and clears the address when tier %i is clicked', async (i) => {
    at(`#${startCode}`);
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    await wrapper.findAll('[data-value]')[i]!.trigger('click');
    await flushPromises();
    expect(window.location.hash).toBe('');
    expect(label(wrapper).exists()).toBe(false);
    expect(pressed(wrapper)[i]).toBe('true');
    expect(wrapper.find('[data-board]').exists()).toBe(true);
  });

  it('keeps the solved checks on the tier buttons in shared mode', async () => {
    const backend = memoryBackend();
    const done = createGame(daily);
    solve(done);
    createStore(backend).save('2026-11-16', 'easy', { puzzle: daily, walls: done.board, solved: true });
    at(`#${startCode}`);
    const wrapper = mountApp({ loader: loader(), today: () => '2026-11-16', store: createStore(backend) });
    await flushPromises();
    expect(wrapper.findAll('[data-badge]')).toHaveLength(1);
    expect(wrapper.find('[data-value="easy"] [data-badge]').exists()).toBe(true);
  });
});

describe('copying a link', () => {
  const copyWith = async (wrapper: Wrapper, index: number) => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    await wrapper.find('[data-share]').trigger('click');
    await wrapper.findAll('[role="menuitem"]')[index]!.trigger('click');
    await flushPromises();
    return writeText;
  };

  it('copies a link to the daily starting puzzle, labelled with its tier and date', async () => {
    const wrapper = mountApp({ loader: loader(), today: () => '2026-11-16' });
    await flushPromises();
    const cell = daily.givens.findIndex((g) => g === null);
    await wrapper.find(`[data-hit][data-cell="${cell}"][data-dir="0"]`).trigger('click');
    const writeText = await copyWith(wrapper, 0);
    const url = writeText.mock.calls[0]![0] as string;
    expect(url.startsWith(`${window.location.origin}${window.location.pathname}#`)).toBe(true);
    const decoded = decodeShare(urlOf(url))!;
    expect(decoded.walls).toBeNull();
    expect(decoded.origin).toEqual({ tier: 'easy', date: '2026-11-16' });
    expect(decoded.puzzle).toEqual(withoutSolution(daily));
  });

  it('copies a link to the current board with the walls the player has set', async () => {
    const wrapper = mountApp({ loader: loader(), today: () => '2026-11-16' });
    await flushPromises();
    const cell = daily.givens.findIndex((g) => g === null);
    await wrapper.find(`[data-hit][data-cell="${cell}"][data-dir="0"]`).trigger('click');
    const writeText = await copyWith(wrapper, 1);
    const decoded = decodeShare(urlOf(writeText.mock.calls[0]![0]))!;
    const expected = createGame(daily);
    expected.cycleWall(cell, 0);
    expect(decoded.walls).toEqual(expected.board);
  });

  it('keeps the origin when sharing a shared puzzle', async () => {
    at(`#${wallsCode}`);
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    const start = decodeShare(urlOf((await copyWith(wrapper, 0)).mock.calls[0]![0]))!;
    expect(start.origin).toEqual(origin);
    expect(start.walls).toBeNull();
    const current = decodeShare(urlOf((await copyWith(wrapper, 1)).mock.calls[0]![0]))!;
    expect(current.origin).toEqual(origin);
    expect(current.walls).toEqual(played());
  });

  it('shows the link in a field when the clipboard is unavailable', async () => {
    const wrapper = mountApp({ loader: loader(), today: () => '2026-11-16' });
    await flushPromises();
    await wrapper.find('[data-share]').trigger('click');
    await wrapper.findAll('[role="menuitem"]')[0]!.trigger('click');
    await flushPromises();
    expect(wrapper.find('[role="menu"]').exists()).toBe(true);
    expect((wrapper.find('input[readonly]').element as HTMLInputElement).value).toContain('#');
  });

  it('closes the menu when the tier changes', async () => {
    const wrapper = mountApp({ loader: loader() });
    await flushPromises();
    await wrapper.find('[data-share]').trigger('click');
    expect(wrapper.find('[role="menu"]').exists()).toBe(true);
    await wrapper.find('[data-value="medium"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);
  });
});
