import { computed, shallowRef } from 'vue';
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
  cycleArm(cell: number, dir: Dir): void;
  placeTile(cell: number, tile: Tile): void;
  clearCell(cell: number): void;
  reset(): void;
}

/** The one owner of a puzzle's player board. Boards are immutable values, so every edit swaps the whole board. */
export function createGame(puzzle: Puzzle): Game {
  const board = shallowRef<PlayerBoard>(initialBoard(puzzle));
  const validation = computed(() => validate(puzzle, board.value));
  return {
    puzzle,
    get board() {
      return board.value;
    },
    get validation() {
      return validation.value;
    },
    cycleArm: (cell, dir) => (board.value = cycleArm(board.value, cell, dir)),
    placeTile: (cell, tile) => (board.value = placeTile(board.value, cell, tile)),
    clearCell: (cell) => (board.value = clearCell(board.value, cell)),
    reset: () => (board.value = initialBoard(puzzle)),
  };
}
