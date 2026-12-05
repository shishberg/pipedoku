<script setup lang="ts">
/**
 * The red frame of one violation on one cell, in the cell's 100x100 box. The board draws these in a layer above every
 * cell, because a neighbour's pipes run a little past the shared edge and would otherwise cut into the frame.
 */
import type { CellFlag } from './CellView.vue';

defineProps<{ kind: CellFlag }>();
</script>

<template>
  <g class="flag" :class="kind" :data-flag="kind">
    <rect x="5" y="5" width="90" height="90" rx="12" class="flag-fill" />
    <rect x="5" y="5" width="90" height="90" rx="12" class="flag-line" />
    <rect v-if="kind !== 'not-allowed'" x="5" y="5" width="90" height="90" rx="12" class="flag-dash" />
  </g>
</template>

<style scoped>
.flag-fill {
  fill: var(--danger);
  fill-opacity: 0.14;
}
.not-allowed .flag-fill {
  fill-opacity: 0.35;
}
.flag-line {
  fill: none;
  stroke: var(--danger);
  stroke-width: 9;
}
.flag-dash {
  fill: none;
  stroke: #fff;
  stroke-width: 3;
  stroke-dasharray: 9 9;
}
</style>
