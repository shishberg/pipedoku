<script setup lang="ts">
/** One cell's artwork in a 100x100 box. Purely visual: the board draws the hit zones above it. */
import { computed } from 'vue';
import { DIRS, type Dir, type Tile } from '../engine/tiles';
import type { ArmQuad, Wall } from '../engine/board';
import DraftArt from './DraftArt.vue';
import { wallMark } from './sketch';
import TileArt from './TileArt.vue';
import WaterArt from './WaterArt.vue';
import { CELL, cellOrigin } from './placement';
import { turn } from './turn';

export type CellFlag = 'duplicate' | 'not-allowed';

/** How a solved cell looks: its water, and its bounce when the win is playing. */
export interface CellWin {
  animate: boolean;
  /** Milliseconds each cell takes to fill, and when this cell starts. */
  step: number;
  delay: number;
  entry: Dir | null;
  /** For an empty tile, the step at which its splash happens. */
  ripple: number | null;
  bounce: { delay: number; duration: number } | null;
}

const props = defineProps<{
  index: number;
  /** The board's width in cells, which with the index gives the cell's place on the board, where its pencil wobble comes from. */
  size: number;
  /** The id of the board's hatch pattern. */
  hatch: string;
  /** The cell's four walls. */
  arms: ArmQuad;
  /** The finished tile, or null while a wall is still ghosted. */
  tile: Tile | null;
  /** True for a fixed cell: drawn as an embossed plate. */
  given: boolean;
  /** Only labels the cell: the board draws the frames above every cell (see CellFlagFrame). */
  flags: readonly CellFlag[];
  win?: CellWin | null;
}>();

const BOLTS = [[8, 8], [92, 8], [8, 92], [92, 92]] as const;

const view = computed(() => (props.given ? 'given' : props.tile === null ? 'arms' : 'tile'));
const armStates = computed<{ dir: Dir; state: Wall }[]>(() => DIRS.map((dir) => ({ dir, state: props.arms[dir] })));
const origin = computed(() => cellOrigin(props.index, props.size));
const pipeMask = computed(() => armStates.value.reduce((m, a) => (a.state === 'pipe' ? m | (1 << a.dir) : m), 0));
</script>

<template>
  <g :data-cell="index" :data-view="view" :data-violation="flags.length ? flags.join(' ') : undefined">
    <g
      class="body"
      :class="{ bounce: win?.bounce }"
      :style="win?.bounce ? { '--bounce-delay': `${win.bounce.delay}ms`, '--bounce-duration': `${win.bounce.duration}ms` } : undefined"
    >
      <rect width="100" height="100" class="bg" :class="{ given, done: tile !== null && !given }" />
      <rect v-if="given" x="1.5" y="1.5" width="97" height="97" class="given-line" />
      <rect v-else-if="tile !== null" x="0.75" y="0.75" width="98.5" height="98.5" class="grid done" />
      <g v-if="given" data-bolts class="bolts">
        <circle v-for="p in BOLTS" :key="p.join()" :cx="p[0]" :cy="p[1]" r="3.4" />
      </g>
      <TileArt v-if="tile !== null" :tile="tile" />
      <template v-else>
        <g v-for="a in armStates" :key="a.dir" data-arm :data-dir="a.dir" :data-state="a.state" :transform="a.state === 'ghost' ? turn(a.dir) : undefined">
          <path v-if="a.state === 'ghost'" d="M32 0V32M68 0V32" class="ghost-edge" />
          <path v-else-if="a.state === 'none'" :d="wallMark(a.dir, origin, size * CELL)" class="wall" />
        </g>
        <rect x="0.75" y="0.75" width="98.5" height="98.5" class="grid" />
        <DraftArt v-if="pipeMask !== 0" :mask="pipeMask" :origin="origin" :span="size * CELL" :hatch="hatch" />
      </template>
      <WaterArt
        v-if="win && tile !== null"
        :tile="tile"
        :entry="win.entry"
        :animate="win.animate"
        :step="win.step"
        :delay="win.delay"
        :ripple="win.ripple"
      />
    </g>
  </g>
</template>

<style scoped>
.bg {
  fill: var(--cell-bg);
}
.bg.given {
  fill: var(--cell-given-bg);
}
.bg.done {
  fill: var(--cell-done-bg);
}
/* Each cell keeps its grid line inside its own box, so a neighbour's line never crosses a pipe. */
.grid {
  fill: none;
  stroke: var(--cell-grid);
  stroke-width: 1;
}
.grid.done {
  stroke: var(--cell-line);
}
.given-line {
  fill: none;
  stroke: var(--ink);
  stroke-width: 3;
}
.bolts circle {
  fill: var(--bolt);
  stroke: var(--ink);
  stroke-width: 1.8;
}
.ghost-edge {
  fill: none;
  stroke: var(--pipe-ghost);
  stroke-width: 1.2;
  stroke-dasharray: 3 7;
  stroke-linecap: round;
  opacity: 0.5;
}
.body {
  transform-origin: 50px 50px;
}
.body.bounce {
  animation: bounce var(--bounce-duration) cubic-bezier(0.3, 0.7, 0.4, 1) var(--bounce-delay) both;
}
@keyframes bounce {
  0% {
    transform: none;
  }
  35% {
    transform: translateY(-9px) scale(0.95, 1.07);
  }
  70% {
    transform: translateY(0) scale(1.07, 0.93);
  }
  100% {
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .body.bounce {
    animation: none;
  }
}
.wall {
  fill: none;
  stroke: var(--pencil);
  stroke-width: 4.5;
  stroke-linecap: round;
}
</style>
