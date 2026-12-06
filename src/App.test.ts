import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { armsOf, hit, mountApp } from './appTesting';
import { fixturePuzzle, smallPuzzle } from './game/testing';
import { TIER_IDS } from './engine/tiers';
import { hotbarOrder } from './engine/hotbarOrder';
import { createStore } from './game/storage';
import { encodeShare } from './game/share';
import { stubPuzzle } from './game/formatFixtures';
import { memoryBackend } from './game/testing';
import type { PuzzleLoader } from './game/loader';

const stubLoader = (): PuzzleLoader & { calls: string[] } => {
  const calls: string[] = [];
  return {
    calls,
    load: async (tier) => {
      calls.push(tier);
      return { ...smallPuzzle(), tier };
    },
  };
};

describe('App', () => {
  it('shows the title and the four standard tiers, with the first selected', async () => {
    const wrapper = mountApp({ loader: stubLoader() });
    expect(wrapper.find('h1').text()).toBe('Pipedoku');
    const tiers = wrapper.findAll('[data-value]');
    expect(tiers.map((t) => t.text())).toEqual(['Easy', 'Medium', 'Hard', 'Expert']);
    expect(tiers.map((t) => t.attributes('aria-pressed'))).toEqual(['true', 'false', 'false', 'false']);
  });

  it('names the difficulty group and builds it from the engine tiers', () => {
    const wrapper = mountApp({ loader: stubLoader() });
    expect(wrapper.find('[role="group"]').attributes('aria-label')).toBe('Difficulty');
    expect(wrapper.findAll('[data-value]').map((t) => t.attributes('data-value'))).toEqual(TIER_IDS.filter((t) => t !== 'nightmare'));
  });

  it('selects and loads Expert', async () => {
    const loader = stubLoader();
    const wrapper = mountApp({ loader });
    await flushPromises();
    await wrapper.find('[data-value="expert"]').trigger('click');
    await flushPromises();
    expect(loader.calls).toEqual(['easy', 'expert']);
    expect(wrapper.find('[data-value="expert"]').attributes('aria-pressed')).toBe('true');
  });

  it('has a theme toggle', () => {
    const wrapper = mountApp({ loader: stubLoader() });
    expect(wrapper.find('[data-theme-toggle]').exists()).toBe(true);
  });

  it('shows a text-free loading board until the puzzle arrives, then the grid', async () => {
    const wrapper = mountApp({ loader: stubLoader() });
    expect(wrapper.find('[data-loading]').exists()).toBe(true);
    expect(wrapper.find('[data-loading]').text()).toBe('');
    await flushPromises();
    expect(wrapper.find('[data-loading]').exists()).toBe(false);
    expect(wrapper.find('[data-board]').exists()).toBe(true);
  });

  it('loads the clicked tier and remembers boards when switching back', async () => {
    const loader = stubLoader();
    const wrapper = mountApp({ loader });
    await flushPromises();
    await hit(wrapper, 5).trigger('click');
    await wrapper.findAll('[data-value]')[2]!.trigger('click');
    await flushPromises();
    expect(loader.calls).toEqual(['easy', 'hard']);
    await wrapper.findAll('[data-value]')[0]!.trigger('click');
    await flushPromises();
    expect(loader.calls).toEqual(['easy', 'hard']);
    expect(armsOf(wrapper, 5)[0]).toBe('pipe');
  });

  it('renders a real generated puzzle', async () => {
    const puzzle = fixturePuzzle('easy', 'test-seed');
    const wrapper = mountApp({ loader: { load: async () => puzzle } });
    await flushPromises();
    expect(wrapper.findAll('[data-art] [data-cell]')).toHaveLength(64);
    expect(wrapper.findAll('[data-art] [data-view="given"]').length).toBe(puzzle.givens.filter((g) => g !== null).length);
  });

  it('reloads instead of loading the new day when the tab becomes visible after midnight', async () => {
    const dates: string[] = [];
    const loader: PuzzleLoader = {
      load: async (tier, date) => {
        dates.push(date);
        return { ...smallPuzzle(), tier };
      },
    };
    let day = '2026-11-16';
    let reloads = 0;
    const wrapper = mountApp({ loader, today: () => day, onNewDay: () => reloads++ });
    await flushPromises();
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();
    expect(reloads).toBe(0);
    day = '2026-11-17';
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();
    expect(reloads).toBe(1);
    expect(dates).toEqual(['2026-11-16']);
    wrapper.unmount();
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();
    expect(reloads).toBe(1);
  });
});

describe('Nightmare', () => {
  const DAY = '2030-01-02';
  const today = () => DAY;
  const expertPuzzle = { ...stubPuzzle, tier: 'expert' as const };
  const loader: PuzzleLoader & { calls: string[] } = { calls: [], load: async (tier) => ({ ...stubPuzzle, tier }) };
  const tileOrder = hotbarOrder(stubPuzzle.tiles, 'row');
  const nightmareButton = (w: VueWrapper) => w.find('[data-value="nightmare"]');
  const unlockedStore = () => {
    const store = createStore(memoryBackend());
    store.unlockNightmare();
    return store;
  };
  /** Places the stub puzzle's solution, tile by tile. */
  const solveExpert = async (wrapper: VueWrapper) => {
    for (const [cell, given] of stubPuzzle.givens.entries()) {
      if (given !== null) continue;
      const slot = wrapper.find(`[data-slot="${tileOrder.indexOf(stubPuzzle.solution[cell]!)}"]`);
      if (slot.attributes('aria-pressed') !== 'true') await slot.trigger('click');
      if (!hit(wrapper, cell).exists()) break;
      await hit(wrapper, cell).trigger('click');
    }
  };
  const mountExpert = async (store = createStore(memoryBackend())) => {
    const wrapper = mountApp({ loader: { load: async () => expertPuzzle }, store, today });
    await flushPromises();
    await wrapper.find('[data-value="expert"]').trigger('click');
    await flushPromises();
    return wrapper;
  };

  afterEach(() => {
    vi.useRealTimers();
  });

  it('leaves no trace of Nightmare in the page while it is locked', async () => {
    const wrapper = mountApp({ loader });
    await flushPromises();
    expect(wrapper.html().toLowerCase()).not.toContain('nightmare');
    expect(wrapper.findAll('[data-value]')).toHaveLength(4);
  });

  it('adds a Nightmare button, after the other four, once it is unlocked, and loads the Nightmare puzzle', async () => {
    const calls: string[] = [];
    const wrapper = mountApp({ loader: { load: async (tier) => (calls.push(tier), { ...stubPuzzle, tier }) }, store: unlockedStore() });
    await flushPromises();
    const buttons = wrapper.findAll('[data-value]');
    expect(buttons.map((b) => b.text())).toEqual(['Easy', 'Medium', 'Hard', 'Expert', 'Nightmare']);
    await nightmareButton(wrapper).trigger('click');
    await flushPromises();
    expect(calls).toEqual(['easy', 'nightmare']);
    expect(nightmareButton(wrapper).attributes('aria-pressed')).toBe('true');
  });

  it('opens on Nightmare when it was the last tier and is unlocked, and on Easy when it is locked', async () => {
    const store = unlockedStore();
    store.setLastTier('nightmare');
    expect(nightmareButton(mountApp({ loader, store })).attributes('aria-pressed')).toBe('true');
    const locked = createStore(memoryBackend({ 'pipedoku:v1:tier': 'nightmare' }));
    const wrapper = mountApp({ loader, store: locked });
    expect(wrapper.find('[data-value="easy"]').attributes('aria-pressed')).toBe('true');
  });

  it('shows the button at once on a reload after Expert was solved', async () => {
    const store = createStore(memoryBackend());
    const first = await mountExpert(store);
    await solveExpert(first);
    first.unmount();
    const wrapper = mountApp({ loader, store, today });
    expect(nightmareButton(wrapper).exists()).toBe(true);
  });

  it('shows the button only once the celebration of the winning Expert puzzle is over', async () => {
    const wrapper = await mountExpert();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await solveExpert(wrapper);
    expect(wrapper.find('[data-water]').exists()).toBe(true);
    expect(wrapper.find('[data-value="expert"] [data-badge]').exists()).toBe(false);
    expect(wrapper.html().toLowerCase()).not.toContain('nightmare');
    await vi.advanceTimersByTimeAsync(3000);
    expect(wrapper.find('[data-value="expert"] [data-badge]').exists()).toBe(true);
    expect(nightmareButton(wrapper).text()).toBe('Nightmare');
  });

  it('shows the button when the player leaves the winning Expert puzzle before the celebration ends', async () => {
    const wrapper = await mountExpert();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await solveExpert(wrapper);
    expect(nightmareButton(wrapper).exists()).toBe(false);
    await wrapper.find('[data-value="hard"]').trigger('click');
    await flushPromises();
    expect(nightmareButton(wrapper).exists()).toBe(true);
  });

  it('keeps the button on screen when Expert is solved after Nightmare was already unlocked', async () => {
    const wrapper = await mountExpert(unlockedStore());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await solveExpert(wrapper);
    expect(wrapper.find('[data-water]').exists()).toBe(true);
    expect(nightmareButton(wrapper).exists()).toBe(true);
  });

  it('opens a shared Nightmare link for a locked player without adding the button', async () => {
    const puzzle = { ...stubPuzzle, tier: 'nightmare' as const };
    const code = encodeShare({ puzzle, origin: { tier: 'nightmare', date: '2026-12-06' } });
    window.location.hash = `#${code}`;
    try {
      const wrapper = mountApp({ loader, today });
      await flushPromises();
      expect(wrapper.find('[data-shared-label]').text()).toBe('Shared · Nightmare · 6 Dec 2026');
      expect(nightmareButton(wrapper).exists()).toBe(false);
    } finally {
      window.location.hash = '';
    }
  });
});
