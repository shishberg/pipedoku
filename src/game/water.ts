import { getModel } from '../engine/model';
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
  const neighbours = getModel(size, []).neighbour;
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

/** The win sequence: water, then a staggered bounce, then the celebration. Reduced motion is one short fade. */
export function winTimeline(maxDist: number, size: number, reduced: boolean): Timeline {
  if (reduced) {
    return { reduced, step: 0, waterEnd: 0, bounceStart: 0, stagger: 0, bounceDuration: 0, celebrateAt: 450, total: 450 };
  }
  const step = Math.min(MAX_STEP, Math.floor(WATER_BUDGET / (maxDist + 2)));
  const waterEnd = step * (maxDist + 2);
  const bounceStart = waterEnd + 60;
  const bounceEnd = bounceStart + STAGGER * 2 * (size - 1) + BOUNCE;
  const celebrateAt = bounceEnd - 260;
  return { reduced, step, waterEnd, bounceStart, stagger: STAGGER, bounceDuration: BOUNCE, celebrateAt, total: bounceEnd };
}

/** What the board needs to draw a win: the water's route, the empty tiles' splashes, and the timing. */
export interface WinView {
  /** False shows the finished state with no motion. */
  animate: boolean;
  wave: Wave;
  ripples: (number | null)[];
  timeline: Timeline;
}
