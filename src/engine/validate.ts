import type { Puzzle } from './generator';
import { getModel } from './model';
import { DIRS, hasArm, opposite, type Dir, type Tile } from './tiles';

export type Arm = 'ghost' | 'pipe' | 'none';
/** Arm states in N, E, S, W order. */
export type ArmQuad = readonly [Arm, Arm, Arm, Arm];

export type PlayerCell = { kind: 'given'; tile: Tile } | { kind: 'arms'; arms: ArmQuad };
/** One entry per cell, row-major. */
export type PlayerBoard = readonly PlayerCell[];

export interface ArmRef {
  cell: number;
  dir: Dir;
}

export type Violation =
  | { type: 'mismatch'; a: ArmRef; b: ArmRef }
  | { type: 'duplicate'; line: 'row' | 'col'; index: number; tile: Tile; cells: number[] }
  | { type: 'not-allowed'; cell: number; tile: Tile }
  | { type: 'given-changed'; cell: number; given: Tile };

export interface Validation {
  violations: Violation[];
  solved: boolean;
  /** False when the board does not have one cell per puzzle cell (stale saved progress). Nothing else is checked then. */
  compatible: boolean;
}

export function armsFromTile(t: Tile): ArmQuad {
  return DIRS.map((d) => (hasArm(t, d) ? 'pipe' : 'none')) as unknown as ArmQuad;
}

/** The tile a cell shows, or null while any arm is still ghosted. */
export function finishedTile(cell: PlayerCell): Tile | null {
  if (cell.kind === 'given') return cell.tile;
  let t = 0;
  for (const d of DIRS) {
    const a = cell.arms[d];
    if (a === 'ghost') return null;
    if (a === 'pipe') t |= 1 << d;
  }
  return t;
}

function armOf(cell: PlayerCell, d: Dir): Arm {
  return cell.kind === 'given' ? (hasArm(cell.tile, d) ? 'pipe' : 'none') : cell.arms[d];
}

export function validate(puzzle: Puzzle, board: PlayerBoard): Validation {
  const m = getModel(puzzle.size, puzzle.tiles);
  if (board.length !== m.cells) return { violations: [], solved: false, compatible: false };
  const violations: Violation[] = [];

  // Every adjacent pair is visited once, from its south or east side.
  for (let cell = 0; cell < m.cells; cell++) {
    for (const d of [1, 2] as const) {
      const other = m.neighbour[cell * 4 + d]!;
      const here = armOf(board[cell]!, d);
      const there = armOf(board[other]!, opposite(d));
      if (here !== 'ghost' && there !== 'ghost' && here !== there) {
        violations.push({ type: 'mismatch', a: { cell, dir: d }, b: { cell: other, dir: opposite(d) } });
      }
    }
  }

  const tiles = board.map(finishedTile);
  tiles.forEach((tile, cell) => {
    const given = puzzle.givens[cell];
    if (given !== null && given !== undefined && tile !== given) violations.push({ type: 'given-changed', cell, given });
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
  return { violations, solved, compatible: true };
}
