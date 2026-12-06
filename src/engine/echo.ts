import type { Tile } from './tiles';

/** How many cells equal the cell `dr` rows down and `dc` columns across, wrapping around the edges. Any integer offset works. */
export function translationMatches(grid: readonly Tile[], size: number, dr: number, dc: number): number {
  const rowShift = ((dr % size) + size) % size;
  const colShift = ((dc % size) + size) % size;
  let matches = 0;
  for (let r = 0; r < size; r++) {
    const to = ((r + rowShift) % size) * size;
    for (let c = 0; c < size; c++) if (grid[r * size + c] === grid[to + ((c + colShift) % size)]) matches++;
  }
  return matches;
}

/** The largest `translationMatches` over every translation except (0, 0): how far the grid is from repeating itself. */
export function echo(grid: readonly Tile[], size: number): number {
  let best = 0;
  for (let dr = 0; dr < size; dr++) {
    for (let dc = 0; dc < size; dc++) {
      if (dr !== 0 || dc !== 0) best = Math.max(best, translationMatches(grid, size, dr, dc));
    }
  }
  return best;
}

/** Cells equal to the cell one down and one right, plus cells equal to the cell one down and one left: repeats along diagonals. */
export const diagonalPairs = (grid: readonly Tile[], size: number): number =>
  translationMatches(grid, size, 1, 1) + translationMatches(grid, size, 1, size - 1);
