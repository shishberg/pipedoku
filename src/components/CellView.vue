<script setup lang="ts">
/** One cell's artwork in a 100x100 box. Purely visual: the board draws the hit zones above it. */
import { computed } from 'vue';
import { DIRS, type Dir, type Tile } from '../engine/tiles';
import type { ArmQuad, Wall } from '../engine/board';
import TileArt from './TileArt.vue';
import WaterArt from './WaterArt.vue';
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
  /** The cell's four walls. */
  arms: ArmQuad;
  /** The finished tile, or null while a wall is still ghosted. */
  tile: Tile | null;
  /** True for a fixed cell: drawn as solid metal. */
  given: boolean;
  flags: readonly CellFlag[];
  win?: CellWin | null;
}>();

const BOLTS = [[8, 8], [92, 8], [8, 92], [92, 92]] as const;

const view = computed(() => (props.given ? 'given' : props.tile === null ? 'arms' : 'tile'));
const armStates = computed<{ dir: Dir; state: Wall }[]>(() => DIRS.map((dir) => ({ dir, state: props.arms[dir] })));
const pipeMask = computed(() => armStates.value.reduce((m, a) => (a.state === 'pipe' ? m | (1 << a.dir) : m), 0));
</script>

<template>
  <g :data-cell="index" :data-view="view" :data-violation="flags.length ? flags.join(' ') : undefined">
    <g
      class="body"
      :class="{ bounce: win?.bounce }"
      :style="win?.bounce ? { '--bounce-delay': `${win.bounce.delay}ms`, '--bounce-duration': `${win.bounce.duration}ms` } : undefined"
    >
      <rect width="100" height="100" class="bg" :class="{ given }" />
      <g v-if="given" data-bolts class="bolts">
        <circle v-for="p in BOLTS" :key="p.join()" :cx="p[0]" :cy="p[1]" r="3.4" />
      </g>
      <TileArt v-if="tile !== null" :tile="tile" :fixed="given" />
      <template v-else>
        <g v-for="a in armStates" :key="a.dir" data-arm :data-dir="a.dir" :data-state="a.state" :transform="turn(a.dir)">
          <template v-if="a.state === 'ghost'">
            <rect x="32" y="0" width="36" height="50" class="ghost-fill" />
            <path d="M32 0V32M68 0V32" class="ghost-edge" />
          </template>
          <rect v-else-if="a.state === 'none'" x="28" y="3" width="44" height="8" rx="4" class="cap" />
        </g>
        <circle v-if="pipeMask === 0" data-ghost-hub cx="50" cy="50" r="14" class="ghost-hub" />
        <TileArt :tile="pipeMask" draft />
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
      <g v-for="f in flags" :key="f" class="flag" :class="f">
        <rect x="5" y="5" width="90" height="90" rx="12" class="flag-fill" />
        <rect x="5" y="5" width="90" height="90" rx="12" class="flag-line" />
        <rect v-if="f !== 'not-allowed'" x="5" y="5" width="90" height="90" rx="12" class="flag-dash" />
      </g>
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
  stroke: var(--ink);
  stroke-width: 3;
}
.bolts circle {
  fill: var(--bolt);
  stroke: var(--ink);
  stroke-width: 1.8;
}
.ghost-fill {
  fill: var(--ghost-fill);
}
.ghost-edge {
  fill: none;
  stroke: var(--pipe-ghost);
  stroke-width: 3;
  stroke-dasharray: 6 6;
  stroke-linecap: round;
}
.ghost-hub {
  fill: var(--cell-bg);
  stroke: var(--pipe-ghost);
  stroke-width: 3;
  stroke-dasharray: 5 5;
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
</style>
