<script setup lang="ts">
/** Development only: a puzzle's full solution as tiles, drawn by the board's own `TileArt` on its cell colours. Givens are grey. */
import type { DailyPuzzle } from './engine/puzzle';
import TileArt from './components/TileArt.vue';
import { CELL, cellTransform } from './components/boardGeometry';

defineProps<{ puzzle: DailyPuzzle }>();
</script>

<template>
  <svg :viewBox="`0 0 ${puzzle.size * CELL} ${puzzle.size * CELL}`" class="solution" aria-hidden="true">
    <g v-for="(tile, cell) in puzzle.solution" :key="cell" :transform="cellTransform(cell, puzzle.size)" :data-solution-cell="cell" :data-given="puzzle.givens[cell] !== null ? '' : undefined">
      <rect width="100" height="100" :class="puzzle.givens[cell] !== null ? 'given' : 'done'" />
      <rect x="0.75" y="0.75" width="98.5" height="98.5" class="line" />
      <TileArt :tile="tile" />
    </g>
  </svg>
</template>

<style scoped>
.solution {
  display: block;
  width: 100%;
  height: 100%;
}
.done {
  fill: var(--cell-done-bg);
}
.given {
  fill: var(--cell-given-bg);
}
.line {
  fill: none;
  stroke: var(--cell-line);
  stroke-width: 1;
}
</style>
