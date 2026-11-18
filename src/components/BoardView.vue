<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import type { Game } from '../game/game';
import { getModel } from '../engine/model';
import { DIRS, opposite, type Dir, type Tile } from '../engine/tiles';
import { cellArms, fixedWalls, NEXT_WALL, wallIndex, type ArmQuad } from '../engine/board';
import BoardFrame from './BoardFrame.vue';
import CellFlagFrame from './CellFlagFrame.vue';
import CellView, { type CellFlag, type CellWin } from './CellView.vue';
import HatchPattern from './HatchPattern.vue';
import type { WinView } from '../game/water';
import { CELL, cellOrigin } from './placement';
import { wallMark } from './sketch';
import { turn } from './turn';

const props = withDefaults(
  defineProps<{
    game: Game;
    /** The hotbar's tile order: key 1 places the first, key 0 the tenth. */
    tiles: readonly Tile[];
    armed?: Tile | null;
    hover?: number | null;
    /** True while a drop on the hovered cell would be rejected. */
    blocked?: boolean;
    /** Set while the board is solved: draws the water, and the win animation when it says to. */
    win?: WinView | null;
  }>(),
  { armed: null, hover: null, blocked: false, win: null },
);
const emit = defineEmits<{ press: [event: PointerEvent, cell: number] }>();

/** Depth of the wrap strip, a third of a cell. */
const STRIP = 34;
const DIR_NAMES = ['north', 'east', 'south', 'west'];
const ARM_WORDS = { ghost: 'undecided', pipe: 'pipe', none: 'empty' };
/** Triangles from the cell centre to each edge, in N, E, S, W order. */
const ZONES = ['0,0 100,0 50,50', '100,0 100,100 50,50', '100,100 0,100 50,50', '0,100 0,0 50,50'];
const ARROW_DIR: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
const SHORTCUTS = 'ArrowUp ArrowRight ArrowDown ArrowLeft Shift+ArrowUp Shift+ArrowRight Shift+ArrowDown Shift+ArrowLeft Backspace Delete';
/** The digit keys that place a tile: 1 to 9, then 0 for the tenth. */
const digitKeys = (n: number): string[] => Array.from({ length: Math.min(n, 10) }, (_, i) => String((i + 1) % 10));

const uid = useId();
const clipId = `${uid}-clip`;
const hatchId = `${uid}-hatch`;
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
const origin = (i: number): string => {
  const o = cellOrigin(i, size.value);
  return `translate(${o.x} ${o.y})`;
};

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

const model = computed(() => getModel(size.value, props.game.puzzle.tiles));
const fixed = computed(() => fixedWalls(props.game.puzzle));
const isGiven = (cell: number): boolean => props.game.puzzle.givens[cell] !== null;
/** Each cell's four walls. A cell whose walls did not change keeps its previous array, so its CellView sees identical props. */
const armsByCell = computed<ArmQuad[]>((prev) =>
  Array.from({ length: size.value * size.value }, (_, cell) => {
    const arms = cellArms(model.value, props.game.board, cell);
    const old = prev?.[cell];
    return old !== undefined && old.every((w, d) => w === arms[d]) ? old : arms;
  }),
);

const flagsByCell = computed(() => {
  const flags = new Map<number, CellFlag[]>();
  const add = (cell: number, flag: CellFlag): void => void flags.set(cell, [...(flags.get(cell) ?? []), flag]);
  for (const v of props.game.validation.violations) {
    if (v.type === 'duplicate') for (const c of v.cells) add(c, 'duplicate');
    else add(v.cell, 'not-allowed');
  }
  return flags;
});

/** The wall under the mouse, as the cell and side it was entered from. */
const hoverWall = ref<{ cell: number; dir: Dir } | null>(null);
/** True while the mouse button is down on the hovered wall: the preview answers the press. */
const pressed = ref(false);
/** The cell under the mouse while a hotbar tile is armed: tapping it would place the tile. */
const hoverCell = ref<number | null>(null);
/** The hit zones go away when the board locks, and a reset or a new puzzle must not bring a stale hover back. */
watch(
  () => [props.game, props.game.locked],
  () => {
    hoverWall.value = null;
    hoverCell.value = null;
    pressed.value = false;
  },
);
/** The cell to mark as a drop target: the one a hotbar drag is over, or the one the mouse is over while a tile is armed. */
const dropTarget = computed(() => {
  if (props.hover !== null) return { cell: props.hover, blocked: props.blocked };
  if (props.armed === null || hoverCell.value === null) return null;
  return { cell: hoverCell.value, blocked: !props.game.canPlace(hoverCell.value, props.armed) };
});
/** The two arms that make up the hovered wall: this side of the cell and the neighbour's facing side. A click on the wall changes both. */
const wallZones = computed(() => {
  const w = hoverWall.value;
  if (w === null || props.game.locked || props.hover !== null || props.armed !== null) return null;
  const other = model.value.neighbour[w.cell * 4 + w.dir]!;
  const next = NEXT_WALL[armsByCell.value[w.cell]![w.dir]];
  return [
    { cell: w.cell, dir: w.dir },
    { cell: other, dir: opposite(w.dir) },
  ].map((z) => ({ ...z, next, mark: wallMark(z.dir, cellOrigin(z.cell, size.value), span.value) }));
});
/** The wall is drawn at every wrapped offset, so the part that falls in the strip shows too. */
const wallOffsets = computed(() => {
  const out: { x: number; y: number }[] = [];
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) out.push({ x: dx * span.value, y: dy * span.value });
  return out;
});
const isFixed = (cell: number, dir: Dir): boolean => fixed.value[wallIndex(model.value, cell, dir)] !== null;
function enter(e: PointerEvent, cell: number, dir: Dir): void {
  const mouse = e.pointerType === 'mouse';
  hoverWall.value = mouse && !isFixed(cell, dir) ? { cell, dir } : null;
  hoverCell.value = mouse ? cell : null;
  pressed.value = false;
}
function leave(): void {
  hoverWall.value = null;
  hoverCell.value = null;
  pressed.value = false;
}
function leavePress(): void {
  pressed.value = false;
}
function press(e: PointerEvent, cell: number, dir: Dir): void {
  pressed.value = e.pointerType === 'mouse' && !isFixed(cell, dir);
  if (pressed.value) {
    // A drag can end somewhere that never sees the zone's own pointerup.
    window.addEventListener('pointerup', leavePress, { once: true });
    window.addEventListener('pointercancel', leavePress, { once: true });
  }
  emit('press', e, cell);
}
const cellWins = computed<(CellWin | null)[]>(() => {
  const w = props.win;
  const n = size.value;
  return Array.from({ length: n * n }, (_, i) => {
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
const noFlags: readonly CellFlag[] = [];
/** Cells with a violation, each with the cell's top-left corner, for the flag layer. */
const flaggedCells = computed(() =>
  [...flagsByCell.value].map(([cell, flags]) => ({ cell, flags, x: (cell % size.value) * CELL, y: Math.floor(cell / size.value) * CELL })),
);
/** The wrap strip's copies of the flagged cells, at their wrapped positions. */
const flaggedCopies = computed(() =>
  wrapCopies.value.flatMap((c) => {
    const f = flaggedCells.value.find((e) => e.cell === c.i);
    return f ? [{ key: c.key, cell: f.cell, flags: f.flags, x: f.x + c.x, y: f.y + c.y }] : [];
  }),
);

const cellLabel = (i: number): string => {
  const where = `row ${Math.floor(i / size.value) + 1} column ${(i % size.value) + 1}`;
  if (isGiven(i)) return `${where}, given`;
  const arms = armsByCell.value[i]!;
  return `${where}, ${DIRS.map((d) => `${DIR_NAMES[d]} ${ARM_WORDS[arms[d]]}`).join(', ')}`;
};

const root = ref<HTMLElement | null>(null);
/** The one cell that is a tab stop. */
const focused = ref(0);

function moveFocus(from: number, dir: Dir): void {
  focused.value = model.value.neighbour[from * 4 + dir]!;
  root.value?.querySelector<HTMLElement>(`[data-gridcell="${focused.value}"]`)?.focus();
}

function onKeydown(e: KeyboardEvent, i: number): void {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const dir = ARROW_DIR[e.key];
  if (dir !== undefined) {
    e.preventDefault();
    if (e.shiftKey) props.game.cycleWall(i, dir);
    else moveFocus(i, dir);
  } else if (e.key === 'Backspace' || e.key === 'Delete') {
    e.preventDefault();
    props.game.clearCell(i);
  } else if (/^[0-9]$/.test(e.key)) {
    const tile = props.tiles[(Number(e.key) + 9) % 10];
    if (tile !== undefined) {
      e.preventDefault();
      props.game.placeTile(i, tile);
    }
  }
}

function tap(cell: number, dir: Dir): void {
  if (props.armed === null) props.game.cycleWall(cell, dir);
  else props.game.placeTile(cell, props.armed);
}
</script>

<template>
  <BoardFrame data-board>
    <div class="stack">
      <svg :viewBox="viewBox" class="art" aria-hidden="true">
        <defs>
          <clipPath :id="clipId">
            <rect :x="-STRIP" :y="-STRIP" :width="span + 2 * STRIP" :height="span + 2 * STRIP" />
          </clipPath>
          <HatchPattern :id="hatchId" />
        </defs>
        <rect :x="-STRIP" :y="-STRIP" :width="span + 2 * STRIP" :height="span + 2 * STRIP" class="strip" />
        <g data-wrap :clip-path="`url(#${clipId})`" opacity="0.4" pointer-events="none" aria-hidden="true">
          <use v-for="c in wrapCopies" :key="c.key" :href="`#${cellId(c.i)}`" :x="c.x" :y="c.y" />
          <g v-for="c in flaggedCopies" :key="c.key" :data-flag-cell="c.cell" :transform="`translate(${c.x} ${c.y})`">
            <CellFlagFrame v-for="f in c.flags" :key="f" :kind="f" />
          </g>
        </g>
        <g data-art>
          <CellView
            v-for="i in size * size"
            :id="cellId(i - 1)"
            :key="i"
            :transform="origin(i - 1)"
            :index="i - 1"
            :size="size"
            :hatch="hatchId"
            :arms="armsByCell[i - 1]!"
            :tile="game.tiles[i - 1] ?? null"
            :given="isGiven(i - 1)"
            :flags="flagsByCell.get(i - 1) ?? noFlags"
            :win="cellWins[i - 1]"
          />
        </g>
        <g data-flags pointer-events="none">
          <g v-for="c in flaggedCells" :key="c.cell" :data-flag-cell="c.cell" :transform="`translate(${c.x} ${c.y})`">
            <CellFlagFrame v-for="f in c.flags" :key="f" :kind="f" />
          </g>
        </g>
        <g v-if="wallZones" data-wall-hover :data-pressed="pressed || undefined" :clip-path="`url(#${clipId})`" pointer-events="none">
          <g v-for="o in wallOffsets" :key="`${o.x}:${o.y}`" :transform="`translate(${o.x} ${o.y})`">
            <g v-if="wallZones[0]!.next === 'pipe'" class="fills">
              <rect v-for="z in wallZones" :key="z.cell" :transform="`${origin(z.cell)} ${turn(z.dir)}`" x="32" y="-0.8" width="36" height="50.8" />
            </g>
            <g
              v-for="z in wallZones"
              :key="z.cell"
              :data-wall-half="z.cell"
              :data-dir="z.dir"
              :data-next="z.next"
              :transform="`${origin(z.cell)} ${z.next === 'none' ? '' : turn(z.dir)}`"
              class="next"
            >
              <path v-if="z.next === 'pipe'" d="M32 -0.8V50M68 -0.8V50" class="side" />
              <path v-else-if="z.next === 'none'" :d="z.mark" class="mark" />
              <path v-else d="M32 0V32M68 0V32" class="dash" />
            </g>
          </g>
        </g>
        <rect
          v-if="dropTarget"
          data-drop-target
          :data-blocked="dropTarget.blocked || undefined"
          :transform="origin(dropTarget.cell)"
          x="3"
          y="3"
          width="94"
          height="94"
          rx="10"
          class="drop"
          :class="{ blocked: dropTarget.blocked }"
          pointer-events="none"
        />
      </svg>
      <svg
        ref="root"
        :viewBox="gridBox"
        class="grid"
        :class="{ armed: armed !== null }"
        :style="hitBox"
        role="grid"
        aria-label="Pipedoku board"
        :aria-keyshortcuts="[SHORTCUTS, ...digitKeys(tiles.length)].join(' ')"
      >
        <g class="hits" role="presentation">
          <g v-for="row in size" :key="row" role="row">
            <g
              v-for="col in size"
              :key="col"
              :data-gridcell="(row - 1) * size + col - 1"
              :transform="origin((row - 1) * size + col - 1)"
              role="gridcell"
              :aria-label="cellLabel((row - 1) * size + col - 1)"
              :tabindex="focused === (row - 1) * size + col - 1 ? 0 : -1"
              class="cell"
              @focus="focused = (row - 1) * size + col - 1"
              @keydown="onKeydown($event, (row - 1) * size + col - 1)"
            >
              <template v-if="!game.locked && !isGiven((row - 1) * size + col - 1)">
                <polygon
                  v-for="d in DIRS"
                  :key="d"
                  :points="ZONES[d]"
                  data-hit
                  :data-cell="(row - 1) * size + col - 1"
                  :data-dir="d"
                  aria-hidden="true"
                  class="hit"
                  :class="{ fixed: isFixed((row - 1) * size + col - 1, d) }"
                  @pointerdown="press($event, (row - 1) * size + col - 1, d)"
                  @pointerup="leavePress"
                  @pointercancel="leavePress"
                  @pointerenter="enter($event, (row - 1) * size + col - 1, d)"
                  @pointerleave="leave"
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
.cell {
  outline: none;
}
.drop {
  fill: color-mix(in srgb, var(--accent) 45%, transparent);
  stroke: var(--ink);
  stroke-width: 6;
  stroke-dasharray: 12 8;
}
.drop.blocked {
  fill: color-mix(in srgb, var(--danger) 45%, transparent);
  stroke-dasharray: none;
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
.hit.fixed {
  cursor: default;
}
.armed .hit.fixed {
  cursor: pointer;
}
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
