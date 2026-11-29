<script setup lang="ts">
/**
 * Sizes a square board to the room left in the viewport. The board goes in the `board` slot and whatever sits
 * beside it (below it, or to its right in the row layout) in `below`. The measured size is `--board` on the root.
 */
import { injectLayout } from '../ui/index.ts';
import { onMounted, onUnmounted, ref, watch } from 'vue';

const MAX = 640;
/** The board's hard shadow reaches this far right and down. */
const SHADOW_X = 6;
const SHADOW_Y = 8;

const root = ref<HTMLElement | null>(null);
const below = ref<HTMLElement | null>(null);
const layout = injectLayout();

/** `--board` is written only here, never bound in the template, so no render can overwrite a measurement. */
function measure(): void {
  const stage = root.value;
  if (!stage || stage.clientWidth === 0 || stage.clientHeight === 0) return;
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const gap = parseFloat(getComputedStyle(stage).gap) || 0;
  const fit = (room: number): number => Math.max(0, Math.floor(Math.min(room, MAX)));
  let board: number;
  if (layout.value === 'row') {
    // The hotbar fills what the board leaves, so its current width depends on the answer. Its minimum width
    // (CSS `min-width`, resolved to px) does not, so the board is sized from that and `--board` is written once.
    const probe = below.value?.firstElementChild;
    const min = probe ? parseFloat(getComputedStyle(probe).minWidth) || 0 : 0;
    const side = below.value ? min + SHADOW_X + gap : 0;
    board = fit(Math.min(w - side - SHADOW_X, h - SHADOW_Y));
  } else {
    // The hotbar is as wide as the board and its slots scale with it, so its height depends on the answer: a few passes settle it.
    board = fit(Math.min(w - SHADOW_X, h - SHADOW_Y));
    for (let pass = 0; pass < 3; pass++) {
      stage.style.setProperty('--board', `${board}px`);
      const under = below.value ? below.value.offsetHeight + SHADOW_Y + gap : 0;
      board = fit(Math.min(w - SHADOW_X, h - under - SHADOW_Y));
    }
  }
  stage.style.setProperty('--board', `${board}px`);
}

let observer: ResizeObserver | undefined;
onMounted(() => {
  measure();
  if (typeof ResizeObserver === 'undefined' || !root.value) return;
  observer = new ResizeObserver(measure);
  observer.observe(root.value);
});
onUnmounted(() => observer?.disconnect());
watch(layout, measure, { flush: 'post' });
</script>

<template>
  <div ref="root" class="stage">
    <slot name="board" />
    <div v-if="$slots.below" ref="below" class="below"><slot name="below" /></div>
  </div>
</template>

<style scoped>
.stage {
  --hotbar-width: var(--board, min(100%, 560px));
  flex: 1;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  /* Top-aligned, so a board limited by the width (a tall phone) sits under the banner and leaves the spare height below. */
  justify-content: flex-start;
  gap: var(--space-4);
}

[data-layout='row'] .stage {
  --hotbar-width: auto;
  /* `--hotbar-columns` and `--hotbar-rows` come from PlayArea. The hotbar's gap and padding are read by Hotbar.vue too, so the column's height can be worked out: one slot per row, rows + 1 gaps, two borders. */
  --hotbar-gap: clamp(2px, 1.2vw, 8px);
  --slot-min: min(40px, var(--slot-max));
  --slot-max: min(
    76px,
    calc((100dvh - 2.5rem - 2 * var(--border-width) - (var(--hotbar-rows, 10) + 1) * var(--hotbar-gap)) / var(--hotbar-rows, 10))
  );
  flex-direction: row;
  justify-content: center;
  align-items: flex-start;
  gap: var(--space-5);
}
</style>
