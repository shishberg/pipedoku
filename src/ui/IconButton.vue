<script setup lang="ts">
import ChunkyButton from './ChunkyButton.vue';

defineProps<{ label: string }>();
</script>

<template>
  <ChunkyButton icon class="icon-button" :aria-label="label">
    <slot />
  </ChunkyButton>
</template>

<style>
.icon-button svg {
  width: 24px;
  height: 24px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
