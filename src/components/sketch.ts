/**
 * Hand-drawn wobble for the pencil marks (the unfinished pipe and the walls). Every offset is a function of the point's
 * position on the board, not of the cell it is drawn in: two cells that share an edge compute the same offset for the same
 * point, so their lines still meet, and a redraw never makes a line jump.
 */
import { PIPE_WIDTH } from './tileGeometry';
import type { Dir } from '../engine/tiles';

export interface Pt { x: number; y: number }

/** The largest offset on either axis, in cell units (a cell is 100 wide). */
export const AMPLITUDE = 1.75;
/** The noise lattice. It divides the board's width, so the pattern repeats exactly across the wrap. */
const LATTICE = 12.5;
/** Segments are cut into pieces about this long, each vertex moving on its own. */
const STEP = 9;
/** The fill of a pipe runs this far past the cell edge, so the neighbour's copy overlaps it with no seam. */
const BLEED = 1;

const hash = (ix: number, iy: number, channel: number): number => {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1) ^ Math.imul(channel + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x80000000 - 1;
};

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Smooth value noise in [-1, 1] that repeats every `period` lattice steps. */
function noise(x: number, y: number, period: number, channel: number): number {
  const gx = x / LATTICE;
  const gy = y / LATTICE;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const tx = smooth(gx - x0);
  const ty = smooth(gy - y0);
  const at = (ix: number, iy: number): number => hash(((ix % period) + period) % period, ((iy % period) + period) % period, channel);
  const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
  const bottom = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
  return top * (1 - ty) + bottom * ty;
}

/** The offset of the board point (x, y), on a board `span` units wide. */
export function jitter(x: number, y: number, span: number): Pt {
  const period = Math.round(span / LATTICE);
  return { x: noise(x, y, period, 0) * AMPLITUDE, y: noise(x, y, period, 1) * AMPLITUDE };
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

/** Cell-local points, cut into pieces and moved by the jitter of where they sit on the board. `origin` is the cell's top-left corner. */
function sketch(points: readonly Pt[], origin: Pt, span: number): Pt[] {
  const out: Pt[] = [];
  const put = (p: Pt): void => {
    const j = jitter(origin.x + p.x, origin.y + p.y, span);
    out.push({ x: r2(p.x + j.x), y: r2(p.y + j.y) });
  };
  points.forEach((p, i) => {
    const prev = points[i - 1];
    if (prev !== undefined) {
      const pieces = Math.max(1, Math.ceil(Math.hypot(p.x - prev.x, p.y - prev.y) / STEP));
      for (let k = 1; k < pieces; k++) put({ x: prev.x + ((p.x - prev.x) * k) / pieces, y: prev.y + ((p.y - prev.y) * k) / pieces });
    }
    put(p);
  });
  return out;
}

const line = (pts: readonly Pt[]): string => `M${pts.map((p) => `${p.x} ${p.y}`).join('L')}`;

const LO = 50 - PIPE_WIDTH / 2;
const HI = 50 + PIPE_WIDTH / 2;
/** Quarter turns about the cell centre. */
const turned = (p: Pt, d: number): Pt => {
  let { x, y } = p;
  for (let i = 0; i < d; i++) [x, y] = [100 - y, x];
  return { x, y };
};

/**
 * The outline of the pipes drawn so far in a cell, as a closed ring in cell-local coordinates going clockwise. A lone arm
 * stops flat at the centre (the hatched body closes there, but `draftOutline` leaves that end unstroked). Two or more arms meet in a square middle. The ring's edges along the cell edge are where an arm
 * leaves the cell.
 */
function ring(mask: number): Pt[] {
  const arms = [0, 1, 2, 3].filter((d) => (mask & (1 << d)) !== 0);
  if (arms.length === 0) return [];
  if (arms.length === 1) {
    const north = [{ x: LO, y: 0 }, { x: LO, y: 50 }, { x: HI, y: 50 }, { x: HI, y: 0 }];
    return north.map((p) => turned(p, arms[0]!));
  }
  const corners = [{ x: LO, y: LO }, { x: HI, y: LO }, { x: HI, y: HI }, { x: LO, y: HI }];
  const out: Pt[] = [];
  for (let d = 0; d < 4; d++) {
    out.push(corners[d]!);
    if (arms.includes(d)) out.push(turned({ x: LO, y: 0 }, d), turned({ x: HI, y: 0 }, d));
  }
  return out;
}

const onSameEdge = (a: Pt, b: Pt): boolean =>
  (a.x === b.x && (a.x === 0 || a.x === 100)) || (a.y === b.y && (a.y === 0 || a.y === 100));

/**
 * The pencil line round the pipes of a cell: open chains that stop at the cell edge, to join the neighbour's. A lone arm's
 * inner end is left open too, so its outline is two chains, one per side, each running from the cell edge to the centre line.
 */
export function draftOutline(mask: number, origin: Pt, span: number): string {
  const pts = ring(mask);
  if (pts.length === 0) return '';
  const n = pts.length;
  const lone = [0, 1, 2, 3].filter((d) => (mask & (1 << d)) !== 0).length === 1;
  // In a lone arm's ring the centre end is the segment from point 1 to point 2.
  const open = (i: number): boolean => (lone && i === 1) || onSameEdge(pts[i]!, pts[(i + 1) % n]!);
  const first = Array.from({ length: n }, (_, i) => i).find(open)!;
  const chains: Pt[][] = [];
  let chain: Pt[] = [];
  for (let k = 1; k <= n; k++) {
    const i = (first + k) % n;
    chain.push(pts[i]!);
    if (open(i)) {
      if (chain.length > 1) chains.push(chain);
      chain = [];
    }
  }
  if (chain.length > 1) chains.push(chain);
  return chains.map((c) => line(sketch(c, origin, span))).join('');
}

/** Which way is out of the cell, for an open end along `a`-`b`. */
const outward = (a: Pt, b: Pt): Pt => {
  if (a.x === b.x) return { x: a.x === 0 ? -BLEED : BLEED, y: 0 };
  return { x: 0, y: a.y === 0 ? -BLEED : BLEED };
};

/** The shape the hatching fills: the same ring as the outline, closed, with the open ends running a little past the cell edge. */
export function draftBody(mask: number, origin: Pt, span: number): string {
  const pts = ring(mask);
  if (pts.length === 0) return '';
  const out: Pt[] = [];
  pts.forEach((p, i) => {
    const next = pts[(i + 1) % pts.length]!;
    if (onSameEdge(p, next)) {
      const o = outward(p, next);
      const [a] = sketch([p], origin, span);
      const [b] = sketch([next], origin, span);
      out.push(a!, { x: r2(a!.x + o.x), y: r2(a!.y + o.y) }, { x: r2(b!.x + o.x), y: r2(b!.y + o.y) });
    } else {
      out.push(...sketch([p, next], origin, span).slice(0, -1));
    }
  });
  return `${line(out)}Z`;
}

/** The pencil line across an arm near the cell edge that says "no pipe here". */
export function wallMark(dir: Dir, origin: Pt, span: number): string {
  const north = [{ x: 27, y: 7.5 }, { x: 73, y: 7.5 }];
  return line(sketch(north.map((p) => turned(p, dir)), origin, span));
}
