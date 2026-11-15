<script setup lang="ts">
/**
 * The water in one solved tile, drawn over its pipes in a 100x100 box. Each arm fills from the edge the water arrived by
 * to the middle, then on to the other arms. With `animate` off it is only the finished, filled state.
 */
import { computed } from 'vue';
import { DIRS, hasArm, tileClass, type Dir, type Tile } from '../engine/tiles';
import { armStart, elbowTurns } from './tileGeometry';
import { turn } from './turn';

const props = defineProps<{
  tile: Tile;
  /** The arm the water arrives through, or null where it starts. */
  entry: Dir | null;
  animate: boolean;
  /** Milliseconds each cell takes to fill, and when this cell starts. */
  step: number;
  delay: number;
  /** For an empty tile, when the splash happens. */
  ripple: number | null;
}>();

/** The elbow's arc in two overlapping halves, each from the middle of the arc out to just short of its edge collar. */
const ELBOW = { a: 'M51.93 13.78 A50 50 0 0 0 67.86 38.3', b: 'M61.7 32.14 A50 50 0 0 0 86.22 48.07' };

interface Segment {
  d: string;
  transform: string;
  /** Fills from the end of the path instead of the start. */
  reverse: boolean;
  /** Fraction of the cell's step that passes before this segment starts. */
  at: 0 | 0.5;
}

const cls = computed(() => tileClass(props.tile));
const hub = computed(() => cls.value === 'cross' || cls.value === 'T');

const segments = computed<Segment[]>(() => {
  const { tile, entry } = props;
  if (cls.value === 'L') {
    const t = elbowTurns(tile);
    const transform = turn(t);
    if (entry === null) {
      return [
        { d: ELBOW.a, transform, reverse: true, at: 0 },
        { d: ELBOW.b, transform, reverse: false, at: 0 },
      ];
    }
    return entry === t
      ? [
          { d: ELBOW.a, transform, reverse: false, at: 0 },
          { d: ELBOW.b, transform, reverse: false, at: 0.5 },
        ]
      : [
          { d: ELBOW.b, transform, reverse: true, at: 0 },
          { d: ELBOW.a, transform, reverse: true, at: 0.5 },
        ];
  }
  const d = `M50 ${armStart(cls.value)} L50 14`;
  return DIRS.filter((dir) => hasArm(tile, dir)).map((dir) => ({
    d,
    transform: turn(dir),
    reverse: dir === entry,
    at: entry === null || dir === entry ? 0 : 0.5,
  }));
});
</script>

<template>
  <g
    data-water
    :data-mode="animate ? 'animate' : 'static'"
    class="water"
    :class="{ animate, stub: cls === 'stub' }"
    :style="{ '--step': `${step}ms`, '--delay': `${delay}ms`, '--ripple': `${(ripple ?? 0) * step}ms` }"
  >
    <template v-if="cls === 'empty'">
      <circle cx="50" cy="50" r="14" class="disc plain" />
      <template v-if="animate">
        <circle cx="50" cy="50" r="14" class="ripple" />
        <circle cx="50" cy="50" r="14" class="ripple late" />
      </template>
    </template>
    <template v-else>
      <g
        v-for="(s, i) in segments"
        :key="i"
        :transform="s.transform"
        class="seg"
        :style="{ '--from': s.reverse ? -1.08 : 1.08, '--at': `${s.at * step}ms` }"
      >
        <path :d="s.d" pathLength="1" class="wet" />
        <path :d="s.d" pathLength="1" class="core" />
      </g>
      <circle v-if="hub" cx="50" cy="50" r="15" class="disc" :style="{ '--at': `${entry === null ? 0 : 0.35 * step}ms` }" />
    </template>
  </g>
</template>

<style scoped>
.water {
  fill: none;
  stroke-linejoin: round;
  pointer-events: none;
}
.wet {
  stroke: var(--water);
  stroke-width: 24;
}
.core {
  stroke: var(--water-core);
  stroke-width: 8;
  stroke-linecap: round;
  opacity: 0.8;
}
.stub .wet {
  stroke-linecap: round;
}
.disc {
  fill: var(--water);
  stroke: var(--water-core);
  stroke-width: 3;
}
.disc.plain {
  stroke: none;
}
.ripple {
  fill: none;
  stroke: var(--water);
  stroke-width: 6;
  transform-box: fill-box;
  transform-origin: center;
  opacity: 0;
}

.animate .seg {
  stroke-dasharray: 1 3;
  animation: fill calc(var(--step) * 0.5) linear calc(var(--delay) + var(--at)) both;
}
.animate .disc {
  transform-box: fill-box;
  transform-origin: center;
  animation: pop calc(var(--step) * 0.6) cubic-bezier(0.3, 1.6, 0.5, 1) calc(var(--delay) + var(--at, 0ms)) both;
}
.animate .disc.plain {
  animation: pop 260ms cubic-bezier(0.3, 1.6, 0.5, 1) var(--ripple) both;
}
.animate .ripple {
  animation: ripple 520ms ease-out var(--ripple) both;
}
.animate .ripple.late {
  animation-delay: calc(var(--ripple) + 140ms);
}

@keyframes fill {
  from {
    stroke-dashoffset: var(--from);
  }
  to {
    stroke-dashoffset: 0;
  }
}
@keyframes pop {
  from {
    transform: scale(0);
  }
  to {
    transform: scale(1);
  }
}
@keyframes ripple {
  from {
    transform: scale(1);
    opacity: 0.9;
  }
  to {
    transform: scale(3.1);
    opacity: 0;
  }
}
@keyframes settle {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .animate .seg,
  .animate .disc,
  .animate .disc.plain {
    stroke-dasharray: none;
    animation: settle 400ms ease-out both;
  }
  .animate .ripple {
    display: none;
  }
}
</style>
