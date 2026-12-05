import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import App from './App.vue';
import { generate } from './engine/generator';
import { TIER_IDS } from './engine/tiers';
import type { PuzzleLoader } from './game/loader';
import { createStore } from './game/storage';
import { memoryBackend, smallPuzzle, solve } from './game/testing';
import { createGame } from './game/game';

const mountApp = (props: Record<string, unknown>) =>
  mount(App, { props: { store: createStore(memoryBackend()), ...props } as never });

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
  it('shows the title and the four tiers, with the first selected', async () => {
    const wrapper = mountApp({ loader: stubLoader() });
    expect(wrapper.find('h1').text()).toBe('Pipedoku');
    const tiers = wrapper.findAll('[data-value]');
    expect(tiers.map((t) => t.text())).toEqual(['Easy', 'Medium', 'Hard', 'Expert']);
    expect(tiers.map((t) => t.attributes('aria-pressed'))).toEqual(['true', 'false', 'false', 'false']);
  });

  it('names the difficulty group and builds it from the engine tiers', () => {
    const wrapper = mountApp({ loader: stubLoader() });
    expect(wrapper.find('[role="group"]').attributes('aria-label')).toBe('Difficulty');
    expect(wrapper.findAll('[data-value]').map((t) => t.attributes('data-value'))).toEqual([...TIER_IDS]);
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
    await wrapper.find('[data-hit][data-cell="5"][data-dir="0"]').trigger('click');
    await wrapper.findAll('[data-value]')[2]!.trigger('click');
    await flushPromises();
    expect(loader.calls).toEqual(['easy', 'hard']);
    await wrapper.findAll('[data-value]')[0]!.trigger('click');
    await flushPromises();
    expect(loader.calls).toEqual(['easy', 'hard']);
    expect(wrapper.find('[data-art] [data-cell="5"] [data-arm][data-dir="0"]').attributes('data-state')).toBe('pipe');
  });

  it('renders a real generated puzzle', async () => {
    const puzzle = generate('easy', 'test-seed');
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
