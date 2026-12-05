import { canPlace, initialBoard, neighbourCell, nextWall, wallIndex } from '../src/engine/board';
import { tileFits } from '../src/engine/fit';
import type { Puzzle } from '../src/engine/puzzle';
import type { Dir } from '../src/engine/tiles';

/** Searches over a puzzle for the shape a test needs. Each fails with a message naming what it looked for, so a change of pinned date fails loudly. */

/** Fails the test naming what the puzzle was searched for. */
export function missing(what: string): never {
  throw new Error(`The puzzle has no ${what}. If the generator or the pinned date changed, choose a date whose puzzle has one.`);
}

/** Returns `value`, or fails the test naming what the puzzle was searched for. */
export const must = <T>(value: T | undefined, what: string): T => (value === undefined ? missing(what) : value);

export const openCells = (p: Puzzle): number[] => p.givens.flatMap((g, i) => (g === null ? [i] : []));

/** The first cell a given fills. */
export const givenCell = (p: Puzzle): number => must(p.givens.flatMap((g, i) => (g === null ? [] : [i]))[0], 'given cell');

/** The neighbour of a cell across the wrapped edge in a direction. */
export const neighbourOf = (p: Puzzle, cell: number, dir: number): number => neighbourCell(p, cell, dir as Dir);

export const placeable = (p: Puzzle, cell: number, tile: number): boolean => canPlace(p, cell, tile);

/** True when the tile fits the cell on the board as it starts, with only the givens set. */
export const fitsAtStart = (p: Puzzle, cell: number, tile: number): boolean => tileFits(p, initialBoard(p), cell, tile);

const touching = (p: Puzzle, a: number, b: number): boolean => [0, 1, 2, 3].some((d) => neighbourOf(p, a, d) === b);

export interface WallRef {
  cell: number;
  dir: number;
  /** The neighbour sharing the wall, and the side of it the wall is on. */
  other: number;
  otherDir: number;
  /** Index in the board's walls. */
  index: number;
}

const wallsOf = (p: Puzzle, fixed: boolean): WallRef[] => {
  const initial = initialBoard(p);
  return openCells(p).flatMap((cell) =>
    ([0, 1, 2, 3] as const)
      .map((dir) => ({ cell, dir, other: neighbourCell(p, cell, dir), otherDir: (dir + 2) & 3, index: wallIndex(p, cell, dir) }))
      .filter((w) => (initial[w.index] !== 'ghost') === fixed),
  );
};

/** True when a first click on a wall makes it a pipe. The puzzle's tile set can rule pipe out for a wall beside fixed walls, and then the click gives none. */
const firstClickIsPipe = (p: Puzzle, w: WallRef): boolean => nextWall(p, initialBoard(p), w.cell, w.dir as Dir) === 'pipe';

/** Walls of open cells that no given touches, so clicking one changes both cells, and whose first click makes a pipe. */
export const softWalls = (p: Puzzle): WallRef[] => wallsOf(p, false).filter((w) => firstClickIsPipe(p, w));
/** Walls of open cells that a given fixes. */
export const fixedWallsOf = (p: Puzzle): WallRef[] => wallsOf(p, true);
export const fixedCount = (p: Puzzle, cell: number): number => fixedWallsOf(p).filter((w) => w.cell === cell).length;

export const softWall = (p: Puzzle): WallRef => must(softWalls(p)[0], 'wall of an open cell that no given touches and whose first click makes a pipe');
export const fixedWall = (p: Puzzle): WallRef => must(fixedWallsOf(p)[0], 'wall of an open cell that a given fixes');

/** Two soft walls that are different walls, not one wall seen from both cells. */
export function twoSoftWalls(p: Puzzle): [WallRef, WallRef] {
  const walls = softWalls(p);
  const first = must(walls[0], 'soft wall');
  return [first, must(walls.find((w) => w.index !== first.index), 'second soft wall')];
}

/** The open cells a tile can be placed on, as the board starts. */
export const cellsFitting = (p: Puzzle, tile: number): number[] => openCells(p).filter((c) => placeable(p, c, tile));

/** A hotbar slot and two open cells its tile fits that are not neighbours, so placing on one never blocks the other. */
export function apartPlacement(p: Puzzle, order: number[]): { slot: number; a: number; b: number } {
  for (const [slot, tile] of order.entries()) {
    const fits = cellsFitting(p, tile);
    for (const a of fits) {
      const b = fits.find((c) => c !== a && !touching(p, a, c));
      if (b !== undefined) return { slot, a, b };
    }
  }
  return missing('hotbar tile that fits two open cells that are not neighbours');
}

/** An open cell and a hotbar slot whose tile does not fit it. */
export function blockedPlacement(p: Puzzle, order: number[]): { cell: number; slot: number } {
  return must(
    openCells(p)
      .flatMap((cell) => order.map((tile, slot) => ({ cell, slot, tile })))
      .find(({ cell, tile }) => !placeable(p, cell, tile)),
    'open cell and hotbar tile that do not fit',
  );
}

/**
 * Two neighbouring open cells and a slot for each. The first slot's tile has an arm towards the neighbour and fits its cell. The second slot's
 * tile fits its cell on the starting board but has no arm back, so once the first is placed it would change a finished neighbour.
 */
export function conflictingPair(p: Puzzle, order: number[]): { a: number; b: number; slotA: number; slotB: number } {
  const open = openCells(p);
  const found = open
    .flatMap((a) => ([1, 2] as const).map((dir) => ({ a, dir, b: neighbourOf(p, a, dir) })))
    .filter(({ b }) => open.includes(b))
    .flatMap(({ a, b, dir }) =>
      order.flatMap((tA, slotA) =>
        order
          .map((tB, slotB) => ({ a, b, slotA, slotB, tA, tB }))
          .filter((x) => (tA & (1 << dir)) !== 0 && (x.tB & (1 << ((dir + 2) & 3))) === 0 && fitsAtStart(p, a, tA) && fitsAtStart(p, b, x.tB)),
      ),
    )[0];
  const { a, b, slotA, slotB } = must(found, 'pair of neighbouring open cells with conflicting tiles');
  return { a, b, slotA, slotB };
}

/** An open cell where some of the hotbar's tiles fit and some do not. */
export function mixedCell(p: Puzzle, order: number[]): { cell: number; fits: [number, ...number[]]; out: [number, ...number[]] } {
  for (const cell of openCells(p)) {
    const [fit, ...fits] = order.filter((t) => fitsAtStart(p, cell, t));
    const [blocked, ...out] = order.filter((t) => !fitsAtStart(p, cell, t));
    if (fit !== undefined && blocked !== undefined) return { cell, fits: [fit, ...fits], out: [blocked, ...out] };
  }
  return missing('open cell where only some of the hotbar tiles fit');
}

/** An open cell in the top row that the tile fits, and another open cell. */
export function topRowCellAndOther(p: Puzzle, tile: number): { top: number; other: number } {
  const open = openCells(p);
  const top = must(open.find((i) => i < p.size && placeable(p, i, tile)), `open cell in the top row that tile ${tile} fits`);
  return { top, other: must(open.find((i) => i !== top), 'second open cell') };
}
