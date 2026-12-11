import type { Tile } from './tiles';

const EAST = 2;
const SOUTH = 4;

/** True when some toroidal translation (dr, dc) other than (0, 0) maps the grid onto itself. */
export function hasTranslationSymmetry(grid: readonly Tile[], size: number): boolean {
  for (let dr = 0; dr < size; dr++) {
    for (let dc = 0; dc < size; dc++) {
      if (dr === 0 && dc === 0) continue;
      let same = true;
      for (let r = 0; same && r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (grid[r * size + c] !== grid[((r + dr) % size) * size + ((c + dc) % size)]) {
            same = false;
            break;
          }
        }
      }
      if (same) return true;
    }
  }
  return false;
}

/** True when some toroidal translation other than (0, 0) maps every cell's east arm onto its target's, or does so for every south arm. */
export function hasPeriodicArms(grid: readonly Tile[], size: number): boolean {
  for (const arm of [EAST, SOUTH]) {
    for (let dr = 0; dr < size; dr++) {
      for (let dc = 0; dc < size; dc++) {
        if (dr === 0 && dc === 0) continue;
        let same = true;
        for (let r = 0; same && r < size; r++) {
          for (let c = 0; c < size; c++) {
            if ((grid[r * size + c]! & arm) !== (grid[((r + dr) % size) * size + ((c + dc) % size)]! & arm)) {
              same = false;
              break;
            }
          }
        }
        if (same) return true;
      }
    }
  }
  return false;
}
