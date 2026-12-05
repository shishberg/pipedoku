import type { Layout } from '../ui/index.ts';
import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import type { Game } from '../game/game';
import type { Tile } from '../engine/tiles';
import { hotbarOrder, type HotbarShape } from '../engine/hotbarOrder';
import { pipeMask } from '../engine/board';
import { useHotbarGeometry } from './hotbarGeometry';
import { trackGesture } from './pointerGesture';

/** How far above a touch the dragged tile is drawn and aimed from, so a finger does not hide it. */
export const TOUCH_LIFT = 56;

/** The finished tile the board would place. `drag` holds the cell a drag of it is over, if any; it is null when the tile is only armed, and the board then aims with the mouse. */
export interface Placing {
  tile: Tile;
  drag: { cell: number | null } | null;
}

/** What follows the pointer: a finished tile, or the pencil sketch of a half-built cell with the cell it was picked up from (its wobble depends on where it sat). */
type Dragged = { kind: 'tile'; tile: Tile } | { kind: 'draft'; mask: number; from: number };

/** A dragged thing and where it is drawn: the pointer, lifted when a touch drags a hotbar slot. `size` matches a board cell. */
export type DragPreview = Dragged & { px: number; py: number; size: number };

/** The board cell under a viewport point, and whether the point is over the board at all. */
function boardAt(x: number, y: number): { onBoard: boolean; cell: number | null } {
  const el = document.elementFromPoint(x, y);
  const cell = el?.closest('[data-gridcell]');
  return {
    onBoard: el?.closest('[data-board]') != null,
    cell: cell ? Number((cell as HTMLElement).dataset.gridcell) : null,
  };
}

/**
 * The hotbar's shape for a layout. The two enums use the same words for opposite things: the layout 'row' puts the header beside
 * the content, which leaves the hotbar a column (or two), and every other layout puts the hotbar in a row under the board.
 */
const hotbarShape = (layout: Layout, columns: number): HotbarShape => (layout !== 'row' ? 'row' : columns === 2 ? 'two-columns' : 'column');

/**
 * Hotbar selection and drag-and-drop for one game. The pointer handling is shared by hotbar slots and board cells.
 * `board` is the element that holds the game's board, which a drag measures a cell from.
 */
export function usePlacement(game: Game, layout: Readonly<Ref<Layout>>, board: Readonly<Ref<Element | null>>) {
  /** The hotbar's columns (1 under the board, and in the side layout 1 or, when the window is too short for that, 2) and the custom properties that size it. */
  const hotbar = useHotbarGeometry(layout, computed(() => game.puzzle.tiles.length));
  /** The hotbar's tiles in the order on screen: neighbouring slots connect across the walls of its shape, and colours stay grouped. Keys 1 to 9 and 0 pick from this order. */
  const tiles = computed(() => hotbarOrder(game.puzzle.tiles, hotbarShape(layout.value, hotbar.value.columns)));
  const selected = ref<number | null>(null);
  const preview = shallowRef<DragPreview | null>(null);
  /** The hotbar tile being dragged, and the cell it is over. */
  const dragTile = ref<Tile | null>(null);
  const dragCell = ref<number | null>(null);
  const armed = computed<Tile | null>(() => (selected.value === null ? null : (tiles.value[selected.value] ?? null)));
  /** The tile the board would place: the one being dragged, else the armed one. */
  const placing = computed<Placing | null>(() =>
    dragTile.value !== null ? { tile: dragTile.value, drag: { cell: dragCell.value } } : armed.value !== null ? { tile: armed.value, drag: null } : null,
  );

  // Reordering the hotbar keeps the selection on the same tile, which has moved to another slot.
  watch(tiles, (now, before) => {
    if (selected.value === null) return;
    const i = now.indexOf(before[selected.value]!);
    selected.value = i < 0 ? null : i;
  });

  /** On-screen edge of a cell, measured from the board's hit grid. */
  function cellSize(): number {
    const width = board.value?.querySelector('[role="grid"]')?.getBoundingClientRect().width ?? 0;
    return width > 0 ? width / game.puzzle.size : 48;
  }

  /**
   * Follows a drag of `dragged`. `fromSlot` is the hotbar tile a drag of a slot carries, which is aimed from above a touch,
   * so the finger does not hide the tile it is placing, and marks the cell it is over as a drop target.
   */
  function track(e: PointerEvent, dragged: Dragged, fromSlot: Tile | null, drop: (cell: number | null, onBoard: boolean) => void): void {
    const lift = fromSlot !== null && e.pointerType !== 'mouse' ? TOUCH_LIFT : 0;
    let size = 48;
    const point = (x: number, y: number) => boardAt(x, y - lift);
    const stop = (): void => {
      preview.value = null;
      dragTile.value = null;
      dragCell.value = null;
    };
    trackGesture(e, {
      onStart: () => {
        size = cellSize();
        dragTile.value = fromSlot;
      },
      onMove: (x, y) => {
        preview.value = { ...dragged, px: x, py: y - lift, size };
        if (fromSlot !== null) dragCell.value = point(x, y).cell;
      },
      onEnd: (x, y) => {
        const { cell, onBoard } = point(x, y);
        stop();
        drop(cell, onBoard);
      },
      onCancel: stop,
    });
  }

  return {
    tiles,
    hotbar,
    selected,
    placing,
    preview,
    /** Tap on a slot: select it, or deselect it when it was already selected. */
    toggle: (i: number): void => void (selected.value = selected.value === i ? null : i),
    deselect: (): void => void (selected.value = null),
    /**
     * Pointer down on a slot: dragging it onto a cell places that tile there, unless the rules refuse it.
     * A drag released anywhere else selects the slot, as a tap would, because the pointer may drift past the drag threshold during a tap.
     */
    pressSlot(e: PointerEvent, i: number): void {
      const tile = tiles.value[i];
      if (tile === undefined || game.locked) return;
      track(e, { kind: 'tile', tile }, tile, (cell) => {
        if (cell !== null) game.placeTile(cell, tile);
        else selected.value = tiles.value.indexOf(tile);
      });
    },
    /** Pointer down on a board cell: dragging an open cell off the board clears it. */
    pressCell(e: PointerEvent, cell: number): void {
      if (!game.canClear(cell)) return;
      const tile = game.tiles[cell] ?? null;
      const dragged: Dragged = tile === null ? { kind: 'draft', mask: pipeMask(game.arms(cell)), from: cell } : { kind: 'tile', tile };
      track(e, dragged, null, (_, onBoard) => {
        if (!onBoard) game.clearCell(cell);
      });
    },
  };
}
