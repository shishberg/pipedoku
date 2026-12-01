import { createRng } from '../../src/engine/rng';
import { hasArm, tileClass, type Dir, type Tile, type TileClass } from '../../src/engine/tiles';
import { drawAsym, fail, greedy, solves, withDraws, type Ctx, type Outcome, type Puzzle } from './core';
import { makeGroup, orbits, symmetricSolution, type SymKind } from './sym';

export interface Pattern {
  id: string;
  group: string;
  name: string;
  desc: string;
  applies?: (classes: TileClass[]) => boolean;
  run: (ctx: Ctx) => Outcome;
  /** Re-checks a finished puzzle from scratch. */
  check: (p: Puzzle) => boolean;
}

const all = (n: number): number[] => Array.from({ length: n * n }, (_, i) => i);
const givenCells = (p: Puzzle): number[] => p.givens.flatMap((g, i) => (g === null ? [] : [i]));

const SYM_NAMES: Record<SymKind, string> = {
  rot180: 'rotation by 180 degrees',
  rot90: 'rotation by 90 degrees',
  mlr: 'left-right mirror',
  diag: 'diagonal mirror',
  both: 'both mirrors (left-right and top-bottom)',
  d4: 'all 8 symmetries of the square',
};

// ---------- A and B: symmetry ----------

function positionSym(id: string, kind: SymKind, name: string): Pattern {
  return {
    id,
    group: 'A',
    name: `${id} position, ${name}`,
    desc: `Given cells form a union of orbits under ${SYM_NAMES[kind]}. The tiles themselves need not match.`,
    run: (ctx) =>
      withDraws(ctx, 3, (sol) => {
        const g = makeGroup(kind, ctx.size);
        return greedy(ctx, sol, all(ctx.size), orbits(g, ctx.size * ctx.size));
      }),
    check: (p) => {
      const g = makeGroup(kind, p.size);
      return p.givens.every((v, i) => v === null || g.every((e) => p.givens[e.perm[i]!] !== null));
    },
  };
}

const MIRROR_IMPOSSIBLE =
  'impossible: in each row, a tile that is its own left-right mirror (empty, cross, \u2502, the N or S stub, \u252c, \u2534) would need a mirror partner in another cell of the same row, which means two copies in one row. Every tile set contains such a tile. At N=9 the middle column can hold only one of them, and every hard set has at least two.';

function pictureSym(id: string, kind: SymKind, name: string, impossible?: string): Pattern {
  return {
    id,
    group: 'B',
    name: `${id} picture, ${name}`,
    desc: `The given tiles themselves are symmetric under ${SYM_NAMES[kind]}: the tile at the image cell is the mapped tile. Needs a symmetric solution.`,
    run: (ctx) => {
      if (impossible) return fail(impossible);
      const g = makeGroup(kind, ctx.size);
      const orbs = orbits(g, ctx.size * ctx.size);
      let last = 'no attempt';
      for (let d = 0; d < 2; d++) {
        const r = symmetricSolution(ctx.size, ctx.tiles, g, ctx.rng);
        if (r.status === 'exhausted') return fail('no symmetric solution exists for this tile set (search exhausted)');
        if (r.status === 'translation-only') return fail('only translation-symmetric solutions are symmetric (search exhausted)');
        if (r.status === 'cap') {
          last = `not found within cap (${r.nodes} nodes)`;
          continue;
        }
        const out = greedy(ctx, r.solution!, all(ctx.size), orbs);
        if (out.ok) return out;
        last = out.reason;
      }
      return fail(last);
    },
    check: (p) => {
      const g = makeGroup(kind, p.size);
      return p.givens.every((v, i) => v === null || g.every((e) => p.givens[e.perm[i]!] === e.tau[v]));
    },
  };
}

// ---------- C: tile subsets ----------

const hasAny = (classes: TileClass[], want: TileClass[]): boolean => want.some((c) => classes.includes(c));

function subsetPattern(id: string, name: string, desc: string, want: TileClass[], needAll = false): Pattern {
  const inSet = (t: Tile | null): boolean => t !== null && want.includes(tileClass(t));
  return {
    id,
    group: 'C',
    name: `${id} ${name}`,
    desc,
    applies: (cl) => (needAll ? want.every((c) => cl.includes(c)) : hasAny(cl, want)),
    run: (ctx) =>
      withDraws(ctx, 8, (sol) =>
        greedy(
          ctx,
          sol,
          all(ctx.size).filter((i) => inSet(sol[i]!)),
        ),
      ),
    check: (p) => p.givens.every((v) => v === null || want.includes(tileClass(v))),
  };
}

const singleTile: Pattern = {
  id: 'C2',
  group: 'C',
  name: 'C2 single tile',
  desc: 'Givens are copies of one specific tile (at most one per row, so at most N givens). Every tile in the set is tried; the best is kept.',
  run: (ctx) => {
    let reason = 'no tile works';
    for (let d = 0; d < 8; d++) {
      const sol = drawAsym(ctx);
      if (!sol) return fail('no asymmetric solution drawn');
      let best: Outcome | null = null;
      let bestN = 1e9;
      for (const t of ctx.tiles) {
        const cells = all(ctx.size).filter((i) => sol[i] === t);
        const out = greedy(ctx, sol, cells);
        if (out.ok) {
          const n = out.givens.filter((g) => g !== null).length;
          if (n < bestN) {
            bestN = n;
            best = { ...out, extra: { tile: t } };
          }
        } else reason = out.reason;
      }
      if (best) return best;
    }
    return fail(reason);
  },
  check: (p) => new Set(p.givens.filter((g) => g !== null)).size <= 1,
};

// ---------- D: spatial ----------

const FOUR: Dir[] = [0, 1, 2, 3];

/** Next given from cell i in direction d, wrapping; may be i itself. */
function nextGiven(g: ArrayLike<number>, n: number, i: number, d: Dir): number {
  const r = Math.floor(i / n);
  const c = i % n;
  for (let k = 1; k <= n; k++) {
    const j = d === 0 ? ((r - k + n * n) % n) * n + c : d === 1 ? r * n + ((c + k) % n) : d === 2 ? ((r + k) % n) * n + c : r * n + ((c - k + n * n) % n);
    if (g[j]) return j;
  }
  return i;
}

/** Number of (given, direction) pairs whose arm disagrees with the next given's opposite arm. */
function outlineViolations(sol: readonly Tile[], n: number, g: ArrayLike<number>): number {
  let v = 0;
  for (let i = 0; i < n * n; i++) {
    if (!g[i]) continue;
    for (const d of FOUR) {
      const j = nextGiven(g, n, i, d);
      if (hasArm(sol[i]!, d) !== hasArm(sol[j]!, ((d + 2) & 3) as Dir)) v++;
    }
  }
  return v;
}

/** Components of the collapsed drawing, counting only givens that have an arm. */
function collapsedComponents(sol: readonly Tile[], n: number, g: ArrayLike<number>): number {
  const parent = Array.from({ length: n * n }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
  for (let i = 0; i < n * n; i++) {
    if (!g[i]) continue;
    for (const d of [1, 2] as Dir[]) if (hasArm(sol[i]!, d)) parent[find(i)] = find(nextGiven(g, n, i, d));
  }
  const roots = new Set<number>();
  for (let i = 0; i < n * n; i++) if (g[i] && sol[i] !== 0) roots.add(find(i));
  return roots.size;
}

const toGivens = (sol: Tile[], g: Uint8Array): (Tile | null)[] => sol.map((t, i) => (g[i] ? t : null));

const ITERS_D1 = Number(process.env.D1_ITERS ?? 8000);
const ITERS_D2 = Number(process.env.D2_ITERS ?? 6000);

const outline: Pattern = {
  id: 'D1',
  group: 'D',
  name: 'D1 outline, gaps ignored',
  desc: 'Delete the empty cells and slide the givens together along their rows and columns: the arms still match, so the givens draw a consistent pipe picture. Found by simulated annealing.',
  run: (ctx) =>
    withDraws(ctx, 1, (sol) => {
      const n = ctx.size;
      const cells = n * n;
      const g = new Uint8Array(cells).fill(1);
      let count = cells;
      let viol = 0;
      const lambda = 1.5;
      let energy = count;
      let best: Uint8Array | null = null;
      let bestCount = cells;
      for (let it = 0; it < ITERS_D1; it++) {
        const T = 1.5 * Math.pow(0.05 / 1.5, it / ITERS_D1);
        let i = ctx.rng.int(cells);
        if (ctx.rng.next() < 0.6) for (let k = 0; k < 40 && !g[i]; k++) i = ctx.rng.int(cells);
        const removing = g[i] === 1;
        if (removing && count - 1 < ctx.minGivens) continue;
        g[i] = removing ? 0 : 1;
        const nv = outlineViolations(sol, n, g);
        const nc = count + (removing ? -1 : 1);
        const ne = nc + lambda * nv;
        let accept = ne <= energy || ctx.rng.next() < Math.exp(-(ne - energy) / T);
        if (accept && removing && !solves(ctx, toGivens(sol, g)).solved) accept = false;
        if (!accept) {
          g[i] = removing ? 1 : 0;
          continue;
        }
        count = nc;
        viol = nv;
        energy = ne;
        if (viol === 0 && count < bestCount) {
          bestCount = count;
          best = g.slice();
        }
      }
      if (!best) return fail('no state with fewer givens and a consistent outline');
      return { ok: true, givens: toGivens(sol, best), solution: sol, extra: { components: collapsedComponents(sol, n, best), connected: collapsedComponents(sol, n, best) === 1 } };
    }),
  check: (p) => {
    const g = Uint8Array.from(p.givens, (v) => (v === null ? 0 : 1));
    return outlineViolations(p.solution, p.size, g) === 0;
  },
};

const subgrid: Pattern = {
  id: 'D2',
  group: 'D',
  name: 'D2 strict subgrid',
  desc: 'Givens are exactly the cells where a set of rows meets a set of columns. Read as an adjacent grid with wrap, that subgrid is a consistent pipe drawing.',
  run: (ctx) =>
    withDraws(ctx, 1, (sol) => {
      const n = ctx.size;
      const rows = new Uint8Array(n).fill(1);
      const cols = new Uint8Array(n).fill(1);
      const mk = (): Uint8Array => Uint8Array.from({ length: n * n }, (_, i) => (rows[Math.floor(i / n)]! && cols[i % n]! ? 1 : 0));
      const cache = new Map<string, boolean>();
      const feasible = (g: Uint8Array): boolean => {
        const key = g.join('');
        let v = cache.get(key);
        if (v === undefined) {
          v = solves(ctx, toGivens(sol, g)).solved;
          cache.set(key, v);
        }
        return v;
      };
      let R = n;
      let C = n;
      let energy = R * C;
      let best: Uint8Array | null = null;
      let bestArea = n * n;
      const lambda = 1.5;
      for (let it = 0; it < ITERS_D2; it++) {
        const T = 2 * Math.pow(0.05 / 2, it / ITERS_D2);
        const isRow = ctx.rng.next() < 0.5;
        const arr = isRow ? rows : cols;
        const k = ctx.rng.int(n);
        arr[k] = arr[k] ? 0 : 1;
        const nR = isRow ? R + (arr[k] ? 1 : -1) : R;
        const nC = isRow ? C : C + (arr[k] ? 1 : -1);
        const g = mk();
        const area = nR * nC;
        let ok = area >= ctx.minGivens && area > 0;
        let ne = 0;
        if (ok) {
          const nv = outlineViolations(sol, n, g);
          ne = area + lambda * nv * 2;
          ok = ne <= energy || ctx.rng.next() < Math.exp(-(ne - energy) / T);
          if (ok && !feasible(g)) ok = false;
          if (ok && nv === 0 && area < bestArea) {
            bestArea = area;
            best = g;
          }
        }
        if (!ok) arr[k] = arr[k] ? 0 : 1;
        else {
          R = nR;
          C = nC;
          energy = ne;
        }
      }
      if (!best) return fail('no strict subgrid smaller than the full board is a consistent outline');
      return { ok: true, givens: toGivens(sol, best), solution: sol };
    }),
  check: (p) => {
    const n = p.size;
    const g = Uint8Array.from(p.givens, (v) => (v === null ? 0 : 1));
    const rows = new Set<number>();
    const cols = new Set<number>();
    for (let i = 0; i < n * n; i++) if (g[i]) (rows.add(Math.floor(i / n)), cols.add(i % n));
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if ((rows.has(r) && cols.has(c) ? 1 : 0) !== g[r * n + c]) return false;
    return outlineViolations(p.solution, n, g) === 0;
  },
};

const wholePipes: Pattern = {
  id: 'D3',
  group: 'D',
  name: 'D3 whole pipes',
  desc: "Every given's arms lead only to other givens: the givens are a union of complete connected pipe networks of the solution. Whole networks are removed greedily.",
  run: (ctx) =>
    withDraws(ctx, 1, (sol) => {
      const n = ctx.size;
      const parent = Array.from({ length: n * n }, (_, i) => i);
      const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) {
          const i = r * n + c;
          if (hasArm(sol[i]!, 1)) parent[find(i)] = find(r * n + ((c + 1) % n));
          if (hasArm(sol[i]!, 2)) parent[find(i)] = find(((r + 1) % n) * n + c);
        }
      const comps = new Map<number, number[]>();
      for (let i = 0; i < n * n; i++) {
        const k = find(i);
        comps.set(k, [...(comps.get(k) ?? []), i]);
      }
      const out = greedy(ctx, sol, all(n), [...comps.values()]);
      if (!out.ok) return out;
      const sizes = [...comps.values()].map((c) => c.length).sort((a, b) => b - a);
      return { ...out, extra: { components: comps.size, largest: sizes[0] } };
    }),
  check: (p) => {
    const n = p.size;
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        if (p.givens[i] === null) continue;
        const t = p.solution[i]!;
        const nb = [((r - 1 + n) % n) * n + c, r * n + ((c + 1) % n), ((r + 1) % n) * n + c, r * n + ((c - 1 + n) % n)];
        for (const d of FOUR) if (hasArm(t, d) && p.givens[nb[d]!] === null) return false;
      }
    return true;
  },
};

const adjacent = (n: number, i: number): number[] => {
  const r = Math.floor(i / n);
  const c = i % n;
  return [((r - 1 + n) % n) * n + c, r * n + ((c + 1) % n), ((r + 1) % n) * n + c, r * n + ((c - 1 + n) % n)];
};

const isolated: Pattern = {
  id: 'D4',
  group: 'D',
  name: 'D4 isolated givens',
  desc: 'No two givens touch orthogonally (wrapping). Starts from a random maximal independent set of cells, then removes greedily.',
  run: (ctx) =>
    withDraws(ctx, 3, (sol) => {
      let last: Outcome = fail('no start tried');
      for (let s = 0; s < 4; s++) {
        const taken = new Set<number>();
        const blocked = new Set<number>();
        for (const i of ctx.rng.shuffle(all(ctx.size))) {
          if (blocked.has(i)) continue;
          taken.add(i);
          for (const j of adjacent(ctx.size, i)) blocked.add(j);
          blocked.add(i);
        }
        last = greedy(ctx, sol, [...taken]);
        if (last.ok) return last;
      }
      return last;
    }),
  check: (p) => {
    for (const i of givenCells(p)) for (const j of adjacent(p.size, i)) if (j !== i && p.givens[j] !== null) return false;
    return true;
  },
};

type Region = (n: number, r: number, c: number) => boolean;
function regionPattern(id: string, name: string, desc: string, inRegion: Region, draws = 6): Pattern {
  return {
    id,
    group: 'D',
    name: `${id} ${name}`,
    desc,
    run: (ctx) => withDraws(ctx, draws, (sol) => greedy(ctx, sol, all(ctx.size).filter((i) => inRegion(ctx.size, Math.floor(i / ctx.size), i % ctx.size)))),
    check: (p) => p.givens.every((v, i) => v === null || inRegion(p.size, Math.floor(i / p.size), i % p.size)),
  };
}

const mid = (n: number, x: number): boolean => (n % 2 ? x === (n - 1) / 2 : x === n / 2 - 1 || x === n / 2);

const D1_ = [
  positionSym('A1', 'rot180', 'rot180'),
  positionSym('A2', 'rot90', 'rot90'),
  positionSym('A3', 'mlr', 'mirror left-right'),
  positionSym('A4', 'diag', 'mirror diagonal'),
  positionSym('A5', 'both', 'both mirrors'),
  positionSym('A6', 'd4', 'full D4'),
  pictureSym('B1', 'rot180', 'rot180'),
  pictureSym('B2', 'rot90', 'rot90'),
  pictureSym('B3', 'mlr', 'mirror left-right', MIRROR_IMPOSSIBLE),
  pictureSym('B4', 'diag', 'mirror diagonal'),
  pictureSym('B5', 'both', 'both mirrors', MIRROR_IMPOSSIBLE),
  subsetPattern('C1a', 'one colour: stub (coral)', 'Givens only on cells whose solution tile is a stub.', ['stub']),
  subsetPattern('C1b', 'one colour: straight (green)', 'Givens only on cells whose solution tile is a straight.', ['straight']),
  subsetPattern('C1c', 'one colour: L (teal)', 'Givens only on cells whose solution tile is an L.', ['L']),
  subsetPattern('C1d', 'one colour: T (blue)', 'Givens only on cells whose solution tile is a T.', ['T']),
  subsetPattern('C1e', 'one colour: empty only', 'Givens only on empty tiles.', ['empty']),
  subsetPattern('C1f', 'one colour: cross only', 'Givens only on cross tiles.', ['cross']),
  subsetPattern('C1g', 'one colour: violet (empty + cross)', 'Givens only on empty and cross tiles, which share a colour.', ['empty', 'cross'], true),
  singleTile,
  subsetPattern('C3', 'no direction information', 'Givens only on empty, cross and straight tiles, whose arms say nothing about which way they turn.', ['empty', 'cross', 'straight']),
  outline,
  subgrid,
  wholePipes,
  isolated,
  regionPattern('D5a', 'frame', 'Givens only on the outer ring: rows 0 and N-1, columns 0 and N-1.', (n, r, c) => r === 0 || c === 0 || r === n - 1 || c === n - 1),
  regionPattern('D5b', 'X', 'Givens only on the two diagonals.', (n, r, c) => r === c || r + c === n - 1),
  regionPattern('D5c', 'plus', 'Givens only on the middle row(s) and column(s).', (n, r, c) => mid(n, r) || mid(n, c)),
  regionPattern('D5d', 'checkerboard', 'Givens only where row + column is even.', (_n, r, c) => (r + c) % 2 === 0),
  regionPattern('E1', 'top half only', 'Extra: givens only in the top half of the board.', (n, r) => r < Math.ceil(n / 2)),
  regionPattern('E2', 'two opposite quadrants', 'Extra: givens only in the top-left and bottom-right quadrants.', (n, r, c) => r < n / 2 === c < n / 2),
];

export const PATTERNS: Pattern[] = D1_;
export const holds = (p: Pattern, puz: Puzzle): boolean => p.check(puz);
export { createRng };
