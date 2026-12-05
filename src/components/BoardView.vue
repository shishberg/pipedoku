<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import type { Game } from '../game/game';
import { DIRS, type Dir, type Tile } from '../engine/tiles';
import type { ArmQuad } from '../engine/board';
import BoardFrame from './BoardFrame.vue';
import CellFlagFrame from './CellFlagFrame.vue';
import CellView, { type CellFlag } from './CellView.vue';
import HatchPattern from './HatchPattern.vue';
import TileMenu from './TileMenu.vue';
import WallPreview from './WallPreview.vue';
import type { WinView } from '../game/water';
import { CELL, cellOrigin, cellTransform, wrapCopies } from './boardGeometry';
import { keyShortcuts, onCellKeydown } from './cellKeys';
import { useGridFocus } from './gridFocus';
import type { Placing } from './placement';
import { cancelActiveGestures, isSecondary } from './pointerGesture';

const props = withDefaults(
  defineProps<{
    game: Game;
    /** The hotbar's tile order: key 1 places the first, key 0 the tenth. */
    tiles: readonly Tile[];
    /** The tile being placed, and the cell a drag of it is over. While a tile is armed and nothing drags, the cell under the mouse stands in. */
    placing?: Placing | null;
    /** Set while the board is solved: draws the water, and the win animation when it says to. */
    win?: WinView | null;
  }>(),
  { placing: null, win: null },
);
const emit = defineEmits<{ press: [event: PointerEvent, cell: number] }>();

/** Depth of the wrap strip, a third of a cell. */
const STRIP = 34;
const DIR_NAMES = ['north', 'east', 'south', 'west'];
const ARM_WORDS = { ghost: 'undecided', pipe: 'pipe', none: 'empty' };
/** Triangles from the cell centre to each edge, in N, E, S, W order. */
const ZONES = ['0,0 100,0 50,50', '100,0 100,100 50,50', '100,100 0,100 50,50', '0,100 0,0 50,50'];

const uid = useId();
const clipId = `${uid}-clip`;
const hatchId = `${uid}-hatch`;
const cellId = (i: number): string => `${uid}-cell${i}`;

const size = computed(() => props.game.puzzle.size);
const span = computed(() => size.value * CELL);
const gridBox = computed(() => `0 0 ${span.value} ${span.value}`);
const total = computed(() => span.value + 2 * STRIP);
/** Where the cells sit inside the strip-padded picture: the hit layer's box, in percent of the picture. */
const hitBox = computed(() => {
  const edge = `${(STRIP / total.value) * 100}%`;
  const side = `${(span.value / total.value) * 100}%`;
  return { left: edge, top: edge, width: side, height: side };
});
const viewBox = computed(() => `${-STRIP} ${-STRIP} ${total.value} ${total.value}`);
const wrap = computed(() => wrapCopies(size.value));

const flagsByCell = computed(() => {
  const flags = new Map<number, CellFlag[]>();
  const add = (cell: number, flag: CellFlag): void => void flags.set(cell, [...(flags.get(cell) ?? []), flag]);
  for (const v of props.game.validation.violations) {
    if (v.type === 'duplicate') for (const c of v.cells) add(c, 'duplicate');
    else add(v.cell, 'not-allowed');
  }
  return flags;
});

const noFlags: readonly CellFlag[] = [];
const cellLabel = (cell: number, arms: ArmQuad): string => {
  const where = `row ${Math.floor(cell / size.value) + 1} column ${(cell % size.value) + 1}`;
  if (props.game.isGiven(cell)) return `${where}, given`;
  return `${where}, ${DIRS.map((d) => `${DIR_NAMES[d]} ${ARM_WORDS[arms[d]]}`).join(', ')}`;
};
interface BoardCell {
  i: number;
  transform: string;
  given: boolean;
  label: string;
  /** A cell whose walls did not change keeps its previous array, so its CellView sees identical props. */
  arms: ArmQuad;
  tile: Tile | null;
  flags: readonly CellFlag[];
}
/** What the template draws for each cell. It does not depend on the pointer, so moving the mouse over the board leaves it alone. */
const cells = computed<BoardCell[]>((prev) =>
  Array.from({ length: size.value * size.value }, (_, i) => {
    const now = props.game.arms(i);
    const old = prev?.[i]?.arms;
    const arms = old !== undefined && old.every((w, d) => w === now[d]) ? old : now;
    return {
      i,
      transform: cellTransform(i, size.value),
      given: props.game.isGiven(i),
      label: cellLabel(i, arms),
      arms,
      tile: props.game.tiles[i] ?? null,
      flags: flagsByCell.value.get(i) ?? noFlags,
    };
  }),
);
const rows = computed(() => Array.from({ length: size.value }, (_, r) => cells.value.slice(r * size.value, (r + 1) * size.value)));
/** Cells with a violation, each with the cell's top-left corner, for the flag layer. */
const flaggedCells = computed(() => [...flagsByCell.value].map(([cell, flags]) => ({ cell, flags, ...cellOrigin(cell, size.value) })));
/** The wrap strip's copies of the flagged cells, at their wrapped positions. */
const flaggedCopies = computed(() =>
  wrap.value.flatMap((c) => {
    const f = flaggedCells.value.find((e) => e.cell === c.cell);
    return f ? [{ key: c.key, cell: f.cell, flags: f.flags, x: f.x + c.x, y: f.y + c.y }] : [];
  }),
);

/** What the mouse is over: the cell and side it entered from, and whether its button is down. Touch and pen leave it null. */
const pointer = ref<{ cell: number; dir: Dir; pressed: boolean } | null>(null);
/** The cell the tile menu is for, and the cell's element, which it hangs from. */
const menu = ref<{ cell: number; anchor: HTMLElement } | null>(null);
/** The hit zones go away when the board locks, and a reset or a new puzzle must not bring a stale hover back. */
watch(
  () => [props.game, props.game.locked],
  () => {
    pointer.value = null;
    menu.value = null;
  },
);
/** The wall under the mouse, unless a given fixes it. */
const hoverWall = computed(() => (pointer.value && !props.game.isFixed(pointer.value.cell, pointer.value.dir) ? pointer.value : null));
const showWallPreview = computed(() => hoverWall.value !== null && menu.value === null && !props.game.locked && props.placing === null);
/** True while the mouse button is down on the hovered wall: the preview answers the press. */
const pressed = computed(() => pointer.value?.pressed ?? false);
/** The cell to mark as a drop target: the one a drag is over, or the one the mouse is over while a tile is armed. */
const dropCell = computed(() => (props.placing === null ? null : props.placing.drag ? props.placing.drag.cell : (pointer.value?.cell ?? null)));
const dropTarget = computed(() => (dropCell.value === null ? null : { cell: dropCell.value, blocked: !props.game.canPlace(dropCell.value, props.placing!.tile) }));

function enter(e: PointerEvent, cell: number, dir: Dir): void {
  pointer.value = e.pointerType === 'mouse' ? { cell, dir, pressed: false } : null;
}
function leave(): void {
  pointer.value = null;
}
function release(): void {
  if (pointer.value?.pressed) pointer.value = { ...pointer.value, pressed: false };
}
function press(e: PointerEvent, cell: number, dir: Dir): void {
  const mouse = e.pointerType === 'mouse';
  if (mouse && isSecondary(e)) return;
  if (mouse && !props.game.isFixed(cell, dir) && pointer.value) {
    pointer.value = { ...pointer.value, pressed: true };
    // A drag can end somewhere that never sees the zone's own pointerup.
    window.addEventListener('pointerup', release, { once: true });
    window.addEventListener('pointercancel', release, { once: true });
  }
  emit('press', e, cell);
}
function tap(e: MouseEvent, cell: number, dir: Dir): void {
  if (isSecondary(e)) return;
  if (props.placing === null) props.game.cycleWall(cell, dir);
  else props.game.placeTile(cell, props.placing.tile);
}
function openMenu(e: MouseEvent, cell: number): void {
  if (props.game.locked || props.game.isGiven(cell)) return;
  e.preventDefault();
  cancelActiveGestures();
  release();
  menu.value = { cell, anchor: e.currentTarget as HTMLElement };
}

const root = ref<HTMLElement | null>(null);
const { focused, moveFocus } = useGridFocus(root, () => props.game.puzzle);
</script>

<template>
  <BoardFrame data-board>
    <div class="stack">
      <svg :viewBox="viewBox" class="art" aria-hidden="true">
        <defs>
          <clipPath :id="clipId">
            <rect :x="-STRIP" :y="-STRIP" :width="total" :height="total" />
          </clipPath>
          <HatchPattern :id="hatchId" />
        </defs>
        <rect :x="-STRIP" :y="-STRIP" :width="total" :height="total" class="strip" />
        <g data-wrap :clip-path="`url(#${clipId})`" opacity="0.4" pointer-events="none" aria-hidden="true">
          <use v-for="c in wrap" :key="c.key" :href="`#${cellId(c.cell)}`" :x="c.x" :y="c.y" />
          <g v-for="c in flaggedCopies" :key="c.key" :data-flag-cell="c.cell" :transform="`translate(${c.x} ${c.y})`">
            <CellFlagFrame v-for="f in c.flags" :key="f" :kind="f" />
          </g>
        </g>
        <g data-art>
          <CellView
            v-for="c in cells"
            :id="cellId(c.i)"
            :key="c.i"
            :transform="c.transform"
            :index="c.i"
            :size="size"
            :hatch="hatchId"
            :arms="c.arms"
            :tile="c.tile"
            :given="c.given"
            :flags="c.flags"
            :win="win?.cells[c.i]"
          />
        </g>
        <g data-flags pointer-events="none">
          <g v-for="c in flaggedCells" :key="c.cell" :data-flag-cell="c.cell" :transform="`translate(${c.x} ${c.y})`">
            <CellFlagFrame v-for="f in c.flags" :key="f" :kind="f" />
          </g>
        </g>
        <WallPreview v-if="showWallPreview" :game="game" :wall="hoverWall!" :pressed="pressed" :clip="clipId" />
        <rect
          v-if="dropTarget"
          data-drop-target
          :data-blocked="dropTarget.blocked || undefined"
          :transform="cellTransform(dropTarget.cell, size)"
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
        :class="{ armed: placing !== null }"
        :style="hitBox"
        role="grid"
        aria-label="Pipedoku board"
        :aria-keyshortcuts="keyShortcuts(tiles.length)"
      >
        <g class="hits" role="presentation">
          <g v-for="(row, r) in rows" :key="r" role="row">
            <g
              v-for="c in row"
              :key="c.i"
              :data-gridcell="c.i"
              :transform="c.transform"
              role="gridcell"
              :aria-label="c.label"
              :tabindex="focused === c.i ? 0 : -1"
              class="cell"
              @focus="focused = c.i"
              @keydown="onCellKeydown($event, c.i, game, tiles, moveFocus)"
              @contextmenu="openMenu($event, c.i)"
            >
              <template v-if="!game.locked && !c.given">
                <polygon
                  v-for="d in DIRS"
                  :key="d"
                  :points="ZONES[d]"
                  data-hit
                  :data-cell="c.i"
                  :data-dir="d"
                  aria-hidden="true"
                  class="hit"
                  :class="{ fixed: game.isFixed(c.i, d) }"
                  @pointerdown="press($event, c.i, d)"
                  @pointerup="release"
                  @pointercancel="release"
                  @pointerenter="enter($event, c.i, d)"
                  @pointerleave="leave"
                  @click="tap($event, c.i, d)"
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
      <TileMenu v-if="menu" :key="menu.cell" v-bind="menu" :game="game" :tiles="tiles" @close="menu = null" />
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
</style>
