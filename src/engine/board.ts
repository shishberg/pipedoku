import { getModel, type Model } from './model';
import type { Puzzle } from './puzzle';
import { DIRS, hasArm, opposite, type Dir, type Tile } from './tiles';

/** What a wall between two cells holds: undecided, a pipe through it, or sealed. */
export type Wall = 'ghost' | 'pipe' | 'none';
/** The four walls around a cell, in N, E, S, W order. */
export type ArmQuad = readonly [Wall, Wall, Wall, Wall];
/**
 * Two walls per cell, row-major: cell `c` owns its east wall at `c * 2` and its south wall at `c * 2 + 1`.
 * A cell's north wall is its north neighbour's south wall, and its west wall is its west neighbour's east wall, wrapping at the edges.
 */
export type Walls = readonly Wall[];

export const NEXT_WALL: Record<Wall, Wall> = { ghost: 'pipe', pipe: 'none', none: 'ghost' };
export const isWall = (v: unknown): v is Wall => v === 'ghost' || v === 'pipe' || v === 'none';

const models = new WeakMap<Puzzle, Model>();

/** The model of a puzzle's grid, cached per puzzle because the board functions look it up for every wall. */
function modelOf(puzzle: Puzzle): Model {
  let m = models.get(puzzle);
  if (m === undefined) {
    m = getModel(puzzle);
    models.set(puzzle, m);
  }
  return m;
}

/** The wall a tile has on side `dir`. */
const wallOf = (tile: Tile, dir: Dir): Wall => (hasArm(tile, dir) ? 'pipe' : 'none');

/** The cell across the wrapped edge on side `dir` of `cell`. */
export const neighbourCell = (puzzle: Puzzle, cell: number, dir: Dir): number => modelOf(puzzle).neighbour[cell * 4 + dir]!;

/** Index in the walls array of the wall on side `dir` of `cell`. */
export function wallIndex(puzzle: Puzzle, cell: number, dir: Dir): number {
  switch (dir) {
    case 1:
      return cell * 2;
    case 2:
      return cell * 2 + 1;
    case 0:
      return neighbourCell(puzzle, cell, 0) * 2 + 1;
    case 3:
      return neighbourCell(puzzle, cell, 3) * 2;
  }
}

/** The index and value of each of `cell`'s four walls when it holds `tile`. */
export const tileWalls = (puzzle: Puzzle, cell: number, tile: Tile): (readonly [number, Wall])[] =>
  DIRS.map((d) => [wallIndex(puzzle, cell, d), wallOf(tile, d)] as const);

export function cellArms(puzzle: Puzzle, walls: Walls, cell: number): ArmQuad {
  const [n, e, s, w] = DIRS.map((d) => walls[wallIndex(puzzle, cell, d)]!);
  return [n!, e!, s!, w!];
}

/** The tile whose arms are the pipes among `arms`. A ghost or a sealed wall has no arm. */
export const pipeMask = (arms: ArmQuad): Tile => arms.reduce((mask, wall, d) => (wall === 'pipe' ? mask | (1 << d) : mask), 0);

/** The tile a cell shows, or null while any of its walls is still ghosted. */
export function finishedTile(puzzle: Puzzle, walls: Walls, cell: number): Tile | null {
  const arms = cellArms(puzzle, walls, cell);
  return arms.includes('ghost') ? null : pipeMask(arms);
}

/** Every cell's finished tile, or null where it is not finished. */
export const finishedTiles = (puzzle: Puzzle, walls: Walls): (Tile | null)[] =>
  Array.from({ length: puzzle.size * puzzle.size }, (_, cell) => finishedTile(puzzle, walls, cell));

const initialCache = new WeakMap<Puzzle, Walls>();

/** The board before the player has touched it: each wall a given touches is decided, the rest are ghosts. A wall is fixed when it is not a ghost here. */
export function initialBoard(puzzle: Puzzle): Walls {
  let board = initialCache.get(puzzle);
  if (board === undefined) {
    const walls = new Array<Wall>(puzzle.size * puzzle.size * 2).fill('ghost');
    puzzle.givens.forEach((g, cell) => {
      if (g !== null) for (const [i, w] of tileWalls(puzzle, cell, g)) walls[i] = w;
    });
    board = Object.freeze(walls);
    initialCache.set(puzzle, board);
  }
  return board;
}

/** True when `walls` suits the puzzle: the right length, and each wall a given touches holds the value the given forces. */
export const wallsFit = (puzzle: Puzzle, walls: Walls): boolean => {
  const initial = initialBoard(puzzle);
  return walls.length === initial.length && initial.every((f, i) => f === 'ghost' || walls[i] === f);
};

/** True when every pair of neighbouring givens agrees on the wall between them. */
export function givensAgree(puzzle: Puzzle): boolean {
  return puzzle.givens.every((g, cell) =>
    g === null ||
    DIRS.every((d) => {
      const other = puzzle.givens[neighbourCell(puzzle, cell, d)];
      return other === null || other === undefined || hasArm(g, d) === hasArm(other, opposite(d));
    }),
  );
}

/**
 * True when every decided wall of `cell` on `board` matches the arms of `tile`. Ghost walls match either.
 * `override` replaces the board's value for one wall index, so a candidate state can be tried without copying the board.
 */
export function agreesWithDecidedWalls(puzzle: Puzzle, board: Walls, cell: number, tile: Tile, override?: readonly [number, Wall]): boolean {
  return DIRS.every((d) => {
    const i = wallIndex(puzzle, cell, d);
    const w = override !== undefined && override[0] === i ? override[1] : board[i];
    return w === 'ghost' || w === wallOf(tile, d);
  });
}

/** True when no tile in the puzzle's set agrees with the decided walls of `cell`, with wall index `wall` set to `state`. */
function noTileFits(puzzle: Puzzle, board: Walls, cell: number, wall: number, state: 'pipe' | 'none'): boolean {
  return !puzzle.tiles.some((t) => agreesWithDecidedWalls(puzzle, board, cell, t, [wall, state]));
}

/**
 * The state a click on the wall on side `dir` of `cell` sets next: the normal cycle (ghost, pipe, none, ghost),
 * except that a state is skipped when it is ruled out. For each of the two cells that share the wall, a state is ruled out
 * when no tile in the puzzle's set agrees with that cell's decided walls plus that state (ghost walls match either way).
 * A cell that rules out both states is already in a pattern no tile matches, so it says nothing about this wall and is ignored.
 * Otherwise the cells' results are combined: a state is ruled out when either cell rules it out.
 * When both pipe and none end up ruled out, or neither is, the normal cycle applies. This does not look at rows or columns.
 */
export function nextWall(puzzle: Puzzle, board: Walls, cell: number, dir: Dir): Wall {
  const wall = wallIndex(puzzle, cell, dir);
  let pipeOut = false;
  let noneOut = false;
  for (const c of [cell, neighbourCell(puzzle, cell, dir)]) {
    const p = noTileFits(puzzle, board, c, wall, 'pipe');
    const n = noTileFits(puzzle, board, c, wall, 'none');
    if (p && n) continue;
    pipeOut ||= p;
    noneOut ||= n;
  }
  let next = NEXT_WALL[board[wall]!];
  if (pipeOut === noneOut) return next;
  while ((next === 'pipe' && pipeOut) || (next === 'none' && noneOut)) next = NEXT_WALL[next];
  return next;
}

/** True when `tile` can go in `cell`: the cell is not a given and no fixed wall of it disagrees. */
export const canPlace = (puzzle: Puzzle, cell: number, tile: Tile): boolean =>
  puzzle.givens[cell] === null && agreesWithDecidedWalls(puzzle, initialBoard(puzzle), cell, tile);

/**
 * True when `tile` can go in `cell` on `board`: `canPlace` allows it, and no wall it would change is shared with a finished
 * neighbour (one with all four walls decided). A wall that already holds the value the tile wants does not change.
 * Walls shared with unfinished neighbours, or still ghosted, may change.
 */
export function canPlaceOn(puzzle: Puzzle, board: Walls, cell: number, tile: Tile): boolean {
  if (!canPlace(puzzle, cell, tile)) return false;
  return DIRS.every((d) => board[wallIndex(puzzle, cell, d)] === wallOf(tile, d) || finishedTile(puzzle, board, neighbourCell(puzzle, cell, d)) === null);
}
