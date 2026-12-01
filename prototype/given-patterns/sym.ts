import { getModel, neighbourFit } from '../../src/engine/model';
import type { Rng } from '../../src/engine/rng';
import { hasTranslationSymmetry } from '../../src/engine/symmetry';
import { popcount, rotate, type Tile } from '../../src/engine/tiles';

/** One group element: where it sends each cell, and how it maps arm masks. */
export interface Elem {
  perm: Int32Array;
  tau: Uint8Array;
}

export type SymKind = 'rot180' | 'rot90' | 'mlr' | 'diag' | 'both' | 'd4';

const swapEW = (t: number): number => (t & 5) | (t & 2 ? 8 : 0) | (t & 8 ? 2 : 0);
const swapNS = (t: number): number => (t & 10) | (t & 1 ? 4 : 0) | (t & 4 ? 1 : 0);
const transpose = (t: number): number => (t & 1 ? 8 : 0) | (t & 8 ? 1 : 0) | (t & 2 ? 4 : 0) | (t & 4 ? 2 : 0);

type Sigma = (r: number, c: number, n: number) => [number, number];
interface Gen {
  sigma: Sigma;
  tau: (t: number) => number;
}

const GEN: Record<string, Gen> = {
  rot180: { sigma: (r, c, n) => [n - 1 - r, n - 1 - c], tau: (t) => rotate(t, 2) },
  // (r-1,c) maps to (c,N-r): the north neighbour goes to the east neighbour, so arms turn clockwise.
  rot90: { sigma: (r, c, n) => [c, n - 1 - r], tau: (t) => rotate(t, 1) },
  mlr: { sigma: (r, c, n) => [r, n - 1 - c], tau: swapEW },
  mtb: { sigma: (r, c, n) => [n - 1 - r, c], tau: swapNS },
  diag: { sigma: (r, c) => [c, r], tau: transpose },
};

const GENS: Record<SymKind, string[]> = {
  rot180: ['rot180'],
  rot90: ['rot90'],
  mlr: ['mlr'],
  diag: ['diag'],
  both: ['mlr', 'mtb'],
  d4: ['rot90', 'mlr'],
};

/** All group elements, including the identity, by closure under the generators. */
export function makeGroup(kind: SymKind, n: number): Elem[] {
  const cells = n * n;
  const gens = GENS[kind].map((g) => {
    const perm = new Int32Array(cells);
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        const [r2, c2] = GEN[g]!.sigma(r, c, n);
        perm[r * n + c] = r2 * n + c2;
      }
    const tau = Uint8Array.from({ length: 16 }, (_, t) => GEN[g]!.tau(t));
    return { perm, tau };
  });
  const id: Elem = { perm: Int32Array.from({ length: cells }, (_, i) => i), tau: Uint8Array.from({ length: 16 }, (_, t) => t) };
  const seen = new Map<string, Elem>([[id.perm.join(','), id]]);
  const queue = [id];
  while (queue.length) {
    const e = queue.shift()!;
    for (const g of gens) {
      const perm = new Int32Array(cells);
      for (let i = 0; i < cells; i++) perm[i] = g.perm[e.perm[i]!]!;
      const key = perm.join(',');
      if (seen.has(key)) continue;
      const tau = new Uint8Array(16);
      for (let t = 0; t < 16; t++) tau[t] = g.tau[e.tau[t]!]!;
      const ne = { perm, tau };
      seen.set(key, ne);
      queue.push(ne);
    }
  }
  return [...seen.values()];
}

/** Cell orbits under the group. */
export function orbits(group: Elem[], cells: number): number[][] {
  const seen = new Uint8Array(cells);
  const out: number[][] = [];
  for (let i = 0; i < cells; i++) {
    if (seen[i]) continue;
    const orb = [...new Set(group.map((e) => e.perm[i]!))];
    for (const j of orb) seen[j] = 1;
    out.push(orb);
  }
  return out;
}

export type SymStatus = 'found' | 'exhausted' | 'translation-only' | 'cap';

/**
 * Random solution whose tile at perm(i) is tau(tile at i) for every group element, with no translation symmetry.
 * Randomised DFS with MRV over candidate masks; restarts with a node cap. A restart that finishes uncapped proves
 * the answer ('exhausted' = no symmetric solution at all, 'translation-only' = only translation-symmetric ones).
 */
export function symmetricSolution(
  size: number,
  tiles: readonly Tile[],
  group: Elem[],
  rng: Rng,
  restarts = 5,
  cap = 600,
): { status: SymStatus; solution?: Tile[]; nodes: number } {
  const m = getModel(size, tiles);
  const k = tiles.length;
  const elems = group.filter((e) => e.perm.some((p, i) => p !== i) || e.tau.some((t, i) => t !== i));
  const maps = elems.map((e) => {
    const map = new Uint16Array(1 << k);
    for (let mask = 1; mask < 1 << k; mask++) {
      const low = mask & -mask;
      const j = 31 - Math.clz32(low);
      const img = m.tileIndex[e.tau[tiles[j]!]!]!;
      if (img < 0) throw new Error('tile set is not closed under the symmetry');
      map[mask] = map[mask & (mask - 1)]! | (1 << img);
    }
    return map;
  });

  const propagate = (c: Uint16Array): boolean => {
    for (let changed = true; changed; ) {
      changed = false;
      for (let g = 0; g < elems.length; g++) {
        const perm = elems[g]!.perm;
        const map = maps[g]!;
        for (let i = 0; i < m.cells; i++) {
          const j = perm[i]!;
          const v = c[j]! & map[c[i]!]!;
          if (v !== c[j]) {
            if (v === 0) return false;
            c[j] = v;
            changed = true;
          }
        }
      }
      for (let i = 0; i < m.cells; i++) {
        const mask = c[i]!;
        for (let d = 0; d < 4; d++) {
          const fit = neighbourFit(m, mask, d);
          if (fit < 0) continue;
          const nb = m.neighbour[i * 4 + d]!;
          const v = c[nb]! & fit;
          if (v !== c[nb]) {
            if (v === 0) return false;
            c[nb] = v;
            changed = true;
          }
        }
        if ((mask & (mask - 1)) === 0) {
          const ps = m.peers[i]!;
          for (let q = 0; q < ps.length; q++) {
            const p = ps[q]!;
            if (c[p]! & mask) {
              const v = c[p]! & ~mask;
              if (v === 0) return false;
              c[p] = v;
              changed = true;
            }
          }
        }
      }
      for (const line of m.lines) {
        let once = 0;
        let twice = 0;
        for (let q = 0; q < line.length; q++) {
          const v = c[line[q]!]!;
          twice |= once & v;
          once |= v;
        }
        if (once !== m.full) return false;
        const unique = once & ~twice;
        if (!unique) continue;
        for (let q = 0; q < line.length; q++) {
          const cell = line[q]!;
          const hit = c[cell]! & unique;
          if (hit && hit !== c[cell]) {
            if (hit & (hit - 1)) return false;
            c[cell] = hit;
            changed = true;
          }
        }
      }
    }
    return true;
  };

  let totalNodes = 0;
  for (let attempt = 0; attempt < restarts; attempt++) {
    let nodes = 0;
    let capped = false;
    let sawTranslation = false;
    const dfs = (c: Uint16Array): Tile[] | null => {
      let best = -1;
      let bestCount = 99;
      const off = rng.int(m.cells);
      for (let q = 0; q < m.cells; q++) {
        const i = (q + off) % m.cells;
        const v = c[i]!;
        if ((v & (v - 1)) === 0) continue;
        const pc = popcount(v);
        if (pc < bestCount) {
          bestCount = pc;
          best = i;
        }
      }
      if (best < 0) {
        const sol = Array.from(c, (v) => m.tiles[31 - Math.clz32(v)]!);
        if (hasTranslationSymmetry(sol, size)) {
          sawTranslation = true;
          return null;
        }
        return sol;
      }
      const bits: number[] = [];
      for (let v = c[best]!; v; v &= v - 1) bits.push(v & -v);
      for (const bit of rng.shuffle(bits)) {
        if (++nodes > cap) {
          capped = true;
          return null;
        }
        const child = c.slice();
        child[best] = bit;
        if (propagate(child)) {
          const r = dfs(child);
          if (r) return r;
          if (capped) return null;
        }
      }
      return null;
    };
    const root = new Uint16Array(m.cells).fill(m.full);
    let result: Tile[] | null = null;
    if (propagate(root)) result = dfs(root);
    totalNodes += nodes;
    if (result) return { status: 'found', solution: result, nodes: totalNodes };
    if (!capped) return { status: sawTranslation ? 'translation-only' : 'exhausted', nodes: totalNodes };
  }
  return { status: 'cap', nodes: totalNodes };
}
