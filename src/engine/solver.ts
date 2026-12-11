import { getModel, initialCandidates, lowestBitIndex, neighbourFit, type Model } from './model';
import type { Grid } from './puzzle';
import type { Rng } from './rng';
import { popcount, type Tile } from './tiles';

interface Workspace {
  queue: Int32Array;
  inQueue: Uint8Array;
  head: number;
  count: number;
}

function newWorkspace(m: Model): Workspace {
  return { queue: new Int32Array(m.cells), inQueue: new Uint8Array(m.cells), head: 0, count: 0 };
}

function enqueue(ws: Workspace, cell: number): void {
  if (ws.inQueue[cell]) return;
  ws.inQueue[cell] = 1;
  ws.queue[(ws.head + ws.count) % ws.queue.length] = cell;
  ws.count++;
}

/** Narrows a cell's candidates. Returns false when it empties. */
function restrict(ws: Workspace, cands: Uint16Array, cell: number, next: number): boolean {
  if (next === cands[cell]) return true;
  if (next === 0) return false;
  cands[cell] = next;
  enqueue(ws, cell);
  return true;
}

/** Edge matching, row/column distinctness and hidden singles to a fixpoint. False on contradiction. */
function propagate(m: Model, ws: Workspace, cands: Uint16Array): boolean {
  for (;;) {
    while (ws.count > 0) {
      const c = ws.queue[ws.head]!;
      ws.head = (ws.head + 1) % ws.queue.length;
      ws.count--;
      ws.inQueue[c] = 0;
      const mask = cands[c]!;
      for (let d = 0; d < 4; d++) {
        const nb = m.neighbour[c * 4 + d]!;
        const fit = neighbourFit(m, mask, d);
        if (fit >= 0 && !restrict(ws, cands, nb, cands[nb]! & fit)) return false;
      }
      if ((mask & (mask - 1)) === 0) {
        const ps = m.peers[c]!;
        for (let i = 0; i < ps.length; i++) {
          const p = ps[i]!;
          if (cands[p]! & mask && !restrict(ws, cands, p, cands[p]! & ~mask)) return false;
        }
      }
    }
    let changed = false;
    for (const line of m.lines) {
      let once = 0;
      let twice = 0;
      for (let i = 0; i < line.length; i++) {
        const v = cands[line[i]!]!;
        twice |= once & v;
        once |= v;
      }
      if (once !== m.full) return false;
      const unique = once & ~twice;
      if (unique === 0) continue;
      for (let i = 0; i < line.length; i++) {
        const cell = line[i]!;
        const hit = cands[cell]! & unique;
        if (hit !== 0 && hit !== cands[cell]) {
          if ((hit & (hit - 1)) !== 0) return false;
          cands[cell] = hit;
          enqueue(ws, cell);
          changed = true;
        }
      }
    }
    if (!changed) return true;
  }
}

interface Search {
  m: Model;
  ws: Workspace;
  limit: number;
  found: number;
  rng: Rng | null;
  first: Uint16Array | null;
  nodes: number;
  /** The search gives up once it has visited this many nodes. */
  maxNodes: number;
}

function dfs(s: Search, cands: Uint16Array): void {
  if (++s.nodes > s.maxNodes) return;
  const m = s.m;
  let best = -1;
  let bestCount = 99;
  for (let i = 0; i < m.cells; i++) {
    const v = cands[i]!;
    if ((v & (v - 1)) === 0) continue;
    const pc = popcount(v);
    if (pc < bestCount) {
      bestCount = pc;
      best = i;
      if (pc === 2) break;
    }
  }
  if (best < 0) {
    s.found++;
    if (s.first === null) s.first = cands.slice();
    return;
  }
  const bits: number[] = [];
  for (let v = cands[best]!; v; v &= v - 1) bits.push(v & -v);
  const order = s.rng ? s.rng.shuffle(bits) : bits;
  for (const bit of order) {
    const child = cands.slice();
    child[best] = bit;
    s.ws.head = 0;
    s.ws.count = 0;
    s.ws.inQueue.fill(0);
    enqueue(s.ws, best);
    if (propagate(m, s.ws, child)) dfs(s, child);
    if (s.found >= s.limit || s.nodes > s.maxNodes) return;
  }
}

function runFrom(m: Model, cands: Uint16Array | null, limit: number, rng: Rng | null, maxNodes = Infinity): Search {
  const s: Search = { m, ws: newWorkspace(m), limit, found: 0, rng, first: null, nodes: 0, maxNodes };
  if (cands === null) return s;
  for (let i = 0; i < m.cells; i++) enqueue(s.ws, i);
  if (propagate(m, s.ws, cands)) dfs(s, cands);
  return s;
}

function run(spec: Grid, givens: readonly (Tile | null)[], limit: number, rng: Rng | null, maxNodes = Infinity): Search {
  const m = getModel(spec);
  return runFrom(m, initialCandidates(m, givens), limit, rng, maxNodes);
}

/** Counts solutions, stopping at `limit`. Use limit 2 to test uniqueness. */
export function countSolutions(spec: Grid, givens: readonly (Tile | null)[], limit: number): number {
  return run(spec, givens, limit, null).found;
}

/** A uniformly-ordered random full solution, or null when none exists. */
export function randomSolution(spec: Grid, rng: Rng): Tile[] | null {
  const s = run(spec, new Array<Tile | null>(spec.size * spec.size).fill(null), 1, rng);
  if (s.first === null) return null;
  return Array.from(s.first, (mask) => s.m.tiles[lowestBitIndex(mask)]!);
}

/**
 * One random full solution that keeps `givens`, or null when there is none or the search visits more than `maxNodes` nodes first.
 * The node count, not a clock, bounds the work, so the result depends only on the rng.
 */
export function randomCompletion(spec: Grid, givens: readonly (Tile | null)[], rng: Rng, maxNodes: number): Tile[] | null {
  const s = run(spec, givens, 1, rng, maxNodes);
  return s.first === null ? null : Array.from(s.first, (mask) => s.m.tiles[lowestBitIndex(mask)]!);
}

/**
 * One random full solution in which every cell's arms selected by the bitmask `keep` (north 1, east 2, south 4, west 8) equal those of
 * `grid`, or null when there is none or the search visits more than `maxNodes` nodes first. Cells may change tile whenever the kept
 * arms allow it. The node count, not a clock, bounds the work, so the result depends only on the rng.
 */
export function randomCompletionKeeping(spec: Grid, grid: readonly Tile[], keep: number, rng: Rng, maxNodes: number): Tile[] | null {
  const m = getModel(spec);
  const cands = new Uint16Array(m.cells);
  for (let i = 0; i < m.cells; i++) {
    const want = grid[i]! & keep;
    for (let t = 0; t < m.tiles.length; t++) if ((m.tiles[t]! & keep) === want) cands[i]! |= 1 << t;
  }
  const s = runFrom(m, cands, 1, rng, maxNodes);
  return s.first === null ? null : Array.from(s.first, (mask) => s.m.tiles[lowestBitIndex(mask)]!);
}
