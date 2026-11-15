<script setup lang="ts">
/** One cell's artwork in a 100x100 box. Purely visual: the board draws the hit zones above it. */
import { computed } from 'vue';
import { DIRS, type Dir } from '../engine/tiles';
import { finishedTile, type Arm, type PlayerCell } from '../engine/validate';
import TileArt from './TileArt.vue';
import { turn } from './turn';

export type CellFlag = 'duplicate' | 'not-allowed' | 'given-changed';

const props = defineProps<{
  index: number;
  cell: PlayerCell;
  /** Arm directions whose end is part of a mismatch. */
  mismatches: readonly Dir[];
  flags: readonly CellFlag[];
  /** Id of the stripe pattern in the board's defs. */
  stripe: string;
}>();

const tile = computed(() => finishedTile(props.cell));
const view = computed(() => (props.cell.kind === 'given' ? 'given' : tile.value === null ? 'arms' : 'tile'));
const armStates = computed<{ dir: Dir; state: Arm }[]>(() =>
  props.cell.kind === 'arms' ? DIRS.map((dir) => ({ dir, state: (props.cell as { arms: readonly Arm[] }).arms[dir]! })) : [],
);
const pipeMask = computed(() => armStates.value.reduce((m, a) => (a.state === 'pipe' ? m | (1 << a.dir) : m), 0));
</script>

<template>
  <g :data-cell="index" :data-view="view" :data-violation="flags.length ? flags.join(' ') : undefined">
    <rect width="100" height="100" class="bg" :class="{ given: cell.kind === 'given' }" />
    <TileArt v-if="tile !== null" :tile="tile" />
    <template v-else>
      <g v-for="a in armStates" :key="a.dir" data-arm :data-dir="a.dir" :data-state="a.state" :transform="turn(a.dir)">
        <rect v-if="a.state === 'ghost'" x="35" y="-2" width="30" height="52" rx="9" class="ghost" />
        <rect v-else-if="a.state === 'none'" x="28" y="3" width="44" height="8" rx="4" class="cap" />
      </g>
      <TileArt :tile="pipeMask" draft />
    </template>
    <g v-for="f in flags" :key="f" class="flag" :class="f">
      <rect x="5" y="5" width="90" height="90" rx="12" class="flag-fill" />
      <rect x="5" y="5" width="90" height="90" rx="12" class="flag-line" />
      <rect v-if="f !== 'not-allowed'" x="5" y="5" width="90" height="90" rx="12" class="flag-dash" />
    </g>
    <g v-for="d in mismatches" :key="`m${d}`" data-mismatch :data-cell="index" :data-dir="d" :transform="turn(d)">
      <rect x="16" y="0" width="68" height="16" rx="5" :fill="`url(#${stripe})`" class="mismatch" />
    </g>
  </g>
</template>

<style scoped>
.bg {
  fill: var(--cell-bg);
  stroke: var(--cell-line);
  stroke-width: 2;
}
.bg.given {
  fill: var(--cell-given-bg);
}
.ghost {
  fill: var(--pipe-ghost);
  fill-opacity: 0.16;
  stroke: var(--pipe-ghost);
  stroke-width: 3;
  stroke-dasharray: 7 7;
  stroke-linecap: round;
  stroke-opacity: 0.8;
}
.cap {
  fill: var(--pipe-cap);
  stroke: var(--ink);
  stroke-width: 2.5;
}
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
.mismatch {
  stroke: var(--ink);
  stroke-width: 3;
}
</style>
