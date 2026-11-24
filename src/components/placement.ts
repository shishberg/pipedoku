import { computed, ref, shallowRef } from 'vue';
import type { Game } from '../game/game';
import type { Puzzle } from '../engine/generator';
import { DIRS, tileClass, type Tile, type TileClass } from '../engine/tiles';
import { cellArms, fixedWalls, modelOf, wallIndex } from '../engine/board';
import { trackGesture } from './pointerGesture';

/** How far above a touch the dragged tile is drawn and aimed from, so a finger does not hide it. */
export const TOUCH_LIFT = 56;

/** Edge length of a board cell in the board's SVG units. */
export const CELL = 100;

/** The top-left corner of a cell on a board `size` cells wide, in board units. */
export const cellOrigin = (cell: number, size: number): { x: number; y: number } => ({
  x: (cell % size) * CELL,
  y: Math.floor(cell / size) * CELL,
});

const CLASS_ORDER: readonly TileClass[] = ['empty', 'cross', 'stub', 'straight', 'L', 'T'];

/** The hotbar's tiles: grouped by class, rotations together. Keys 1 to 9 and 0 pick from this order. */
export function hotbarTiles(puzzle: Puzzle): Tile[] {
  return [...puzzle.tiles].sort((a, b) => CLASS_ORDER.indexOf(tileClass(a)) - CLASS_ORDER.indexOf(tileClass(b)) || a - b);
}

export interface DragPreview {
  tile: Tile;
  /** A half-built cell is drawn as its pencil sketch; this is the cell it was picked up from, which the sketch's wobble depends on. */
  draftFrom: number | null;
  /** Pointer position in viewport pixels. */
  x: number;
  y: number;
  /** Where the preview is drawn: the pointer, lifted when a touch drags a hotbar slot. */
  px: number;
  py: number;
  /** Edge length of the preview, matching a board cell. */
  size: number;
}

/** The board cell under a viewport point, and whether the point is over the board at all. */
function boardAt(x: number, y: number): { onBoard: boolean; cell: number | null } {
  const el = document.elementFromPoint(x, y);
  const cell = el?.closest('[data-gridcell]');
  return {
    onBoard: el?.closest('[data-board]') != null,
    cell: cell ? Number((cell as HTMLElement).dataset.gridcell) : null,
  };
}

/** Hotbar selection and drag-and-drop for one game. The pointer handling is shared by hotbar slots and board cells. */
export function usePlacement(game: Game) {
  const tiles = hotbarTiles(game.puzzle);
  const selected = ref<number | null>(null);
  const preview = shallowRef<DragPreview | null>(null);
  /** The cell a hotbar drag would drop on. */
  const hover = ref<number | null>(null);
  /** True while that drop would be rejected, so the board shows it as blocked. */
  const blocked = ref(false);
  const armed = computed<Tile | null>(() => (selected.value === null ? null : (tiles[selected.value] ?? null)));

  /** On-screen edge of a cell, measured from the whole board. */
  function cellSize(): number {
    const svg = document.querySelector('[data-board] [data-art]')?.closest('svg');
    const span = Number(svg?.getAttribute('viewBox')?.split(/\s+/)[2]);
    return svg && span > 0 ? (svg.getBoundingClientRect().width * CELL) / span : 48;
  }

  /** `lifted` aims a touch from above the finger, so the finger does not hide the tile it is placing. */
  function track(e: PointerEvent, tile: Tile, draftFrom: number | null, lifted: boolean, highlight: boolean, drop: (cell: number | null, onBoard: boolean) => void): void {
    const lift = lifted && e.pointerType !== 'mouse' ? TOUCH_LIFT : 0;
    let size = 48;
    const point = (x: number, y: number) => boardAt(x, y - lift);
    trackGesture(e, {
      onStart: () => (size = cellSize()),
      onMove: (x, y) => {
        preview.value = { tile, draftFrom, x, y, px: x, py: y - lift, size };
        const { cell } = point(x, y);
        hover.value = highlight ? cell : null;
        blocked.value = highlight && cell !== null && !game.canPlace(cell, tile);
      },
      onEnd: (x, y) => {
        const { cell, onBoard } = point(x, y);
        preview.value = null;
        hover.value = null;
        blocked.value = false;
        drop(cell, onBoard);
      },
      onCancel: () => {
        preview.value = null;
        hover.value = null;
        blocked.value = false;
      },
    });
  }

  return {
    tiles,
    selected,
    armed,
    preview,
    hover,
    blocked,
    /** Tap on a slot: select it, or deselect it when it was already selected. */
    toggle: (i: number): void => void (selected.value = selected.value === i ? null : i),
    deselect: (): void => void (selected.value = null),
    /**
     * Pointer down on a slot: dragging it onto a cell places that tile there, unless the rules refuse it.
     * A drag released anywhere else selects the slot, as a tap would, because the pointer may drift past the drag threshold during a tap.
     */
    pressSlot(e: PointerEvent, i: number): void {
      const tile = tiles[i];
      if (tile === undefined || game.locked) return;
      track(e, tile, null, true, true, (cell) => {
        if (cell !== null) game.placeTile(cell, tile);
        else selected.value = i;
      });
    },
    /** Pointer down on a board cell: dragging an open cell off the board clears it. */
    pressCell(e: PointerEvent, cell: number): void {
      if (game.puzzle.givens[cell] !== null || game.locked) return;
      const arms = cellArms(modelOf(game.puzzle), game.board, cell);
      const tile = game.tiles[cell] ?? null;
      const mask = arms.reduce((m, a, d) => (a === 'pipe' ? m | (1 << d) : m), 0);
      const fixed = fixedWalls(game.puzzle);
      const m = modelOf(game.puzzle);
      if (tile === null && DIRS.every((d) => fixed[wallIndex(m, cell, d)] !== null || arms[d] === 'ghost')) return;
      track(e, tile ?? mask, tile === null ? cell : null, false, false, (_, onBoard) => {
        if (!onBoard) game.clearCell(cell);
      });
    },
  };
}
