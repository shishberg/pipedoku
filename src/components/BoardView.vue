<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import type { Game } from '../game/game';
import { getModel } from '../engine/model';
import { DIRS, type Dir, type Tile } from '../engine/tiles';
import type { PlayerCell } from '../engine/validate';
import BoardFrame from './BoardFrame.vue';
import CellView, { type CellFlag, type CellWin } from './CellView.vue';
import type { WinView } from '../game/water';
import { CELL } from './placement';

const props = withDefaults(
  defineProps<{
    game: Game;
    /** The hotbar's tile order: key 1 places the first. */
    tiles: readonly Tile[];
    armed?: Tile | null;
    hover?: number | null;
    /** Set while the board is solved: draws the water, and the win animation when it says to. */
    win?: WinView | null;
  }>(),
  { armed: null, hover: null, win: null },
);
const emit = defineEmits<{ press: [event: PointerEvent, cell: number] }>();

/** Depth of the wrap strip, a third of a cell. */
const STRIP = 34;
const DIR_NAMES = ['north', 'east', 'south', 'west'];
const ARM_WORDS = { ghost: 'undecided', pipe: 'pipe', none: 'empty' };
/** Triangles from the cell centre to each edge, in N, E, S, W order. */
const ZONES = ['0,0 100,0 50,50', '100,0 100,100 50,50', '100,100 0,100 50,50', '0,100 0,0 50,50'];
const ARROW_DIR: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
const SHORTCUTS = 'ArrowUp ArrowRight ArrowDown ArrowLeft Shift+ArrowUp Shift+ArrowRight Shift+ArrowDown Shift+ArrowLeft Backspace Delete 1 2 3 4 5 6 7 8 9';

const uid = useId();
const stripeId = `${uid}-stripe`;
const clipId = `${uid}-clip`;
const cellId = (i: number): string => `${uid}-cell${i}`;

const size = computed(() => props.game.puzzle.size);
const span = computed(() => size.value * CELL);
const gridBox = computed(() => `0 0 ${span.value} ${span.value}`);
/** Where the cells sit inside the strip-padded picture: the hit layer's box, in percent of the picture. */
const hitBox = computed(() => {
  const total = span.value + 2 * STRIP;
  const edge = `${(STRIP / total) * 100}%`;
  const side = `${(span.value / total) * 100}%`;
  return { left: edge, top: edge, width: side, height: side };
});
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
const cellWins = computed<(CellWin | null)[]>(() => {
  const w = props.win;
  const n = size.value;
  return props.game.board.map((_, i) => {
    if (!w) return null;
    const t = w.timeline;
    const motion = w.animate && !t.reduced;
    return {
      animate: w.animate,
      step: motion ? t.step : 0,
      delay: motion ? Math.max(w.wave.dist[i]!, 0) * t.step : 0,
      entry: w.wave.entry[i] ?? null,
      ripple: w.ripples[i] ?? null,
      bounce: motion ? { delay: t.bounceStart + ((i % n) + Math.floor(i / n)) * t.stagger, duration: t.bounceDuration } : null,
    };
  });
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
  focused.value = getModel(size.value, props.game.puzzle.tiles).neighbour[from * 4 + dir]!;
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
  } else if (/^[1-9]$/.test(e.key)) {
    const tile = props.tiles[Number(e.key) - 1];
    if (tile !== undefined) {
      e.preventDefault();
      props.game.placeTile(i, tile);
    }
  }
}

function tap(cell: number, dir: Dir): void {
  if (props.armed === null) props.game.cycleArm(cell, dir);
  else props.game.placeTile(cell, props.armed);
}
</script>

<template>
  <BoardFrame data-board>
    <div class="stack">
      <svg :viewBox="viewBox" class="art" aria-hidden="true">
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
            :win="cellWins[i]"
          />
        </g>
        <rect x="0" y="0" :width="span" :height="span" class="edge" pointer-events="none" />
        <rect v-if="hover !== null" data-drop-target :transform="origin(hover)" x="3" y="3" width="94" height="94" rx="10" class="drop" pointer-events="none" />
      </svg>
      <svg
        ref="root"
        :viewBox="gridBox"
        class="grid"
        :style="hitBox"
        role="grid"
        aria-label="Pipedoku board"
        :aria-keyshortcuts="SHORTCUTS"
      >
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
              <template v-if="!game.locked && game.board[(row - 1) * size + col - 1]!.kind === 'arms'">
                <polygon
                  v-for="d in DIRS"
                  :key="d"
                  :points="ZONES[d]"
                  data-hit
                  :data-cell="(row - 1) * size + col - 1"
                  :data-dir="d"
                  aria-hidden="true"
                  class="hit"
                  @pointerdown="emit('press', $event, (row - 1) * size + col - 1)"
                  @click="tap((row - 1) * size + col - 1, d)"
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
    </div>
  </BoardFrame>
</template>

<style scoped>
.stack {
  position: relative;
}
.art,
.grid {
  display: block;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}
.art {
  width: 100%;
  height: auto;
  touch-action: manipulation;
}
/* The hit layer is its own outermost svg because browsers apply touch-action to it, not to shapes inside it. */
.grid {
  position: absolute;
  touch-action: none;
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
.drop {
  fill: color-mix(in srgb, var(--accent) 45%, transparent);
  stroke: var(--ink);
  stroke-width: 6;
  stroke-dasharray: 12 8;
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
