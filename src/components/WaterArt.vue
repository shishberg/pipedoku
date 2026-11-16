<script setup lang="ts">
/**
 * The water in one solved tile, drawn over its pipes in a 100x100 box. Each arm fills from the edge the water arrived by
 * to the middle, then on to the other arms. With `animate` off it is only the finished, filled state.
 *
 * The wide wet strokes of every arm are drawn first and the narrow cores after them, so a core is never painted over by
 * another arm's wet stroke. Arms run slightly past the cell edge and the centre so adjacent shapes overlap with no seam.
 * The water runs further past the edge than the pipe does, and the core further than the wet stroke (see OVERRUN).
 */
import { computed } from 'vue';
import { DIRS, hasArm, tileClass, type Dir, type Tile } from '../engine/tiles';
import { armStart, ELBOW_HALVES, elbowPath, elbowTurns, OVERRUN, STUB_WATER_END } from './tileGeometry';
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

/** The elbow's arc in two overlapping halves, each running from the middle of the arc out past its cell edge. */
const ELBOW = {
  a: (o: number) => elbowPath(o, ELBOW_HALVES[0]),
  b: (o: number) => elbowPath(o, ELBOW_HALVES[1]),
};

/** The two layers of the water: the wide wet stroke below, the narrow core above. */
const LAYERS = [
  { group: 'wets', stroke: 'wet', overrun: OVERRUN.wet },
  { group: 'cores', stroke: 'core', overrun: OVERRUN.core },
] as const;

interface Segment {
  /** The path, running `o` past the cell edge. */
  d: (o: number) => string;
  transform: string;
  /** Fills from the end of the path instead of the start. */
  reverse: boolean;
  /** Fraction of the cell's step that passes before this segment starts. */
  at: 0 | 0.5;
}

const cls = computed(() => tileClass(props.tile));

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
  const start = cls.value === 'stub' ? STUB_WATER_END : armStart(cls.value);
  const d = (o: number): string => `M50 ${start} L50 -${o}`;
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
    :class="{ animate }"
    :style="{ '--step': `${step}ms`, '--delay': `${delay}ms`, '--ripple': `${(ripple ?? 0) * step}ms` }"
  >
    <template v-if="cls === 'empty'">
      <circle cx="50" cy="50" r="14" class="disc" />
      <template v-if="animate">
        <circle cx="50" cy="50" r="14" class="ripple" />
        <circle cx="50" cy="50" r="14" class="ripple late" />
      </template>
    </template>
    <template v-else>
      <g v-for="layer in LAYERS" :key="layer.group" :class="layer.group">
        <g
          v-for="(s, i) in segments"
          :key="i"
          :transform="s.transform"
          class="seg"
          :style="{ '--from': s.reverse ? -1.08 : 1.08, '--at': `${s.at * step}ms` }"
        >
          <path :d="s.d(layer.overrun)" pathLength="1" :class="layer.stroke" />
        </g>
      </g>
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
/* Opaque, so cores that overlap at a junction do not double up. */
.core {
  stroke: color-mix(in srgb, var(--water-core) 80%, var(--water));
  stroke-width: 8;
}
.disc {
  fill: var(--water);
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

/* The whole tile's water fades in as one, so overlapping strokes never show through each other. */
@media (prefers-reduced-motion: reduce) {
  .water.animate {
    animation: settle 400ms ease-out both;
  }
  .animate .seg,
  .animate .disc {
    stroke-dasharray: none;
    animation: none;
  }
  .animate .ripple {
    display: none;
  }
}
</style>
