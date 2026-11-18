<script setup lang="ts">
/**
 * The diagonal hatching of an unfinished pipe. The pattern is in board space and its tile divides a cell evenly, so the lines
 * run the same way across the whole board and carry on from cell to cell. The strokes spill into the neighbouring tiles
 * so the line joins up at the tile's corners.
 */
defineProps<{ id: string }>();
</script>

<template>
  <pattern :id="id" patternUnits="userSpaceOnUse" width="10" height="10" data-hatch>
    <path d="M-2.5 2.5L2.5 -2.5M0 10L10 0M7.5 12.5L12.5 7.5" class="hatch" />
  </pattern>
</template>

<style scoped>
.hatch {
  fill: none;
  stroke: var(--pencil);
  stroke-width: 1.3;
  opacity: 0.55;
}
</style>
