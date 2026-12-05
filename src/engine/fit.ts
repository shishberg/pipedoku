import { agreesWithDecidedWalls, canPlace, canPlaceOn, finishedTile, type Walls } from './board';
import type { Puzzle } from './puzzle';
import type { Tile } from './tiles';

/**
 * True when `tile` is consistent with the walls of `cell` as they stand:
 * - `canPlace` allows it (the cell is not a given and no wall a given fixes disagrees);
 * - on an unfinished cell, every wall that is already decided agrees with the tile, so no wall the player set is overwritten;
 *   on a finished cell (all four walls decided) the hotbar drop rule `canPlaceOn` applies instead, so the tile may swap
 *   walls the player set, except walls shared with a finished neighbour.
 * Nothing else is checked: duplicates in the row or column and the effect on neighbours do not matter.
 */
export function tileFits(puzzle: Puzzle, board: Walls, cell: number, tile: Tile): boolean {
  if (finishedTile(puzzle, board, cell) !== null) return canPlaceOn(puzzle, board, cell, tile);
  return canPlace(puzzle, cell, tile) && agreesWithDecidedWalls(puzzle, board, cell, tile);
}
