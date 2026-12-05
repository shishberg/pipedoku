<script setup lang="ts">
/**
 * Sizes a square board to the room left in the viewport. The board goes in the `board` slot and whatever sits
 * beside it (below it, or to its right in the row layout) in `below`. The measured size is `--board` on the root.
 * The board's largest size is `--board-max` and its hard shadow reaches `--shadow-x` right and `--shadow-y` down, both inherited.
 */
import { injectLayout } from '../ui/index.ts';
import { onMounted, onUnmounted, ref, watch } from 'vue';

const root = ref<HTMLElement | null>(null);
const below = ref<HTMLElement | null>(null);
const layout = injectLayout();

/** `--board` is written only here, never bound in the template, so no render can overwrite a measurement. */
function measure(): void {
  const stage = root.value;
  if (!stage || stage.clientWidth === 0 || stage.clientHeight === 0) return;
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const style = getComputedStyle(stage);
  const gap = parseFloat(style.gap) || 0;
  const length = (property: string): number => parseFloat(style.getPropertyValue(property)) || 0;
  const max = length('--board-max') || Infinity;
  const shadowX = length('--shadow-x');
  const shadowY = length('--shadow-y');
  const fit = (room: number): number => Math.max(0, Math.floor(Math.min(room, max)));
  let board: number;
  if (layout.value === 'row') {
    // The hotbar fills what the board leaves, so its current width depends on the answer. Its minimum width
    // (CSS `min-width`, resolved to px) does not, so the board is sized from that and `--board` is written once.
    const probe = below.value?.firstElementChild;
    const min = probe ? parseFloat(getComputedStyle(probe).minWidth) || 0 : 0;
    const side = below.value ? min + shadowX + gap : 0;
    board = fit(Math.min(w - side - shadowX, h - shadowY));
  } else {
    // The hotbar is as wide as the board and its slots scale with it, so its height depends on the answer: a few passes settle it.
    board = fit(Math.min(w - shadowX, h - shadowY));
    for (let pass = 0; pass < 3; pass++) {
      stage.style.setProperty('--board', `${board}px`);
      const under = below.value ? below.value.offsetHeight + shadowY + gap : 0;
      board = fit(Math.min(w - shadowX, h - under - shadowY));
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
  /* Until the first measurement the board is as wide as the stage, at most 560px. */
  --board: min(100%, 560px);
  --hotbar-width: var(--board);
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
  flex-direction: row;
  justify-content: center;
  align-items: flex-start;
  gap: var(--space-5);
}
</style>
