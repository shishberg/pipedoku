import { getModel, initialCandidates, lowestBitIndex, neighbourFit, type Model } from './model';
import type { Rng } from './rng';
import { popcount, type Tile } from './tiles';

export interface SolverSpec {
  size: number;
  tiles: readonly Tile[];
}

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
    if (!m.hiddenApplies) return true;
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
}

function dfs(s: Search, cands: Uint16Array): void {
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
    if (s.found >= s.limit) return;
  }
}

function run(spec: SolverSpec, givens: readonly (Tile | null)[], limit: number, rng: Rng | null): Search {
  const m = getModel(spec.size, spec.tiles);
  const s: Search = { m, ws: newWorkspace(m), limit, found: 0, rng, first: null };
  const cands = initialCandidates(m, givens);
  if (cands === null) return s;
  for (let i = 0; i < m.cells; i++) enqueue(s.ws, i);
  if (propagate(m, s.ws, cands)) dfs(s, cands);
  return s;
}

/** Counts solutions, stopping at `limit`. Use limit 2 to test uniqueness. */
export function countSolutions(spec: SolverSpec, givens: readonly (Tile | null)[], limit: number): number {
  return run(spec, givens, limit, null).found;
}

/** A uniformly-ordered random full solution, or null when none exists. */
export function randomSolution(spec: SolverSpec, rng: Rng): Tile[] | null {
  const s = run(spec, new Array<Tile | null>(spec.size * spec.size).fill(null), 1, rng);
  if (s.first === null) return null;
  return Array.from(s.first, (mask) => s.m.tiles[lowestBitIndex(mask)]!);
}
