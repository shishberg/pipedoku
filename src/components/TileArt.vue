<script setup lang="ts">
/**
 * A tile drawn in a 100x100 box, as a `<g>`. Put it inside an `<svg viewBox="0 0 100 100">`
 * or position it with a transform. `draft` draws plain arms into a hub instead of the class shape,
 * for cells that are still being filled in.
 */
import { computed } from 'vue';
import { turn } from './turn';
import { DIRS, hasArm, rotate, tileClass, type Dir, type Tile, type TileClass } from '../engine/tiles';

const props = defineProps<{ tile: Tile; draft?: boolean }>();

const COLOURS: Record<TileClass, string> = {
  empty: 'var(--pipe-violet)',
  cross: 'var(--pipe-violet)',
  stub: 'var(--pipe-coral)',
  straight: 'var(--pipe-coral)',
  L: 'var(--pipe-teal)',
  T: 'var(--pipe-blue)',
};

const cls = computed(() => tileClass(props.tile));
const kind = computed(() => (props.draft ? 'draft' : cls.value));
const colour = computed(() => (props.draft ? 'var(--pipe-draft)' : COLOURS[cls.value]));
const arms = computed<Dir[]>(() => DIRS.filter((d) => hasArm(props.tile, d)));
const isElbow = computed(() => kind.value === 'L');
const hasHub = computed(() => kind.value === 'draft' || kind.value === 'cross' || kind.value === 'T');
/** Quarter turns that take the canonical north+east elbow to this tile. */
const elbowTurns = computed(() => [0, 1, 2, 3].find((r) => rotate(3, r) === props.tile) ?? 0);
/** Where each arm's body starts, measured from the top edge. Stubs end in a rounded cap short of the centre. */
const armStart = computed(() => (kind.value === 'stub' ? 38 : 50));
/** The centre collar lies across the pipe: quarter-turned for an east-west straight. */
const centreTurns = computed(() => (hasArm(props.tile, 1) ? 1 : 0));
</script>

<template>
  <g :data-tile="tile" :data-class="kind" class="tile" :style="{ '--c': colour }">
    <template v-if="kind === 'empty'">
      <circle cx="50" cy="50" r="27" class="outline" />
      <circle cx="50" cy="50" r="23" class="body" />
      <circle cx="50" cy="50" r="22" class="ring" />
      <circle cx="50" cy="50" r="14" class="hole" />
      <path d="M41 46 A10 10 0 0 1 50 40" class="shine" />
    </template>
    <template v-else>
      <g v-if="isElbow" :transform="turn(elbowTurns)">
        <path d="M50 0 A50 50 0 0 0 100 50" class="outline pipe-outline" />
      </g>
      <g v-else>
        <line v-for="d in arms" :key="d" x1="50" :y1="armStart" x2="50" y2="0" :transform="turn(d)" class="outline pipe-outline" :class="{ round: kind === 'stub' }" />
      </g>
      <g v-if="isElbow" :transform="turn(elbowTurns)">
        <path d="M50 0 A50 50 0 0 0 100 50" class="body pipe-body" />
        <path d="M58.9 8.7 A42 42 0 0 0 91.3 41.1" class="shine" />
      </g>
      <g v-else>
        <line v-for="d in arms" :key="d" x1="50" :y1="armStart" x2="50" y2="0" :transform="turn(d)" class="body pipe-body" :class="{ round: kind === 'stub' }" />
        <line v-for="d in arms" :key="`s${d}`" x1="42" :y1="armStart - 6" x2="42" y2="16" :transform="turn(d)" class="shine" />
      </g>
      <g v-for="d in arms" :key="`c${d}`" :data-collar="d" :transform="turn(d)">
        <rect x="22" y="2" width="56" height="11" rx="3.5" class="collar" />
        <line x1="30" y1="5.5" x2="70" y2="5.5" class="shine thin" />
      </g>
      <rect v-if="kind === 'straight'" data-centre-collar :transform="turn(centreTurns)" x="23" y="42" width="54" height="16" rx="4" class="collar" />
      <g v-if="hasHub" data-hub>
        <circle cx="50" cy="50" :r="kind === 'draft' ? 15 : 25" :class="kind === 'draft' ? 'collar' : 'collar hub'" />
        <circle v-if="kind !== 'draft'" cx="50" cy="50" r="15" class="ring" />
      </g>
    </template>
  </g>
</template>

<style scoped>
.tile {
  fill: none;
  stroke-linecap: butt;
  stroke-linejoin: round;
}
.outline {
  stroke: var(--ink);
  stroke-width: 46;
}
.outline.round {
  stroke-linecap: round;
}
.pipe-outline {
  fill: none;
}
.body {
  stroke: var(--c);
  stroke-width: 36;
}
.body.round {
  stroke-linecap: round;
}
.shine {
  stroke: var(--pipe-shine);
  stroke-width: 6;
  stroke-linecap: round;
  opacity: 0.55;
}
.shine.thin {
  stroke-width: 2.5;
}
.collar {
  fill: color-mix(in srgb, var(--c) 82%, var(--ink));
  stroke: var(--ink);
  stroke-width: 4;
}
.hub {
  stroke-width: 4.5;
}
.ring {
  fill: none;
  stroke: var(--pipe-shine);
  stroke-width: 4;
  opacity: 0.5;
}
.hole {
  fill: var(--ink);
}
.tile > circle.body {
  fill: var(--c);
  stroke: none;
}
.tile > circle.outline {
  fill: var(--ink);
  stroke: none;
}
</style>
