import type { Puzzle } from './generator';
import { finishedTiles, fixedWalls, modelOf, type Walls } from './board';
import type { Tile } from './tiles';

export type Violation =
  | { type: 'duplicate'; line: 'row' | 'col'; index: number; tile: Tile; cells: number[] }
  | { type: 'not-allowed'; cell: number; tile: Tile };

export interface Validation {
  violations: Violation[];
  solved: boolean;
  /** Each cell's finished tile, or null where it still has a ghost wall. Empty when the walls are incompatible. */
  tiles: (Tile | null)[];
  /** False when the walls do not fit the puzzle: wrong count, or a wall beside a given that differs from it. Nothing else is checked then. */
  compatible: boolean;
}

export function validate(puzzle: Puzzle, walls: Walls): Validation {
  const m = modelOf(puzzle);
  const fixed = fixedWalls(puzzle);
  if (walls.length !== fixed.length || fixed.some((f, i) => f !== null && walls[i] !== f)) {
    return { violations: [], solved: false, tiles: [], compatible: false };
  }
  const violations: Violation[] = [];

  const tiles = finishedTiles(puzzle, walls);
  tiles.forEach((tile, cell) => {
    if (tile !== null && m.tileIndex[tile]! < 0) violations.push({ type: 'not-allowed', cell, tile });
  });

  m.lines.forEach((cells, i) => {
    const byTile = new Map<Tile, number[]>();
    for (const cell of cells) {
      const tile = tiles[cell];
      if (tile === null || tile === undefined) continue;
      byTile.set(tile, [...(byTile.get(tile) ?? []), cell]);
    }
    for (const [tile, copies] of byTile) {
      if (copies.length > 1) {
        violations.push({ type: 'duplicate', line: i < m.size ? 'row' : 'col', index: i % m.size, tile, cells: copies });
      }
    }
  });

  const solved = violations.length === 0 && tiles.every((t) => t !== null);
  return { violations, solved, tiles, compatible: true };
}
