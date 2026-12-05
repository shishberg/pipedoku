<script setup lang="ts">
/** A ghosted preview of what a click on the hovered wall draws next, over the board and its wrap strip. */
import { computed } from 'vue';
import { opposite, type Dir } from '../engine/tiles';
import { neighbourCell, nextWall } from '../engine/board';
import type { Game } from '../game/game';
import { CELL, cellOrigin, cellTransform } from './boardGeometry';
import { draftBody, draftOutline, wallMark } from './sketch';
import { GHOST_ARM, turn } from './tileGeometry';

const props = defineProps<{
  game: Game;
  wall: { cell: number; dir: Dir };
  /** True while the mouse button is down on the wall: the preview answers the press. */
  pressed: boolean;
  /** The id of the clip path that keeps the preview inside the board's picture. */
  clip: string;
}>();

const size = computed(() => props.game.puzzle.size);
const span = computed(() => size.value * CELL);

/** The state a click sets the wall to. */
const next = computed(() => nextWall(props.game.puzzle, props.game.board, props.wall.cell, props.wall.dir));
/** The two arms that make up the wall: this side of the cell and the neighbour's facing side. A click on the wall changes both. */
const halves = computed(() => {
  const { cell, dir } = props.wall;
  return [
    { cell, dir },
    { cell: neighbourCell(props.game.puzzle, cell, dir), dir: opposite(dir) },
  ].map((z) => {
    const at = cellOrigin(z.cell, size.value);
    // A pipe is previewed as just this arm, with the lone-arm pencil shape. The cell's other arms are not redrawn.
    return {
      ...z,
      transform: cellTransform(z.cell, size.value),
      body: next.value === 'pipe' ? draftBody(1 << z.dir, at, span.value) : '',
      outline: next.value === 'pipe' ? draftOutline(1 << z.dir, at, span.value) : '',
      mark: wallMark(z.dir, at, span.value),
    };
  });
});
/** The wall is drawn at every wrapped offset, so the part that falls in the strip shows too. */
const offsets = computed(() => {
  const out: { dx: number; dy: number; x: number; y: number }[] = [];
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) out.push({ dx, dy, x: dx * span.value, y: dy * span.value });
  return out;
});
</script>

<template>
  <g data-wall-hover :data-pressed="pressed || undefined" :clip-path="`url(#${clip})`" pointer-events="none">
    <g v-for="o in offsets" :key="`${o.dx}:${o.dy}`" :transform="`translate(${o.x} ${o.y})`" :data-offset="`${o.dx}:${o.dy}`">
      <g v-if="next === 'pipe'" class="fills" data-preview-fills>
        <path v-for="z in halves" :key="z.cell" :transform="z.transform" :d="z.body" />
      </g>
      <g
        v-for="z in halves"
        :key="z.cell"
        :data-wall-half="z.cell"
        :data-dir="z.dir"
        :data-next="next"
        :transform="`${z.transform} ${next === 'ghost' ? turn(z.dir) : ''}`"
        class="next"
      >
        <path v-if="next === 'pipe'" :d="z.outline" class="side" data-preview-outline />
        <path v-else-if="next === 'none'" :d="z.mark" class="mark" data-preview-mark />
        <path v-else :d="GHOST_ARM" class="dash" data-preview-dash />
      </g>
    </g>
  </g>
</template>

<style scoped>
/* A ghosted preview of what a click draws next. */
.next {
  fill: none;
  stroke: var(--accent);
  stroke-linecap: round;
  opacity: 0.8;
}
/* The halves overlap at the cell edge, so the translucency is on the group of both, not on each. */
.fills {
  fill: var(--accent);
  opacity: 0.35;
}
.next .side {
  stroke-width: 3.5;
}
.next .dash {
  stroke-width: 3;
  stroke-dasharray: 6 6;
}
.next .mark {
  stroke-width: 4.5;
}
[data-pressed] .next {
  opacity: 1;
}
[data-pressed] .fills {
  opacity: 0.55;
}
</style>
