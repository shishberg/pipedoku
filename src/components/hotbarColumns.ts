import { computed, onScopeDispose, ref, type Ref } from 'vue';
import type { Layout } from '../ui/index.ts';

/** The smallest slot that is comfortable to tap; a column that would make slots smaller than this splits in two. */
export const MIN_SLOT = 40;

/** `--border-width` in `ui/tokens.css`. */
const BORDER_WIDTH = 3;

/** The hotbar's gap, which is also its padding: `clamp(2px, 1.2vw, 8px)`, as `--hotbar-gap` in Stage.vue. */
export const hotbarGap = (viewportWidth: number): number => Math.min(8, Math.max(2, viewportWidth * 0.012));

/**
 * The slot size one column of `slots` would get beside the board, in px. This mirrors `--slot-max` in Stage.vue:
 * the viewport height less 2.5rem, the hotbar's two borders and its `slots + 1` gaps, shared by the slots.
 * It approximates the CSS: the gap uses the window's width in place of `vw` (they differ only by a scrollbar),
 * and `rem` is the root font size.
 */
export function singleColumnSlot({ height, width, slots, rem = 16 }: { height: number; width: number; slots: number; rem?: number }): number {
  return (height - 2.5 * rem - 2 * BORDER_WIDTH - (slots + 1) * hotbarGap(width)) / slots;
}

/** One column beside the board, unless that would make the slots smaller than `MIN_SLOT`; then two. Under the board it is a row, so 1. */
export function hotbarColumns(view: { side: boolean; height: number; width: number; slots: number; rem?: number }): 1 | 2 {
  return view.side && view.slots > 1 && singleColumnSlot(view) < MIN_SLOT ? 2 : 1;
}

/** The hotbar's column count for the current window, following resizes and orientation changes. The only place that decides it. */
export function useHotbarColumns(layout: Readonly<Ref<Layout>>, slots: Readonly<Ref<number>>): Readonly<Ref<1 | 2>> {
  const size = ref({ width: window.innerWidth, height: window.innerHeight });
  const update = (): void => void (size.value = { width: window.innerWidth, height: window.innerHeight });
  window.addEventListener('resize', update);
  onScopeDispose(() => window.removeEventListener('resize', update));
  return computed(() => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return hotbarColumns({ side: layout.value === 'row', slots: slots.value, rem, ...size.value });
  });
}
