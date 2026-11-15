<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import type { Game } from '../game/game';
import { DIRS, type Dir } from '../engine/tiles';
import type { PlayerCell } from '../engine/validate';
import BoardFrame from './BoardFrame.vue';
import CellView, { type CellFlag } from './CellView.vue';

const props = defineProps<{ game: Game }>();

const CELL = 100;
/** Depth of the wrap strip, a third of a cell. */
const STRIP = 34;
const DIR_NAMES = ['north', 'east', 'south', 'west'];
const ARM_WORDS = { ghost: 'undecided', pipe: 'pipe', none: 'empty' };
/** Triangles from the cell centre to each edge, in N, E, S, W order. */
const ZONES = ['0,0 100,0 50,50', '100,0 100,100 50,50', '100,100 0,100 50,50', '0,100 0,0 50,50'];
const STEP: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const ARROW_DIR: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
const SHORTCUTS = 'ArrowUp ArrowRight ArrowDown ArrowLeft Shift+ArrowUp Shift+ArrowRight Shift+ArrowDown Shift+ArrowLeft Backspace Delete';

const uid = useId();
const stripeId = `${uid}-stripe`;
const clipId = `${uid}-clip`;
const cellId = (i: number): string => `${uid}-cell${i}`;

const size = computed(() => props.game.puzzle.size);
const span = computed(() => size.value * CELL);
const viewBox = computed(() => `${-STRIP} ${-STRIP} ${span.value + 2 * STRIP} ${span.value + 2 * STRIP}`);
const origin = (i: number): string => `translate(${(i % size.value) * CELL} ${Math.floor(i / size.value) * CELL})`;

/** The strip is shallower than a cell, so only cells on the opposite edge show in it: each is reused at its wrapped positions. */
const wrapCopies = computed(() => {
  const n = size.value;
  const copies: { key: string; i: number; x: number; y: number }[] = [];
  for (let i = 0; i < n * n; i++) {
    const col = i % n;
    const row = Math.floor(i / n);
    const dxs = [0, ...(col === n - 1 ? [-1] : []), ...(col === 0 ? [1] : [])];
    const dys = [0, ...(row === n - 1 ? [-1] : []), ...(row === 0 ? [1] : [])];
    for (const dx of dxs) for (const dy of dys) if (dx !== 0 || dy !== 0) copies.push({ key: `${i}:${dx}:${dy}`, i, x: dx * span.value, y: dy * span.value });
  }
  return copies;
});

const marks = computed(() => {
  const mismatches = new Map<number, Dir[]>();
  const flags = new Map<number, CellFlag[]>();
  const addArm = (cell: number, dir: Dir): void => void mismatches.set(cell, [...(mismatches.get(cell) ?? []), dir]);
  const addFlag = (cell: number, flag: CellFlag): void => void flags.set(cell, [...(flags.get(cell) ?? []), flag]);
  for (const v of props.game.validation.violations) {
    if (v.type === 'mismatch') {
      addArm(v.a.cell, v.a.dir);
      addArm(v.b.cell, v.b.dir);
    } else if (v.type === 'duplicate') {
      for (const c of v.cells) addFlag(c, 'duplicate');
    } else if (v.type === 'not-allowed') {
      addFlag(v.cell, 'not-allowed');
    } else {
      addFlag(v.cell, 'given-changed');
    }
  }
  return { mismatches, flags };
});
const none: readonly Dir[] = [];
const noFlags: readonly CellFlag[] = [];

const cellLabel = (i: number, cell: PlayerCell): string => {
  const where = `row ${Math.floor(i / size.value) + 1} column ${(i % size.value) + 1}`;
  if (cell.kind === 'given') return `${where}, given`;
  return `${where}, ${DIRS.map((d) => `${DIR_NAMES[d]} ${ARM_WORDS[cell.arms[d]!]}`).join(', ')}`;
};

const root = ref<HTMLElement | null>(null);
/** The one cell that is a tab stop. */
const focused = ref(0);

function moveFocus(from: number, dir: Dir): void {
  const n = size.value;
  const [dx, dy] = STEP[dir]!;
  const col = (((from % n) + dx) % n + n) % n;
  const row = ((Math.floor(from / n) + dy) % n + n) % n;
  focused.value = row * n + col;
  root.value?.querySelector<HTMLElement>(`[data-gridcell="${focused.value}"]`)?.focus();
}

function onKeydown(e: KeyboardEvent, i: number): void {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const dir = ARROW_DIR[e.key];
  if (dir !== undefined) {
    e.preventDefault();
    if (e.shiftKey) props.game.cycleArm(i, dir);
    else moveFocus(i, dir);
  } else if (e.key === 'Backspace' || e.key === 'Delete') {
    e.preventDefault();
    props.game.clearCell(i);
  }
}
</script>

<template>
  <BoardFrame data-board>
    <svg ref="root" :viewBox="viewBox" class="svg" role="grid" aria-label="Pipedoku board" :aria-keyshortcuts="SHORTCUTS">
      <defs>
        <pattern :id="stripeId" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill="var(--danger)" />
          <rect width="4" height="8" fill="#fff" />
        </pattern>
        <clipPath :id="clipId">
          <rect :x="-STRIP" :y="-STRIP" :width="span + 2 * STRIP" :height="span + 2 * STRIP" />
        </clipPath>
      </defs>
      <rect :x="-STRIP" :y="-STRIP" :width="span + 2 * STRIP" :height="span + 2 * STRIP" class="strip" />
      <g data-wrap :clip-path="`url(#${clipId})`" opacity="0.4" pointer-events="none" aria-hidden="true">
        <use v-for="c in wrapCopies" :key="c.key" :href="`#${cellId(c.i)}`" :x="c.x" :y="c.y" />
      </g>
      <g data-art>
        <CellView
          v-for="(cell, i) in game.board"
          :id="cellId(i)"
          :key="i"
          :transform="origin(i)"
          :index="i"
          :cell="cell"
          :mismatches="marks.mismatches.get(i) ?? none"
          :flags="marks.flags.get(i) ?? noFlags"
          :stripe="stripeId"
        />
      </g>
      <rect x="0" y="0" :width="span" :height="span" class="edge" pointer-events="none" />
      <g class="hits" role="presentation">
        <g v-for="row in size" :key="row" role="row">
          <g
            v-for="col in size"
            :key="col"
            :data-gridcell="(row - 1) * size + col - 1"
            :transform="origin((row - 1) * size + col - 1)"
            role="gridcell"
            :aria-label="cellLabel((row - 1) * size + col - 1, game.board[(row - 1) * size + col - 1]!)"
            :tabindex="focused === (row - 1) * size + col - 1 ? 0 : -1"
            class="cell"
            @focus="focused = (row - 1) * size + col - 1"
            @keydown="onKeydown($event, (row - 1) * size + col - 1)"
          >
            <template v-if="game.board[(row - 1) * size + col - 1]!.kind === 'arms'">
              <polygon
                v-for="d in DIRS"
                :key="d"
                :points="ZONES[d]"
                data-hit
                :data-cell="(row - 1) * size + col - 1"
                :data-dir="d"
                aria-hidden="true"
                class="hit"
                @click="game.cycleArm((row - 1) * size + col - 1, d)"
              />
            </template>
            <g data-focus-ring class="ring" pointer-events="none">
              <rect x="4" y="4" width="92" height="92" rx="10" class="ring-back" />
              <rect x="4" y="4" width="92" height="92" rx="10" class="ring-front" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  </BoardFrame>
</template>

<style scoped>
.svg {
  display: block;
  width: 100%;
  height: auto;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}
.strip {
  fill: var(--strip-bg);
}
.edge {
  fill: none;
  stroke: var(--ink);
  stroke-width: 5;
}
.cell {
  outline: none;
}
.ring {
  opacity: 0;
}
.cell:focus-visible .ring {
  opacity: 1;
}
.ring-back,
.ring-front {
  fill: none;
}
.ring-back {
  stroke: var(--ink);
  stroke-width: 9;
}
.ring-front {
  stroke: #fff;
  stroke-width: 4;
}
.hit {
  fill: transparent;
  cursor: pointer;
  outline: none;
}
.hit:active {
  fill: color-mix(in srgb, var(--ink) 22%, transparent);
}
@media (hover: hover) {
  .hit:hover {
    fill: color-mix(in srgb, var(--accent) 38%, transparent);
  }
  .hit:hover:active {
    fill: color-mix(in srgb, var(--ink) 22%, transparent);
  }
}
</style>
