import { rotate, type Tile, type TileClass } from '../engine/tiles';

/** Where an arm's body starts, measured from the top edge of the 100x100 box. Stubs end in a rounded cap short of the centre. */
export const armStart = (cls: TileClass | 'draft'): number => (cls === 'stub' ? 38 : 50);

/** Quarter turns that take the canonical north+east elbow to this tile. */
export const elbowTurns = (tile: Tile): number => [0, 1, 2, 3].find((r) => rotate(3, r) === tile) ?? 0;
