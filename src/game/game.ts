import { computed, ref, shallowRef } from 'vue';
import type { Puzzle } from '../engine/puzzle';
import { canPlaceOn, cellArms, initialBoard, nextWall, tileWalls, wallIndex, type ArmQuad, type Wall, type Walls } from '../engine/board';
import { validate, type Validation } from '../engine/validate';
import { DIRS, type Dir, type Tile } from '../engine/tiles';

function withWalls(board: Walls, changes: readonly (readonly [number, Wall])[]): Walls {
  if (changes.every(([i, w]) => board[i] === w)) return board;
  const next = [...board];
  for (const [i, w] of changes) next[i] = w;
  return next;
}

/** Cycles the wall on side `dir` of `cell`, which is also that side of the neighbour. A fixed wall does not change. */
export function cycleWall(puzzle: Puzzle, board: Walls, cell: number, dir: Dir): Walls {
  const i = wallIndex(puzzle, cell, dir);
  if (board[i] === undefined || initialBoard(puzzle)[i] !== 'ghost') return board;
  return withWalls(board, [[i, nextWall(puzzle, board, cell, dir)]]);
}

/** Sets all four walls of `cell` to `tile`, or changes nothing when `canPlaceOn` says no. */
export function placeTile(puzzle: Puzzle, board: Walls, cell: number, tile: Tile): Walls {
  if (!canPlaceOn(puzzle, board, cell, tile)) return board;
  return withWalls(board, tileWalls(puzzle, cell, tile));
}

/** Ghosts every wall of `cell` that is not fixed, including the neighbours' facing sides. */
export function clearCell(puzzle: Puzzle, board: Walls, cell: number): Walls {
  const initial = initialBoard(puzzle);
  return withWalls(
    board,
    DIRS.map((d) => wallIndex(puzzle, cell, d)).filter((i) => initial[i] === 'ghost').map((i) => [i, 'ghost'] as const),
  );
}

export interface Game {
  readonly puzzle: Puzzle;
  readonly board: Walls;
  readonly validation: Validation;
  /** True once the puzzle has been solved today. Stays true after a reset. */
  readonly solved: boolean;
  /** True while the board is a solution: no edits are accepted until `reset`. */
  readonly locked: boolean;
  /** The tile each cell shows, or null while it still has a ghost wall. */
  readonly tiles: readonly (Tile | null)[];
  /** True for a cell the puzzle fixes: the player cannot change it. */
  isGiven(cell: number): boolean;
  /** True when the wall on side `dir` of `cell` is decided by a given, so no click changes it. */
  isFixed(cell: number, dir: Dir): boolean;
  /** The four walls of `cell`. */
  arms(cell: number): ArmQuad;
  cycleWall(cell: number, dir: Dir): void;
  /** False when a drop of `tile` on `cell` would be rejected. */
  canPlace(cell: number, tile: Tile): boolean;
  placeTile(cell: number, tile: Tile): void;
  clearCell(cell: number): void;
  /** True when `clearCell` would change the board: some wall of `cell` that no given fixes is decided, and the board is not solved. */
  canClear(cell: number): boolean;
  /** Resets the board to the givens. Undoable, unless the board is already initial. */
  reset(): void;
  /** Restores the board before the last edit or reset. Does nothing while `locked`. */
  undo(): void;
  /** Reapplies the last undone change. Does nothing while `locked`, and after any new edit. */
  redo(): void;
  /** True when `undo` would act: there is history and the board is not solved. */
  readonly canUndo: boolean;
  /** True when `redo` would act: an undo is pending and the board is not solved. */
  readonly canRedo: boolean;
  /** Calls `listener` with the edited cell each time an edit solves the puzzle. Undo and redo never call it. Returns an unsubscribe function. */
  onSolved(listener: (cell: number) => void): () => void;
}

export interface GameOptions {
  board?: Walls;
  solved?: boolean;
  /** Called after every change to the board or the solved flag. */
  onChange?: (state: { board: Walls; solved: boolean }) => void;
}

/**
 * The one owner of a puzzle's player board. Boards are immutable values, so every edit swaps the whole board,
 * and undo history is two stacks of earlier boards. History is in memory only.
 */
export function createGame(puzzle: Puzzle, options: GameOptions = {}): Game {
  const board = shallowRef<Walls>(options.board ?? initialBoard(puzzle));
  const solved = ref(options.solved ?? false);
  const validation = computed(() => validate(puzzle, board.value));
  const locked = computed(() => validation.value.solved);
  const listeners = new Set<(cell: number) => void>();
  const past = shallowRef<readonly Walls[]>([]);
  const future = shallowRef<readonly Walls[]>([]);
  if (locked.value) solved.value = true;

  /** Swaps in `next` and saves it. Returns true if the board is now solved, after marking `solved`. */
  function commit(next: Walls): boolean {
    board.value = next;
    const nowSolved = locked.value;
    if (nowSolved) solved.value = true;
    options.onChange?.({ board: next, solved: solved.value });
    return nowSolved;
  }

  /** Saves `prev` as an undo step and drops any redo steps. */
  function record(prev: Walls): void {
    past.value = [...past.value, prev];
    future.value = [];
  }

  function edit(cell: number, change: (b: Walls) => Walls): void {
    if (locked.value) return;
    const prev = board.value;
    const next = change(prev);
    if (next === prev) return;
    record(prev);
    if (commit(next)) for (const l of [...listeners]) l(cell);
  }

  /** Undo and redo restore a board; they are not new solves, so listeners are not told. */
  function move(from: typeof past, to: typeof future): void {
    if (locked.value || from.value.length === 0) return;
    const prev = board.value;
    const next = from.value[from.value.length - 1]!;
    from.value = from.value.slice(0, -1);
    to.value = [...to.value, prev];
    commit(next);
  }

  return {
    puzzle,
    get board() {
      return board.value;
    },
    get validation() {
      return validation.value;
    },
    get tiles() {
      return validation.value.tiles;
    },
    get solved() {
      return solved.value;
    },
    get locked() {
      return locked.value;
    },
    isGiven: (cell) => puzzle.givens[cell] !== null,
    isFixed: (cell, dir) => initialBoard(puzzle)[wallIndex(puzzle, cell, dir)] !== 'ghost',
    arms: (cell) => cellArms(puzzle, board.value, cell),
    cycleWall: (cell, dir) => edit(cell, (b) => cycleWall(puzzle, b, cell, dir)),
    canPlace: (cell, tile) => canPlaceOn(puzzle, board.value, cell, tile),
    placeTile: (cell, tile) => edit(cell, (b) => placeTile(puzzle, b, cell, tile)),
    clearCell: (cell) => edit(cell, (b) => clearCell(puzzle, b, cell)),
    canClear: (cell) => !locked.value && clearCell(puzzle, board.value, cell) !== board.value,
    reset() {
      const next = initialBoard(puzzle);
      const prev = board.value;
      if (next.every((w, i) => w === prev[i])) return;
      record(prev);
      commit(next);
    },
    undo: () => move(past, future),
    redo: () => move(future, past),
    get canUndo() {
      return !locked.value && past.value.length > 0;
    },
    get canRedo() {
      return !locked.value && future.value.length > 0;
    },
    onSolved(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
