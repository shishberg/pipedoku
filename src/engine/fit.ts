import { agreesWithDecidedWalls, canPlace, canPlaceOn, finishedTile, type Walls } from './board';
import { getModel } from './model';
import type { Puzzle } from './puzzle';
import type { Tile } from './tiles';

/**
 * True when `tile` fits `cell` on the current board:
 * - on an unfinished cell, `canPlace` allows it (the cell is not a given and no wall a given fixes disagrees) and every
 *   wall already decided agrees with the tile, so no wall the player set is overwritten;
 * - on a finished cell (all four walls decided) the hotbar drop rule `canPlaceOn` applies instead, so the tile may swap
 *   walls the player set, except walls shared with a finished neighbour;
 * - and in both cases no other cell in the row or column is already finished as that tile.
 * Neighbours that the placement would finish are not considered.
 */
export function tileFits(puzzle: Puzzle, board: Walls, cell: number, tile: Tile): boolean {
  const allowed =
    finishedTile(puzzle, board, cell) !== null
      ? canPlaceOn(puzzle, board, cell, tile)
      : canPlace(puzzle, cell, tile) && agreesWithDecidedWalls(puzzle, board, cell, tile);
  if (!allowed) return false;
  return !getModel(puzzle).peers[cell]!.some((p) => finishedTile(puzzle, board, p) === tile);
}
