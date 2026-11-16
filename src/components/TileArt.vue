<script setup lang="ts">
/**
 * A tile drawn in a 100x100 box, as a `<g>`. Put it inside an `<svg viewBox="0 0 100 100">`
 * or position it with a transform. `draft` draws plain open-ended arms instead of the class shape,
 * for cells that are still being filled in.
 *
 * Layers, bottom to top: ink outlines, pipe bodies, highlights, then a stub's sleeve cap. Every outline is drawn
 * before any body, so ink never lands on a body. Arms run slightly past the cell edge (OVERRUN) and the centre (OVERLAP).
 */
import { computed } from 'vue';
import { armShine, armStart as armStartFor, CAP, capShine, elbowPath, elbowShinePath, elbowTurns as elbowTurnsFor, OVERRUN } from './tileGeometry';
import { turn } from './turn';
import { DIRS, hasArm, tileClass, type Dir, type Tile, type TileClass } from '../engine/tiles';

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
const elbowTurns = computed(() => elbowTurnsFor(props.tile));
const armStart = computed(() => armStartFor(kind.value));
/** Two or more draft arms join in a square middle, so a corner has no notch. A lone draft arm just stops at the centre. */
const draftMiddle = computed(() => kind.value === 'draft' && arms.value.length > 1);
/** An arm whose highlight meets another arm's in the middle. A stub and a lone draft arm are open at the inner end. */
const joined = computed(() => kind.value !== 'stub' && (kind.value !== 'draft' || arms.value.length > 1));
</script>

<template>
  <g :data-tile="tile" :data-class="kind" class="tile" :style="{ '--c': colour }">
    <template v-if="kind === 'empty'">
      <circle cx="50" cy="50" r="27" class="outline" />
      <circle cx="50" cy="50" r="23" class="body" />
      <circle cx="50" cy="50" r="22" class="ring" />
      <circle cx="50" cy="50" r="14" class="hole" />
      <path d="M41 46 A10 10 0 0 1 50 40" class="hole-shine" />
    </template>
    <template v-else>
      <g v-if="isElbow" :transform="turn(elbowTurns)">
        <path :d="elbowPath(OVERRUN.outline)" class="outline pipe-outline" />
      </g>
      <g v-else>
        <line v-for="d in arms" :key="d" x1="50" :y1="armStart" x2="50" :y2="-OVERRUN.outline" :transform="turn(d)" class="outline pipe-outline" />
        <rect v-if="draftMiddle" data-draft-middle x="27" y="27" width="46" height="46" class="cap-outline" />
      </g>
      <g v-if="isElbow" :transform="turn(elbowTurns)">
        <path :d="elbowPath(OVERRUN.body)" class="body pipe-body" />
      </g>
      <g v-else>
        <line v-for="d in arms" :key="d" x1="50" :y1="armStart" x2="50" :y2="-OVERRUN.body" :transform="turn(d)" class="body pipe-body" />
        <rect v-if="draftMiddle" data-draft-middle x="32" y="32" width="36" height="36" class="cap-body" />
      </g>
      <path v-if="isElbow" data-elbow-shine :d="elbowShinePath(elbowTurns)" class="shine" />
      <template v-else>
        <line v-for="d in arms" :key="`s${d}`" v-bind="armShine(d, armStart, joined)" class="shine" />
      </template>
      <template v-if="kind === 'stub'">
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
