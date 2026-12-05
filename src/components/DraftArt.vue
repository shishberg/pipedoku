<script setup lang="ts">
/**
 * The pipes drawn so far in a cell that is not finished, as a pencil sketch: a hatched body inside a wobbly outline, in a
 * 100x100 box. Nothing here is rotated, so the hatching (see HatchPattern) lines up from cell to cell.
 */
import { computed } from 'vue';
import { draftBody, draftOutline, type Pt } from './sketch';

const props = defineProps<{
  /** The arms with a pipe, one bit per direction. */
  mask: number;
  /** This cell's top-left corner on the board, and the board's width: the wobble depends on where a point sits on the board. */
  origin: Pt;
  span: number;
  /** The id of the HatchPattern to fill the body with. */
  hatch: string;
}>();

const body = computed(() => draftBody(props.mask, props.origin, props.span));
const outline = computed(() => draftOutline(props.mask, props.origin, props.span));
</script>

<template>
  <g data-class="draft" :data-mask="mask">
    <path :d="body" :fill="`url(#${hatch})`" class="draft-body" data-draft-body />
    <path :d="outline" class="draft-outline" data-draft-outline />
  </g>
</template>

<style scoped>
.draft-body {
  stroke: none;
}
.draft-outline {
  fill: none;
  stroke: var(--pencil);
  stroke-width: 3.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
