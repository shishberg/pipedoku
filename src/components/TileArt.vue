<script setup lang="ts">
/**
 * A tile drawn in a 100x100 box, as a `<g>`. Put it inside an `<svg viewBox="0 0 100 100">`
 * or position it with a transform. `draft` draws plain arms into a hub instead of the class shape,
 * for cells that are still being filled in.
 */
import { computed } from 'vue';
import { armShine, armStart as armStartFor, collarShine, ELBOW_SHINE_PATH, elbowShine, elbowTurns as elbowTurnsFor } from './tileGeometry';
import { turn } from './turn';
import { DIRS, hasArm, tileClass, type Dir, type Tile, type TileClass } from '../engine/tiles';

const props = defineProps<{ tile: Tile; draft?: boolean; /** Draws solid metal with bolted flanges: a given that cannot be changed. */ fixed?: boolean }>();

const COLOURS: Record<TileClass, string> = {
  empty: 'var(--pipe-violet)',
  cross: 'var(--pipe-violet)',
  stub: 'var(--pipe-coral)',
  straight: 'var(--pipe-coral)',
  L: 'var(--pipe-teal)',
  T: 'var(--pipe-blue)',
};

const CAP_RIVETS = [[37, 37], [63, 37], [37, 63], [63, 63]] as const;

const cls = computed(() => tileClass(props.tile));
const kind = computed(() => (props.draft ? 'draft' : cls.value));
const colour = computed(() => (props.fixed ? 'var(--pipe-steel)' : props.draft ? 'var(--pipe-draft)' : COLOURS[cls.value]));
const arms = computed<Dir[]>(() => DIRS.filter((d) => hasArm(props.tile, d)));
/** A stub's dead end is a disc, so only that end is rounded and the edge end stays flush with the cell. */
const stubArms = computed<Dir[]>(() => (kind.value === 'stub' ? arms.value : []));
const isElbow = computed(() => kind.value === 'L');
const hasHub = computed(() => (kind.value === 'draft' ? props.tile !== 0 : kind.value === 'cross' || kind.value === 'T'));
const elbowTurns = computed(() => elbowTurnsFor(props.tile));
const armStart = computed(() => armStartFor(kind.value));
/** The centre collar lies across the pipe: quarter-turned for an east-west straight. */
const centreTurns = computed(() => (hasArm(props.tile, 1) ? 1 : 0));
</script>

<template>
  <g :data-tile="tile" :data-class="kind" class="tile" :class="{ fixed }" :style="{ '--c': colour }">
    <template v-if="kind === 'empty'">
      <circle cx="50" cy="50" r="27" class="outline" />
      <circle cx="50" cy="50" r="23" class="body" />
      <circle cx="50" cy="50" r="22" class="ring" />
      <circle cx="50" cy="50" r="14" class="hole" />
      <path d="M41 46 A10 10 0 0 1 50 40" class="shine" />
      <g v-if="fixed" data-rivets class="rivets">
        <circle v-for="p in CAP_RIVETS" :key="p.join()" :cx="p[0]" :cy="p[1]" r="2.4" />
      </g>
    </template>
    <template v-else>
      <g v-if="isElbow" :transform="turn(elbowTurns)">
        <path d="M50 0 A50 50 0 0 0 100 50" class="outline pipe-outline" />
      </g>
      <g v-else>
        <line v-for="d in arms" :key="d" x1="50" :y1="armStart" x2="50" y2="0" :transform="turn(d)" class="outline pipe-outline" />
        <circle v-for="d in stubArms" :key="`o${d}`" data-dead-end cx="50" :cy="armStart" r="23" :transform="turn(d)" class="cap-outline" />
      </g>
      <g v-if="isElbow" :transform="turn(elbowTurns)">
        <path d="M50 0 A50 50 0 0 0 100 50" class="body pipe-body" />
      </g>
      <g v-if="isElbow" data-elbow-shine :transform="elbowShine(elbowTurns)">
        <path :d="ELBOW_SHINE_PATH" class="shine" />
      </g>
      <g v-else>
        <line v-for="d in arms" :key="d" x1="50" :y1="armStart" x2="50" y2="0" :transform="turn(d)" class="body pipe-body" />
        <circle v-for="d in stubArms" :key="`b${d}`" data-dead-end cx="50" :cy="armStart" r="18" :transform="turn(d)" class="cap-body" />
        <line v-for="d in arms" :key="`s${d}`" v-bind="armShine(d, armStart)" class="shine" />
      </g>
      <g v-for="d in arms" :key="`c${d}`" :data-collar="d" :transform="turn(d)">
        <template v-if="fixed">
          <rect x="15" y="1" width="70" height="14" rx="3.5" class="collar" />
          <g class="rivets"><circle cx="22" cy="9" r="2.6" /><circle cx="78" cy="9" r="2.6" /></g>
        </template>
        <template v-else>
          <rect x="22" y="2" width="56" height="11" rx="3.5" class="collar" />
        </template>
      </g>
      <line v-for="d in arms" :key="`k${d}`" v-bind="collarShine(d, !!fixed)" class="shine thin" />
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
.cap-outline {
  fill: var(--ink);
  stroke: none;
}
.cap-body {
  fill: var(--c);
  stroke: none;
}
.pipe-outline {
  fill: none;
}
.body {
  stroke: var(--c);
  stroke-width: 36;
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
.fixed .shine {
  opacity: 0.9;
}
.rivets circle {
  fill: var(--bolt);
  stroke: var(--ink);
  stroke-width: 1.6;
}
</style>
