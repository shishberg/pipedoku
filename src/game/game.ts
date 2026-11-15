import { computed, ref, shallowRef } from 'vue';
import type { Puzzle } from '../engine/generator';
import { armsFromTile, validate, type Arm, type ArmQuad, type PlayerBoard, type PlayerCell, type Validation } from '../engine/validate';
import type { Dir, Tile } from '../engine/tiles';

const NEXT_ARM: Record<Arm, Arm> = { ghost: 'pipe', pipe: 'none', none: 'ghost' };
const GHOSTS: ArmQuad = ['ghost', 'ghost', 'ghost', 'ghost'];

const blank = (): PlayerCell => ({ kind: 'arms', arms: GHOSTS });

export function initialBoard(puzzle: Puzzle): PlayerBoard {
  return puzzle.givens.map((g): PlayerCell => (g === null ? blank() : { kind: 'given', tile: g }));
}

function replaceCell(board: PlayerBoard, cell: number, next: (c: PlayerCell) => PlayerCell): PlayerBoard {
  const current = board[cell];
  if (current === undefined || current.kind === 'given') return board;
  return board.map((c, i) => (i === cell ? next(c) : c));
}

export function cycleArm(board: PlayerBoard, cell: number, dir: Dir): PlayerBoard {
  return replaceCell(board, cell, (c) => {
    if (c.kind === 'given') return c;
    const arms = [...c.arms] as unknown as [Arm, Arm, Arm, Arm];
    arms[dir] = NEXT_ARM[arms[dir]];
    return { kind: 'arms', arms };
  });
}

export function placeTile(board: PlayerBoard, cell: number, tile: Tile): PlayerBoard {
  return replaceCell(board, cell, () => ({ kind: 'arms', arms: armsFromTile(tile) }));
}

export function clearCell(board: PlayerBoard, cell: number): PlayerBoard {
  return replaceCell(board, cell, blank);
}

export interface Game {
  readonly puzzle: Puzzle;
  readonly board: PlayerBoard;
  readonly validation: Validation;
  /** True once the puzzle has been solved today. Stays true after a reset. */
  readonly solved: boolean;
  /** True while the board is a solution: no edits are accepted until `reset`. */
  readonly locked: boolean;
  cycleArm(cell: number, dir: Dir): void;
  placeTile(cell: number, tile: Tile): void;
  clearCell(cell: number): void;
  reset(): void;
  /** Calls `listener` with the edited cell each time an edit solves the puzzle. Returns an unsubscribe function. */
  onSolved(listener: (cell: number) => void): () => void;
}

export interface GameOptions {
  board?: PlayerBoard;
  solved?: boolean;
  /** Called after every change to the board or the solved flag. */
  onChange?: (state: { board: PlayerBoard; solved: boolean }) => void;
}

/** The one owner of a puzzle's player board. Boards are immutable values, so every edit swaps the whole board. */
export function createGame(puzzle: Puzzle, options: GameOptions = {}): Game {
  const board = shallowRef<PlayerBoard>(options.board ?? initialBoard(puzzle));
  const solved = ref(options.solved ?? false);
  const validation = computed(() => validate(puzzle, board.value));
  const locked = computed(() => validation.value.solved);
  const listeners = new Set<(cell: number) => void>();
  if (locked.value) solved.value = true;

  function edit(cell: number, change: (b: PlayerBoard) => PlayerBoard): void {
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
    get solved() {
      return solved.value;
    },
    get locked() {
      return locked.value;
    },
    cycleArm: (cell, dir) => edit(cell, (b) => cycleArm(b, cell, dir)),
    placeTile: (cell, tile) => edit(cell, (b) => placeTile(b, cell, tile)),
    clearCell: (cell) => edit(cell, (b) => clearCell(b, cell)),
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
