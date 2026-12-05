<script setup lang="ts">
/**
 * A tile drawn in a 100x100 box, as a `<g>`. Put it inside an `<svg viewBox="0 0 100 100">`
 * or position it with a transform.
 *
 * Layers, bottom to top: ink outlines, pipe bodies, highlights, then a stub's sleeve cap. Every outline is drawn
 * before any body, so ink never lands on a body. Arms run slightly past the cell edge (OVERRUN) and the centre (OVERLAP).
 */
import { computed } from 'vue';
import { armShine, armStart, CAP, capShine, elbowPath, elbowShinePath, elbowTurns, OVERRUN, turn } from './tileGeometry';
import { DIRS, hasArm, tileClass, type Dir, type Tile, type TileClass } from '../engine/tiles';

const props = defineProps<{ tile: Tile }>();

const COLOURS: Record<TileClass, string> = {
  empty: 'var(--pipe-violet)',
  cross: 'var(--pipe-violet)',
  stub: 'var(--pipe-coral)',
  straight: 'var(--pipe-green)',
  L: 'var(--pipe-teal)',
  T: 'var(--pipe-blue)',
};

/** Every outline is drawn before any body, so ink never lands on a body. */
const LAYERS = [
  { cls: 'outline pipe-outline', overrun: OVERRUN.outline },
  { cls: 'body pipe-body', overrun: OVERRUN.body },
] as const;

const cls = computed(() => tileClass(props.tile));
const colour = computed(() => COLOURS[cls.value]);
const arms = computed<Dir[]>(() => DIRS.filter((d) => hasArm(props.tile, d)));
const isElbow = computed(() => cls.value === 'L');
const turns = computed(() => elbowTurns(props.tile));
const start = computed(() => armStart(cls.value));
/** An arm whose highlight meets another arm's in the middle. A stub is open at the inner end. */
const joined = computed(() => cls.value !== 'stub');
</script>

<template>
  <g :data-tile="tile" :data-class="cls" class="tile" :style="{ '--c': colour }">
    <template v-if="cls === 'empty'">
      <circle cx="50" cy="50" r="27" class="outline" />
      <circle cx="50" cy="50" r="23" class="body" />
      <circle cx="50" cy="50" r="22" class="ring" />
      <circle cx="50" cy="50" r="14" class="hole" />
      <path d="M41 46 A10 10 0 0 1 50 40" class="hole-shine" />
    </template>
    <template v-else>
      <template v-for="layer in LAYERS" :key="layer.cls">
        <g v-if="isElbow" :transform="turn(turns)">
          <path :d="elbowPath(layer.overrun)" :class="layer.cls" />
        </g>
        <g v-else>
          <line v-for="d in arms" :key="d" x1="50" :y1="start" x2="50" :y2="-layer.overrun" :transform="turn(d)" :class="layer.cls" />
        </g>
      </template>
      <path v-if="isElbow" data-elbow-shine :d="elbowShinePath(turns)" class="shine" />
      <template v-else>
        <line v-for="d in arms" :key="`s${d}`" v-bind="armShine(d, start, joined)" class="shine" />
      </template>
      <template v-if="cls === 'stub'">
        <g v-for="d in arms" :key="`e${d}`" data-cap>
          <g :transform="turn(d)">
            <rect :x="CAP.x" :y="CAP.y" :width="CAP.width" :height="CAP.height" :rx="CAP.rx" class="cap" />
          </g>
          <line v-bind="capShine(d)" class="shine thin" />
        </g>
      </template>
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
.pipe-outline {
  fill: none;
}
.body {
  stroke: var(--c);
  stroke-width: 36;
}
/* An opaque tint of the pipe colour, so highlights that overlap do not double up. */
.shine {
  stroke: color-mix(in srgb, var(--pipe-shine) 55%, var(--c));
  stroke-width: 6;
}
/* The glint on the empty tile's hole: translucent white over the ink. */
.hole-shine {
  stroke: var(--pipe-shine);
  stroke-width: 6;
  stroke-linecap: round;
  opacity: 0.55;
}
.shine.thin {
  stroke: var(--pipe-shine);
  stroke-width: 2.5;
  stroke-linecap: round;
  opacity: 0.55;
}
/* The sleeve cap: wider than the pipe, in the pipe's own colour. */
.cap {
  fill: var(--c);
  stroke: var(--ink);
  stroke-width: 4;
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
