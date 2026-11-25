import { canPlace, canPlaceOn, finishedTile, modelOf, wallIndex, type Walls } from './board';
import type { Puzzle } from './generator';
import type { Model } from './model';
import { validate } from './validate';
import { DIRS, hasArm, type Tile } from './tiles';

function agreesWithDecidedWalls(m: Model, board: Walls, cell: number, tile: Tile): boolean {
  return DIRS.every((d) => {
    const w = board[wallIndex(m, cell, d)];
    return w === 'ghost' || w === (hasArm(tile, d) ? 'pipe' : 'none');
  });
}

/**
 * True when `tile` can be placed in `cell` without breaking a rule:
 * - `canPlace` allows it (the cell is not a given and no wall a given fixes disagrees);
 * - on an unfinished cell, every wall that is already decided agrees with the tile, so no wall the player set is overwritten;
 *   on a finished cell (all four walls decided) the hotbar drop rule `canPlaceOn` applies instead, so the tile may swap
 *   walls the player set, except walls shared with a finished neighbour;
 * - the placement creates no violation (a duplicate in a row or column, or a finished tile outside the set)
 *   that involves the cell or a neighbour it finishes. Violations elsewhere on the board are ignored.
 */
export function tileFits(puzzle: Puzzle, board: Walls, cell: number, tile: Tile): boolean {
  if (!canPlace(puzzle, cell, tile)) return false;
  const m = modelOf(puzzle);
  if (finishedTile(m, board, cell) !== null ? !canPlaceOn(puzzle, board, cell, tile) : !agreesWithDecidedWalls(m, board, cell, tile)) return false;
  const placed = [...board];
  for (const d of DIRS) placed[wallIndex(m, cell, d)] = hasArm(tile, d) ? 'pipe' : 'none';
  const touched = new Set([cell]);
  for (const d of DIRS) {
    const n = m.neighbour[cell * 4 + d]!;
    if (finishedTile(m, board, n) === null && finishedTile(m, placed, n) !== null) touched.add(n);
  }
  return validate(puzzle, placed).violations.every((v) => (v.type === 'duplicate' ? !v.cells.some((c) => touched.has(c)) : !touched.has(v.cell)));
}
