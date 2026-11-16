import { computed, ref, shallowRef } from 'vue';
import type { Puzzle } from '../engine/generator';
import { canPlace, fixedWalls, initialBoard, modelOf, NEXT_WALL, wallIndex, type Wall, type Walls } from '../engine/board';
import { validate, type Validation } from '../engine/validate';
import { DIRS, hasArm, type Dir, type Tile } from '../engine/tiles';

function withWalls(board: Walls, changes: readonly (readonly [number, Wall])[]): Walls {
  if (changes.every(([i, w]) => board[i] === w)) return board;
  const next = [...board];
  for (const [i, w] of changes) next[i] = w;
  return next;
}

/** Cycles the wall on side `dir` of `cell`, which is also that side of the neighbour. A fixed wall does not change. */
export function cycleWall(puzzle: Puzzle, board: Walls, cell: number, dir: Dir): Walls {
  const i = wallIndex(modelOf(puzzle), cell, dir);
  if (board[i] === undefined || fixedWalls(puzzle)[i] !== null) return board;
  return withWalls(board, [[i, NEXT_WALL[board[i]!]]]);
}

/** Sets all four walls of `cell` to `tile`, or changes nothing when `canPlace` says no. */
export function placeTile(puzzle: Puzzle, board: Walls, cell: number, tile: Tile): Walls {
  if (!canPlace(puzzle, cell, tile)) return board;
  const m = modelOf(puzzle);
  return withWalls(board, DIRS.map((d) => [wallIndex(m, cell, d), hasArm(tile, d) ? 'pipe' : 'none'] as const));
}

/** Ghosts every wall of `cell` that is not fixed, including the neighbours' facing sides. */
export function clearCell(puzzle: Puzzle, board: Walls, cell: number): Walls {
  const m = modelOf(puzzle);
  const fixed = fixedWalls(puzzle);
  return withWalls(
    board,
    DIRS.map((d) => wallIndex(m, cell, d)).filter((i) => fixed[i] === null).map((i) => [i, 'ghost'] as const),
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
  cycleWall(cell: number, dir: Dir): void;
  /** False when a drop of `tile` on `cell` would be rejected. */
  canPlace(cell: number, tile: Tile): boolean;
  placeTile(cell: number, tile: Tile): void;
  clearCell(cell: number): void;
  reset(): void;
  /** Calls `listener` with the edited cell each time an edit solves the puzzle. Returns an unsubscribe function. */
  onSolved(listener: (cell: number) => void): () => void;
}

export interface GameOptions {
  board?: Walls;
  solved?: boolean;
  /** Called after every change to the board or the solved flag. */
  onChange?: (state: { board: Walls; solved: boolean }) => void;
}

/** The one owner of a puzzle's player board. Boards are immutable values, so every edit swaps the whole board. */
export function createGame(puzzle: Puzzle, options: GameOptions = {}): Game {
  const board = shallowRef<Walls>(options.board ?? initialBoard(puzzle));
  const solved = ref(options.solved ?? false);
  const validation = computed(() => validate(puzzle, board.value));
  const locked = computed(() => validation.value.solved);
  const listeners = new Set<(cell: number) => void>();
  if (locked.value) solved.value = true;

  function edit(cell: number, change: (b: Walls) => Walls): void {
    if (locked.value) return;
    const next = change(board.value);
    if (next === board.value) return;
    board.value = next;
    const justSolved = locked.value;
    if (justSolved) solved.value = true;
    options.onChange?.({ board: next, solved: solved.value });
    if (justSolved) for (const l of [...listeners]) l(cell);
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
    cycleWall: (cell, dir) => edit(cell, (b) => cycleWall(puzzle, b, cell, dir)),
    canPlace: (cell, tile) => canPlace(puzzle, cell, tile),
    placeTile: (cell, tile) => edit(cell, (b) => placeTile(puzzle, b, cell, tile)),
    clearCell: (cell) => edit(cell, (b) => clearCell(puzzle, b, cell)),
    reset() {
      board.value = initialBoard(puzzle);
      options.onChange?.({ board: board.value, solved: solved.value });
    },
    onSolved(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
