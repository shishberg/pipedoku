import type { Puzzle } from './generator';
import { getModel, type Model } from './model';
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

export const modelOf = (puzzle: Puzzle): Model => getModel(puzzle.size, puzzle.tiles);

/** Index in the walls array of the wall on side `dir` of `cell`. */
export function wallIndex(m: Model, cell: number, dir: Dir): number {
  switch (dir) {
    case 1:
      return cell * 2;
    case 2:
      return cell * 2 + 1;
    case 0:
      return m.neighbour[cell * 4]! * 2 + 1;
    case 3:
      return m.neighbour[cell * 4 + 3]! * 2;
  }
}

export function cellArms(m: Model, walls: Walls, cell: number): ArmQuad {
  return DIRS.map((d) => walls[wallIndex(m, cell, d)]!) as unknown as ArmQuad;
}

/** The tile a cell shows, or null while any of its walls is still ghosted. */
export function finishedTile(m: Model, walls: Walls, cell: number): Tile | null {
  let t = 0;
  for (const d of DIRS) {
    const w = walls[wallIndex(m, cell, d)];
    if (w === 'ghost') return null;
    if (w === 'pipe') t |= 1 << d;
  }
  return t;
}

/** Every cell's finished tile, or null where it is not finished. */
export const finishedTiles = (puzzle: Puzzle, walls: Walls): (Tile | null)[] => {
  const m = modelOf(puzzle);
  return Array.from({ length: m.cells }, (_, cell) => finishedTile(m, walls, cell));
};

const fixedCache = new WeakMap<Puzzle, readonly (Wall | null)[]>();

/** For each wall, the value a given forces on it, or null when no given touches it. */
export function fixedWalls(puzzle: Puzzle): readonly (Wall | null)[] {
  let fixed = fixedCache.get(puzzle);
  if (fixed === undefined) {
    const m = modelOf(puzzle);
    const out = Array.from<Wall | null>({ length: m.cells * 2 }).fill(null);
    puzzle.givens.forEach((g, cell) => {
      if (g === null) return;
      for (const d of DIRS) out[wallIndex(m, cell, d)] = hasArm(g, d) ? 'pipe' : 'none';
    });
    fixed = out;
    fixedCache.set(puzzle, fixed);
  }
  return fixed;
}

/** True when every pair of neighbouring givens agrees on the wall between them. */
export function givensAgree(puzzle: Puzzle): boolean {
  const m = modelOf(puzzle);
  return puzzle.givens.every((g, cell) =>
    g === null ||
    DIRS.every((d) => {
      const other = puzzle.givens[m.neighbour[cell * 4 + d]!];
      return other === null || other === undefined || hasArm(g, d) === hasArm(other, opposite(d));
    }),
  );
}

export function initialBoard(puzzle: Puzzle): Walls {
  return fixedWalls(puzzle).map((f) => f ?? 'ghost');
}

/**
 * True when the wall on side `dir` of `cell` cannot take `state` because it would finish one of the two cells that share it
 * as a tile outside the puzzle's set. A cell only counts once its other three walls are decided.
 */
function ruledOut(puzzle: Puzzle, board: Walls, cell: number, dir: Dir, state: 'pipe' | 'none'): boolean {
  const m = modelOf(puzzle);
  const sides: readonly (readonly [number, Dir])[] = [
    [cell, dir],
    [m.neighbour[cell * 4 + dir]!, opposite(dir)],
  ];
  return sides.some(([c, side]) => {
    let tile = state === 'pipe' ? 1 << side : 0;
    for (const d of DIRS) {
      if (d === side) continue;
      const w = board[wallIndex(m, c, d)];
      if (w === 'ghost') return false;
      if (w === 'pipe') tile |= 1 << d;
    }
    return m.tileIndex[tile]! < 0;
  });
}

/**
 * The state a click on the wall on side `dir` of `cell` sets next: the normal cycle (ghost, pipe, none, ghost),
 * except that a state is skipped when it would make a cell a tile that is not in the puzzle's set.
 * When both pipe and none are ruled out, or neither is, the normal cycle applies. This does not look at rows or columns.
 */
export function nextWall(puzzle: Puzzle, board: Walls, cell: number, dir: Dir): Wall {
  const current = board[wallIndex(modelOf(puzzle), cell, dir)]!;
  const pipeOut = ruledOut(puzzle, board, cell, dir, 'pipe');
  const noneOut = ruledOut(puzzle, board, cell, dir, 'none');
  let next = NEXT_WALL[current];
  if (pipeOut === noneOut) return next;
  while ((next === 'pipe' && pipeOut) || (next === 'none' && noneOut)) next = NEXT_WALL[next];
  return next;
}

/** True when `tile` can go in `cell`: the cell is not a given and no fixed wall of it disagrees. */
export function canPlace(puzzle: Puzzle, cell: number, tile: Tile): boolean {
  if (puzzle.givens[cell] !== null) return false;
  const m = modelOf(puzzle);
  const fixed = fixedWalls(puzzle);
  return DIRS.every((d) => {
    const f = fixed[wallIndex(m, cell, d)];
    return f === null || f === undefined || f === (hasArm(tile, d) ? 'pipe' : 'none');
  });
}

/**
 * True when `tile` can go in `cell` on `board`: `canPlace` allows it, and no wall it would change is shared with a finished
 * neighbour (one with all four walls decided). A wall that already holds the value the tile wants does not change.
 * Walls shared with unfinished neighbours, or still ghosted, may change.
 */
export function canPlaceOn(puzzle: Puzzle, board: Walls, cell: number, tile: Tile): boolean {
  if (!canPlace(puzzle, cell, tile)) return false;
  const m = modelOf(puzzle);
  return DIRS.every((d) => {
    if (board[wallIndex(m, cell, d)] === (hasArm(tile, d) ? 'pipe' : 'none')) return true;
    return finishedTile(m, board, m.neighbour[cell * 4 + d]!) === null;
  });
}
