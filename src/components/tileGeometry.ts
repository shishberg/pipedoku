import { rotate, type Dir, type Tile, type TileClass } from '../engine/tiles';

/** Where an arm's body starts, measured from the top edge of the 100x100 box. Stubs end in a rounded cap short of the centre. */
export const armStart = (cls: TileClass | 'draft'): number => (cls === 'stub' ? 38 : 50);

/** Quarter turns that take the canonical north+east elbow to this tile. */
export const elbowTurns = (tile: Tile): number => [0, 1, 2, 3].find((r) => rotate(3, r) === tile) ?? 0;

export interface Line { x1: number; y1: number; x2: number; y2: number }

/** Highlight along an arm, always on the left of a vertical arm and the top of a horizontal one (light from the top-left). */
export function armShine(d: Dir, armStart: number): Line {
  const near = armStart - 6;
  switch (d) {
    case 0: return { x1: 42, y1: near, x2: 42, y2: 16 };
    case 2: return { x1: 42, y1: 100 - near, x2: 42, y2: 84 };
    case 1: return { x1: 100 - near, y1: 42, x2: 84, y2: 42 };
    default: return { x1: near, y1: 42, x2: 16, y2: 42 };
  }
}

/** Highlight on a collar's top edge (N, S) or left edge (E, W). The collar is 11 thick, or 14 when fixed. */
export function collarShine(d: Dir, fixed: boolean): Line {
  const inset = 3.5;
  const [thick, gap, half] = fixed ? [14, 1, 26] : [11, 2, 20];
  const along = [50 - half, 50 + half] as const;
  const edge = (d === 0 || d === 3 ? gap : 100 - gap - thick) + inset;
  return d === 0 || d === 2
    ? { x1: along[0], y1: edge, x2: along[1], y2: edge }
    : { x1: edge, y1: along[0], x2: edge, y2: along[1] };
}

/** Centreline of the canonical north+east elbow over the highlight's span. */
export const ELBOW_SHINE_PATH = 'M51.1 10.4 A50 50 0 0 0 89.6 48.9';

/** Transform for the elbow highlight: turn with the elbow, then shift 8 up and left so it sits on the top or left side. */
export const elbowShine = (turns: number): string => `translate(-8 -8) rotate(${turns * 90} 50 50)`;
