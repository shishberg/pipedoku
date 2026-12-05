<script setup lang="ts">
import ChunkyButton from './ChunkyButton.vue';

defineProps<{ label: string }>();
</script>

<template>
  <ChunkyButton icon class="icon-button" :aria-label="label">
    <slot />
  </ChunkyButton>
</template>

<style scoped>
/* `--icon-size` (the button's size) and `--icon-glyph` (the drawing's size) can be set on any ancestor. */
.icon-button :deep(svg) {
  width: var(--icon-glyph, 24px);
  height: var(--icon-glyph, 24px);
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
