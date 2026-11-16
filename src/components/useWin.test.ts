import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { createGame } from '../game/game';
import { generate } from '../engine/generator';
import { solve } from '../game/testing';
import { useWin } from './useWin';

afterEach(() => vi.useRealTimers());

const host = (game: ReturnType<typeof createGame>, hooks: { onSolved(): void; onCelebrate(): void }) =>
  mount(defineComponent({ setup: () => useWin(game, hooks), template: '<div />' }));

describe('useWin', () => {
  it('celebrates once the win has played', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const game = createGame(generate('easy', 'play-seed'));
    const hooks = { onSolved: vi.fn(), onCelebrate: vi.fn() };
    host(game, hooks);
    solve(game);
    expect(hooks.onSolved).toHaveBeenCalledOnce();
    expect(hooks.onCelebrate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(hooks.onCelebrate).toHaveBeenCalledOnce();
  });

  it('still celebrates when unmounted mid-win, so the host stops waiting', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const game = createGame(generate('easy', 'play-seed'));
    const hooks = { onSolved: vi.fn(), onCelebrate: vi.fn() };
    const wrapper = host(game, hooks);
    solve(game);
    wrapper.unmount();
    expect(hooks.onCelebrate).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(3000);
    expect(hooks.onCelebrate).toHaveBeenCalledOnce();
  });

  it('does not celebrate on unmount when nothing is waiting', () => {
    const game = createGame(generate('easy', 'play-seed'));
    const hooks = { onSolved: vi.fn(), onCelebrate: vi.fn() };
    host(game, hooks).unmount();
    expect(hooks.onCelebrate).not.toHaveBeenCalled();
  });

  it('shows the finished board without replaying the win when undo lands on a solved board', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const game = createGame(generate('easy', 'play-seed'));
    const hooks = { onSolved: vi.fn(), onCelebrate: vi.fn() };
    const wrapper = host(game, hooks);
    solve(game);
    await vi.advanceTimersByTimeAsync(3000);
    game.reset();
    await wrapper.vm.$nextTick();
    expect(wrapper.vm.win).toBeNull();
    game.undo();
    await wrapper.vm.$nextTick();
    expect(wrapper.vm.win).not.toBeNull();
    expect(wrapper.vm.win!.animate).toBe(false);
    await vi.advanceTimersByTimeAsync(3000);
    expect(hooks.onSolved).toHaveBeenCalledOnce();
    expect(hooks.onCelebrate).toHaveBeenCalledOnce();
    expect(wrapper.vm.burst).toBe(1);
  });
});
