import { rotate, type Dir, type Tile, type TileClass } from '../engine/tiles';

/** How far past the centre an arm starts, so opposite arms overlap there. */
export const OVERLAP = 0.6;

/**
 * How far each layer of an arm runs past the cell edge, so the pipes of two adjacent cells overlap with no seam. The layers
 * run further the higher they are painted: the next cell repaints this cell's pipe from its own overrun, and a layer that
 * starts short of the one above it never shows its anti-aliased edge (ink would otherwise leave a dark hairline). Each step
 * is about one device pixel at the smallest cell size, so the edge pixels of the next cell's background cannot show either.
 */
export const OVERRUN = { outline: 0.8, body: 1.6, shine: 2.4, wet: 3.2, core: 4 } as const;

/** A stub's sleeve cap for a north arm, in the 100x100 box: wider than the pipe and across its end. Turn it for the other arms. */
export const CAP = { x: 21, y: 37, width: 58, height: 23, rx: 6 } as const;
/** The cap's thin highlight sits this far in from the cap's top or left edge, and stops this far short of its ends. */
const CAP_SHINE_INSET = 3.5;
const CAP_SHINE_MARGIN = 7;
/** The water in a stub stops this far short of the cap. */
const CAP_WATER_GAP = 4;
/** Where a stub's water ends, measured from the edge it enters by. */
export const STUB_WATER_END = CAP.y - CAP_WATER_GAP;

/**
 * Where an arm's body starts, measured from the top edge of the 100x100 box. A stub runs to the middle of its sleeve cap,
 * which hides the end. A draft arm stops at the centre. Any other arm starts just past the centre, to overlap its opposite.
 */
export const armStart = (cls: TileClass | 'draft'): number =>
  cls === 'stub' ? CAP.y + CAP.height / 2 : cls === 'draft' ? 50 : 50 + OVERLAP;

/** A pipe body's thickness: the stroke width of `.body` in TileArt. */
export const PIPE_WIDTH = 36;

export interface Rect { x: number; y: number; width: number; height: number }

/**
 * The body of a draft arm in the 100x100 box: from the cell centre to just past the edge, a pipe body wide, with a flat end at
 * the centre. It is a rectangle, so a hover hint can fill it as one shape. `grow` widens it on both sides and at the centre end
 * (not at the cell edge, where the next cell's half continues it), for an outline.
 */
export function armBand(d: Dir, grow = 0): Rect {
  const lo = 50 - PIPE_WIDTH / 2 - grow;
  const thick = PIPE_WIDTH + 2 * grow;
  const reach = 50 + OVERRUN.outline + grow;
  switch (d) {
    case 0: return { x: lo, y: -OVERRUN.outline, width: thick, height: reach };
    case 2: return { x: lo, y: 50 - grow, width: thick, height: reach };
    case 1: return { x: 50 - grow, y: lo, width: reach, height: thick };
    default: return { x: -OVERRUN.outline, y: lo, width: reach, height: thick };
  }
}

/** Quarter turns that take the canonical north+east elbow to this tile. */
export const elbowTurns = (tile: Tile): number => [0, 1, 2, 3].find((r) => rotate(3, r) === tile) ?? 0;

export interface Line { x1: number; y1: number; x2: number; y2: number }

/** Line positions of the highlights: always on the left of a vertical arm and the top of a horizontal one (light from the top-left). */
const SHINE = 42;
/** A joined arm's highlight runs this far past the highlight line, so it overlaps the highlight of the arm it meets. */
const SHINE_REACH = 3;

/**
 * Highlight along an arm, from past the cell edge to where the arm ends. A joined arm (one that meets another arm in the middle)
 * runs a little past the highlight line instead, so the highlights overlap with no gap.
 */
export function armShine(d: Dir, armStart: number, joined: boolean): Line {
  const reach = joined ? SHINE + SHINE_REACH : armStart;
  const far = joined ? SHINE - SHINE_REACH : 100 - armStart;
  switch (d) {
    case 0: return { x1: SHINE, y1: -OVERRUN.shine, x2: SHINE, y2: reach };
    case 2: return { x1: SHINE, y1: 100 + OVERRUN.shine, x2: SHINE, y2: far };
    case 1: return { x1: 100 + OVERRUN.shine, y1: SHINE, x2: far, y2: SHINE };
    default: return { x1: -OVERRUN.shine, y1: SHINE, x2: reach, y2: SHINE };
  }
}

/** Thin highlight on a sleeve cap's top edge (N, S) or left edge (E, W), in screen space. */
export function capShine(d: Dir): Line {
  const from = CAP.x + CAP_SHINE_MARGIN;
  const to = CAP.x + CAP.width - CAP_SHINE_MARGIN;
  // Distance from the cell edge to the cap's near and far faces, then the top or left face in screen space.
  const nearFace = CAP.y;
  const farFace = CAP.y + CAP.height;
  const at = d === 0 || d === 3 ? nearFace + CAP_SHINE_INSET : 100 - farFace + CAP_SHINE_INSET;
  return d === 0 || d === 2 ? { x1: from, y1: at, x2: to, y2: at } : { x1: at, y1: from, x2: at, y2: to };
}

/** The elbow's centreline is a quarter circle about the cell corner. */
const ELBOW_RADIUS = 50;
/** Angles (degrees, about the corner) of the two ends of the elbow's centreline: at the north edge and at the east edge. */
const ELBOW_START = 180;
const ELBOW_END = 90;
/** The water fills the elbow as two halves that overlap between these angles. */
export const ELBOW_HALVES = [
  { from: ELBOW_START, to: 130 },
  { from: 140, to: ELBOW_END },
] as const;

const round = (n: number): number => Math.round(n * 100) / 100;
const onArc = (deg: number): string => {
  const rad = (deg * Math.PI) / 180;
  return `${round(100 + ELBOW_RADIUS * Math.cos(rad))} ${round(ELBOW_RADIUS * Math.sin(rad))}`;
};

/**
 * The north+east elbow's centreline between two angles, in the 100x100 box. A path that reaches an end of the elbow
 * carries on in a straight line `overrun` past the cell edge there.
 */
export function elbowPath(overrun: number, half: { from: number; to: number } = { from: ELBOW_START, to: ELBOW_END }): string {
  const lead = half.from === ELBOW_START ? `M${ELBOW_RADIUS} -${overrun} V0` : `M${onArc(half.from)}`;
  const tail = half.to === ELBOW_END ? ` H${100 + overrun}` : '';
  return `${lead} A${ELBOW_RADIUS} ${ELBOW_RADIUS} 0 0 0 ${onArc(half.to)}${tail}`;
}

/**
 * The elbow's highlight in screen space, from the neighbouring arm's highlight line at one cell edge (x=42 on a north or south
 * edge, y=42 on an east or west edge) to the other. It is a quarter ellipse about the elbow's corner, with straight overlaps past the edges.
 * An arm highlight at x=42 is 42 from the cell's west edge and 58 from its east edge, which gives the ellipse radii.
 */
export function elbowShinePath(turns: number): string {
  const o = OVERRUN.shine;
  const near = SHINE;
  const far = 100 - SHINE;
  switch (((turns % 4) + 4) % 4) {
    case 0: return `M${SHINE} -${o} V0 A${far} ${near} 0 0 0 100 ${SHINE} H${100 + o}`;
    case 1: return `M${100 + o} ${SHINE} H100 A${far} ${far} 0 0 0 ${SHINE} 100 V${100 + o}`;
    case 2: return `M-${o} ${SHINE} H0 A${near} ${far} 0 0 1 ${SHINE} 100 V${100 + o}`;
    default: return `M${SHINE} -${o} V0 A${near} ${near} 0 0 1 0 ${SHINE} H-${o}`;
  }
}
