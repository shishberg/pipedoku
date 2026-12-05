import { neighbourTable } from '../engine/model';
import { DIRS, hasArm, opposite, type Dir, type Tile } from '../engine/tiles';


export interface Wave {
  /** Pipe distance from the start for each cell, or -1 for a cell without pipes. */
  dist: number[];
  /** The arm each cell is filled through, pointing at the cell it was filled from. Null at the start of each network. */
  entry: (Dir | null)[];
  /** The largest distance. */
  max: number;
}


/** Wrapped Manhattan distance between two cells. */
function gap(size: number, a: number, b: number): number {
  const dx = Math.abs((a % size) - (b % size));
  const dy = Math.abs(Math.floor(a / size) - Math.floor(b / size));
  return Math.min(dx, size - dx) + Math.min(dy, size - dy);
}

/**
 * How water spreads through a solved board from `start`, one step per pipe joint, wrapping at the edges.
 * Pipe networks the start cannot reach are flooded afterwards, each from its cell nearest the start.
 */
export function waterWave(size: number, tiles: readonly Tile[], start: number): Wave {
  const neighbours = neighbourTable(size);
  const dist = tiles.map(() => -1);
  const entry = tiles.map((): Dir | null => null);
  let max = 0;

  const flood = (root: number, base: number): void => {
    dist[root] = base;
    const queue = [root];
    for (let head = 0; head < queue.length; head++) {
      const cell = queue[head]!;
      for (const dir of DIRS) {
        const next = neighbours[cell * 4 + dir]!;
        if (dist[next] !== -1 || !hasArm(tiles[cell]!, dir) || !hasArm(tiles[next]!, opposite(dir))) continue;
        dist[next] = dist[cell]! + 1;
        entry[next] = opposite(dir);
        max = Math.max(max, dist[next]!);
        queue.push(next);
      }
    }
  };

  if (tiles[start] !== 0) flood(start, 0);
  for (;;) {
    let root = -1;
    for (let i = 0; i < tiles.length; i++) {
      if (dist[i] === -1 && tiles[i] !== 0 && (root === -1 || gap(size, i, start) < gap(size, root, start))) root = i;
    }
    if (root === -1) break;
    flood(root, max + 1);
    max = Math.max(max, dist[root]!);
  }
  return { dist, entry, max };
}

/** For each empty tile, the step at which water passes its row or column. Null for tiles with pipes. */
export function rippleSteps(size: number, tiles: readonly Tile[], dist: readonly number[]): (number | null)[] {
  return tiles.map((tile, cell) => {
    if (tile !== 0) return null;
    let nearest = Infinity;
    for (let i = 0; i < size; i++) {
      for (const other of [Math.floor(cell / size) * size + i, i * size + (cell % size)]) {
        if (dist[other]! >= 0) nearest = Math.min(nearest, dist[other]!);
      }
    }
    return (Number.isFinite(nearest) ? nearest : 0) + 1;
  });
}

export interface Timeline {
  reduced: boolean;
  /** Milliseconds each cell takes to fill. */
  step: number;
  /** When the water has filled everything. */
  waterEnd: number;
  bounceStart: number;
  /** Delay between one diagonal of tiles starting to bounce and the next. */
  stagger: number;
  bounceDuration: number;
  /** When the check mark pops and the confetti bursts. */
  celebrateAt: number;
  total: number;
}

const WATER_BUDGET = 1500;
const MAX_STEP = 120;
const STAGGER = 22;
const BOUNCE = 420;

/** The diagonal a cell sits on: the bounce starts on one diagonal after another from the top-left. */
const diagonal = (cell: number, size: number): number => (cell % size) + Math.floor(cell / size);

/** The win sequence: water, then a staggered bounce, then the celebration. Reduced motion is one short fade. */
export function winTimeline(maxDist: number, size: number, reduced: boolean): Timeline {
  if (reduced) {
    return { reduced, step: 0, waterEnd: 0, bounceStart: 0, stagger: 0, bounceDuration: 0, celebrateAt: 450, total: 450 };
  }
  const step = Math.min(MAX_STEP, Math.floor(WATER_BUDGET / (maxDist + 2)));
  const waterEnd = step * (maxDist + 2);
  const bounceStart = waterEnd + 60;
  const bounceEnd = bounceStart + STAGGER * diagonal(size * size - 1, size) + BOUNCE;
  const celebrateAt = bounceEnd - 260;
  return { reduced, step, waterEnd, bounceStart, stagger: STAGGER, bounceDuration: BOUNCE, celebrateAt, total: bounceEnd };
}

/** How a solved cell looks: its water, and its bounce when the win is playing. */
export interface CellWin {
  /** False draws only the finished water. */
  animate: boolean;
  /** Milliseconds each cell takes to fill, and when this cell starts. */
  step: number;
  delay: number;
  /** The arm the water arrives through, or null where it starts. */
  entry: Dir | null;
  /** For an empty tile, the step at which its splash happens. */
  ripple: number | null;
  bounce: { delay: number; duration: number } | null;
}

/** What the board needs to draw a win: every cell's look, and the timing the celebration follows. */
export interface WinView {
  animate: boolean;
  cells: CellWin[];
  timeline: Timeline;
}

/**
 * The win of a solved board whose cells hold `tiles`, with the water starting at `start`. Without `animate` it is the finished
 * state with no motion. Reduced motion keeps the water but drops the fill timing and the bounce.
 */
export function winView(size: number, tiles: readonly Tile[], start: number, animate: boolean, reducedMotion: boolean): WinView {
  const wave = waterWave(size, tiles, start);
  const ripples = rippleSteps(size, tiles, wave.dist);
  const timeline = winTimeline(wave.max, size, !animate || reducedMotion);
  const moving = !timeline.reduced;
  const cells = tiles.map((_, cell): CellWin => ({
    animate,
    step: timeline.step,
    delay: moving ? Math.max(wave.dist[cell]!, 0) * timeline.step : 0,
    entry: wave.entry[cell] ?? null,
    ripple: ripples[cell] ?? null,
    bounce: moving ? { delay: timeline.bounceStart + diagonal(cell, size) * timeline.stagger, duration: timeline.bounceDuration } : null,
  }));
  return { animate, cells, timeline };
}
