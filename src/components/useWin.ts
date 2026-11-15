import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import type { Game } from '../game/game';
import { rippleSteps, waterWave, winTimeline, type WinView } from '../game/water';
import { finishedTile } from '../engine/validate';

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

  const stop = game.onSolved((cell) => {
    const size = game.puzzle.size;
    const tiles = game.board.map((c) => finishedTile(c) ?? 0);
    const wave = waterWave(size, tiles, cell);
    const timeline = winTimeline(wave.max, size, reducedMotion());
    playing.value = { animate: true, wave, ripples: rippleSteps(size, tiles, wave.dist), timeline };
    waiting = true;
    hooks.onSolved();
    timers.push(
      setTimeout(() => {
        waiting = false;
        burst.value++;
        hooks.onCelebrate();
      }, timeline.celebrateAt),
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
    if (playing.value) return playing.value;
    const size = game.puzzle.size;
    const tiles = game.board.map((c) => finishedTile(c) ?? 0);
    const wave = waterWave(size, tiles, 0);
    return { animate: false, wave, ripples: rippleSteps(size, tiles, wave.dist), timeline: winTimeline(wave.max, size, true) };
  });

  return { win, burst };
}
