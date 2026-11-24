import { canPlace, finishedTile, modelOf, wallIndex, type Walls } from './board';
import type { Puzzle } from './generator';
import { validate } from './validate';
import { DIRS, hasArm, type Tile } from './tiles';

/**
 * True when `tile` can be placed in `cell` without breaking a rule:
 * - `canPlace` allows it (the cell is not a given and no wall a given fixes disagrees);
 * - every wall of the cell that is already decided agrees with the tile, so no wall the player set is overwritten;
 * - the placement creates no violation (a duplicate in a row or column, or a finished tile outside the set)
 *   that involves the cell or a neighbour it finishes. Violations elsewhere on the board are ignored.
 */
export function tileFits(puzzle: Puzzle, board: Walls, cell: number, tile: Tile): boolean {
  if (!canPlace(puzzle, cell, tile)) return false;
  const m = modelOf(puzzle);
  const placed = [...board];
  for (const d of DIRS) {
    const i = wallIndex(m, cell, d);
    const want = hasArm(tile, d) ? 'pipe' : 'none';
    if (board[i] !== 'ghost' && board[i] !== want) return false;
    placed[i] = want;
  }
  const touched = new Set([cell]);
  for (const d of DIRS) {
    const n = m.neighbour[cell * 4 + d]!;
    if (finishedTile(m, board, n) === null && finishedTile(m, placed, n) !== null) touched.add(n);
  }
  return validate(puzzle, placed).violations.every((v) => (v.type === 'duplicate' ? !v.cells.some((c) => touched.has(c)) : !touched.has(v.cell)));
}
