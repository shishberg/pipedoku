import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import type { Game } from '../game/game';
import { winView, type WinView } from '../game/water';

const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * What the board shows once the game is solved. A board that was already solved when the page loaded shows the finished
 * water with no motion. A solve made now plays the win from the cell that was just edited.
 */
export function useWin(game: Game, hooks: { onSolved(): void; onCelebrate(): void }) {
  /** True from the solving edit until the celebration peaks or the board is reset. */
  let waiting = false;
  const playing = shallowRef<WinView | null>(null);
  /** Increases each time the celebration reaches its peak: the confetti and the tier check key off it. */
  const burst = ref(0);
  const timers: ReturnType<typeof setTimeout>[] = [];
  const clear = (): void => void timers.splice(0).forEach(clearTimeout);

  const view = (start: number, animate: boolean): WinView =>
    winView(game.puzzle.size, game.tiles.map((t) => t ?? 0), start, animate, reducedMotion());

  const stop = game.onSolved((cell) => {
    const started = view(cell, true);
    playing.value = started;
    waiting = true;
    hooks.onSolved();
    timers.push(
      setTimeout(() => {
        waiting = false;
        burst.value++;
        hooks.onCelebrate();
      }, started.timeline.celebrateAt),
    );
  });

  watch(
    () => game.locked,
    (locked) => {
      if (locked) return;
      clear();
      playing.value = null;
      if (waiting) {
        waiting = false;
        hooks.onCelebrate();
      }
    },
  );

  onBeforeUnmount(() => {
    stop();
    clear();
    if (waiting) {
      waiting = false;
      hooks.onCelebrate();
    }
  });

  /** The board's win view: the playing one, or the finished state for a board solved before this page loaded. */
  const win = computed<WinView | null>(() => {
    if (!game.locked) return null;
    return playing.value ?? view(0, false);
  });

  return { win, burst };
}
