import { E, N, S, W, hasArm, rotate, tileClass, type Dir, type Tile, type TileClass } from '../../src/engine/tiles';
import { countGivens, fail, greedyBest, solves, type Ctx, type Outcome, type Puzzle } from './core';
import { makeGroup, orbits, type SymKind } from './sym';

export interface Pattern {
  id: string;
  group: string;
  name: string;
  desc: string;
  applies?: (classes: TileClass[]) => boolean;
  /** Works on a solution that was drawn beforehand, and returns the best puzzle over `ctx.passes` removal passes. */
  run: (ctx: Ctx, sol: Tile[]) => Outcome;
  /** Re-checks a finished puzzle from scratch. */
  check: (p: Puzzle) => boolean;
}

const all = (n: number): number[] => Array.from({ length: n * n }, (_, i) => i);
const FOUR: Dir[] = [0, 1, 2, 3];
const opp = (d: Dir): Dir => ((d + 2) & 3) as Dir;
const toGivens = (sol: Tile[], g: ArrayLike<number>): (Tile | null)[] => sol.map((t, i) => (g[i] ? t : null));

const SYM_NAMES: Record<SymKind, string> = {
  rot180: 'rotation by 180 degrees',
  rot90: 'rotation by 90 degrees',
  mlr: 'left-right mirror',
  diag: 'diagonal mirror',
  both: 'both mirrors (left-right and top-bottom)',
  d4: 'all 8 symmetries of the square',
};

// ---------- A: position symmetry ----------

function positionSym(id: string, kind: SymKind, name: string): Pattern {
  return {
    id,
    group: 'A',
    name: `${id} ${name}`,
    desc: `Given cells form a union of orbits under ${SYM_NAMES[kind]}. The tiles themselves need not match.`,
    run: (ctx, sol) => greedyBest(ctx, sol, all(ctx.size), orbits(makeGroup(kind, ctx.size), ctx.size * ctx.size)),
    check: (p) => {
      const g = makeGroup(kind, p.size);
      return p.givens.every((v, i) => v === null || g.every((e) => p.givens[e.perm[i]!] !== null));
    },
  };
}

// ---------- C: tile subsets ----------

function subsetPattern(id: string, name: string, desc: string, want: TileClass[], needAll = false): Pattern {
  return {
    id,
    group: 'C',
    name: `${id} ${name}`,
    desc,
    applies: (cl) => (needAll ? want.every((c) => cl.includes(c)) : want.some((c) => cl.includes(c))),
    run: (ctx, sol) =>
      greedyBest(
        ctx,
        sol,
        all(ctx.size).filter((i) => want.includes(tileClass(sol[i]!))),
      ),
    check: (p) => p.givens.every((v) => v === null || want.includes(tileClass(v))),
  };
}

// ---------- D: spatial ----------

/** Next given from i in direction d without wrapping, or -1 at the board edge. */
function nextGivenNoWrap(g: ArrayLike<number>, n: number, i: number, d: Dir): number {
  const r = Math.floor(i / n);
  const c = i % n;
  const dr = d === 0 ? -1 : d === 2 ? 1 : 0;
  const dc = d === 1 ? 1 : d === 3 ? -1 : 0;
  for (let rr = r + dr, cc = c + dc; rr >= 0 && rr < n && cc >= 0 && cc < n; rr += dr, cc += dc) if (g[rr * n + cc]) return rr * n + cc;
  return -1;
}

/** (given, direction) pairs breaking the closed-outline rule: a neighbour given needs a joining pipe, the board edge needs no arm. */
function closedViolations(sol: readonly Tile[], n: number, g: ArrayLike<number>): number {
  let v = 0;
  for (let i = 0; i < n * n; i++) {
    if (!g[i]) continue;
    for (const d of FOUR) {
      const j = nextGivenNoWrap(g, n, i, d);
      if (j < 0) {
        if (hasArm(sol[i]!, d)) v++;
      } else if (!hasArm(sol[i]!, d) || !hasArm(sol[j]!, opp(d))) v++;
    }
  }
  return v;
}

/** From-scratch check: walk every row and column as an ordered list of givens. */
function closedHolds(p: Puzzle): boolean {
  const n = p.size;
  const lines: { cells: number[]; a: Dir; b: Dir }[] = [];
  for (let r = 0; r < n; r++) lines.push({ cells: Array.from({ length: n }, (_, c) => r * n + c), a: 1, b: 3 });
  for (let c = 0; c < n; c++) lines.push({ cells: Array.from({ length: n }, (_, r) => r * n + c), a: 2, b: 0 });
  for (const { cells, a, b } of lines) {
    const gs = cells.filter((i) => p.givens[i] !== null);
    for (let k = 0; k < gs.length; k++) {
      const t = p.solution[gs[k]!]!;
      if (k === 0 ? hasArm(t, b) : !(hasArm(t, b) && hasArm(p.solution[gs[k - 1]!]!, a))) return false;
      if (k === gs.length - 1 ? hasArm(t, a) : !hasArm(t, a)) return false;
    }
  }
  return true;
}

/** Connected pieces of a D1b set: givens joined by the pipes between consecutive givens. */
function pieces(sol: readonly Tile[], n: number, g: ArrayLike<number>): number[][] {
  const parent = Array.from({ length: n * n }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
  for (let i = 0; i < n * n; i++) {
    if (!g[i]) continue;
    for (const d of [1, 2] as Dir[]) {
      if (!hasArm(sol[i]!, d)) continue;
      const j = nextGivenNoWrap(g, n, i, d);
      if (j >= 0) parent[find(i)] = find(j);
    }
  }
  const m = new Map<number, number[]>();
  for (let i = 0; i < n * n; i++) if (g[i]) m.set(find(i), [...(m.get(find(i)) ?? []), i]);
  return [...m.values()];
}

export const D1B_STATS: Record<string, { solutions: number; quickReject: number; buildFail: number; removeFail: number }> = {};

const closedOutline: Pattern = {
  id: 'D1b',
  group: 'D',
  name: 'D1b closed outline',
  desc: 'No wrapping. In every row and column, consecutive givens are joined by a pipe, and the first and last given have no arm facing the board edge. A lone given has no arm along that line. Every piece owns its rows and columns, so whole pieces can be removed.',
  run: (ctx, sol) => {
    const n = ctx.size;
    const cells = n * n;
    const st = (D1B_STATS[ctx.tier] ??= { solutions: 0, quickReject: 0, buildFail: 0, removeFail: 0 });
    st.solutions++;
    // 1. Quick reject: a cell with an arm whose ray holds no survivor with the opposite arm can never be in a valid set.
    const S = new Uint8Array(cells).fill(1);
    for (let changed = true; changed; ) {
      changed = false;
      for (let i = 0; i < cells; i++) {
        if (!S[i]) continue;
        for (const d of FOUR) {
          if (!hasArm(sol[i]!, d)) continue;
          const dr = d === 0 ? -1 : d === 2 ? 1 : 0;
          const dc = d === 1 ? 1 : d === 3 ? -1 : 0;
          let found = false;
          for (let r = Math.floor(i / n) + dr, c = (i % n) + dc; r >= 0 && r < n && c >= 0 && c < n; r += dr, c += dc) {
            if (S[r * n + c] && hasArm(sol[r * n + c]!, opp(d))) {
              found = true;
              break;
            }
          }
          if (!found) {
            S[i] = 0;
            changed = true;
            break;
          }
        }
      }
    }
    const survivors = S.reduce((a, b) => a + b, 0);
    if (survivors < ctx.minGivens || !solves(ctx, toGivens(sol, S)).solved) {
      st.quickReject++;
      return fail(`quick reject: the ${survivors} cells that can take part do not solve`);
    }
    // 2. Build big: row/column state machine (start -> open -> done) restricted to the survivors.
    const valid: Uint8Array[] = [];
    for (let trial = 0; trial < 1500; trial++) {
      const p = trial < 2 ? 1 : 1 - 0.3 * ctx.rng.next();
      const rs = new Uint8Array(n);
      const cs = new Uint8Array(n);
      const h = new Uint8Array(cells);
      let hc = 0;
      for (let i = 0; i < cells; i++) {
        if (!S[i]) continue;
        const r = Math.floor(i / n);
        const c = i % n;
        const t = sol[i]!;
        const hasW = hasArm(t, 3);
        const hasE = hasArm(t, 1);
        const hasN = hasArm(t, 0);
        const hasS = hasArm(t, 2);
        const rowOk = rs[r] === 0 ? !hasW : rs[r] === 1 ? hasW : false;
        const colOk = cs[c] === 0 ? !hasN : cs[c] === 1 ? hasN : false;
        if (!rowOk || !colOk || (p < 1 && ctx.rng.next() > p)) continue;
        rs[r] = hasE ? 1 : 2;
        cs[c] = hasS ? 1 : 2;
        h[i] = 1;
        hc++;
      }
      if (hc < ctx.minGivens || hc >= cells || closedViolations(sol, n, h) !== 0) continue;
      if (solves(ctx, toGivens(sol, h)).solved) valid.push(h);
    }
    if (!valid.length) {
      st.buildFail++;
      return fail('build step: no valid D1b set that grades solved');
    }
    // 3. Remove whole pieces and single cells, in random order, while the outline rule and the grader both still hold.
    let best: Uint8Array | null = null;
    let bestN = Infinity;
    for (let pass = 0; pass < ctx.passes; pass++) {
      const g = valid[ctx.rng.int(valid.length)]!.slice();
      let count = g.reduce((a, b) => a + b, 0);
      for (let changed = true; changed; ) {
        changed = false;
        const units = [...pieces(sol, n, g), ...all(n).filter((i) => g[i]).map((i) => [i])];
        for (const u of ctx.rng.shuffle(units)) {
          if (!u.every((i) => g[i]) || count - u.length < ctx.minGivens) continue;
          for (const i of u) g[i] = 0;
          if (closedViolations(sol, n, g) === 0 && solves(ctx, toGivens(sol, g)).solved) {
            count -= u.length;
            changed = true;
          } else for (const i of u) g[i] = 1;
        }
      }
      if (count < bestN) {
        bestN = count;
        best = g;
      }
    }
    if (!best) return fail('removal produced nothing');
    return { ok: true, givens: toGivens(sol, best), solution: sol, extra: { pieces: pieces(sol, n, best).length }, info: { pieces: pieces(sol, n, best).length } };
  },
  check: closedHolds,
};

export const D3_STATS: Record<string, { solutions: number; reject: number; searchNeeded: number; searchOk: number }> = {};

const wholePipes: Pattern = {
  id: 'D3',
  group: 'D',
  name: 'D3 whole pipes',
  desc: "Every given's arms lead only to other givens: the givens are a union of complete connected pipe networks of the solution. Networks bigger than the cap are discarded, then whole networks are removed greedily.",
  run: (ctx, sol) => {
    const n = ctx.size;
    const parent = Array.from({ length: n * n }, (_, i) => i);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        if (hasArm(sol[i]!, 1)) parent[find(i)] = find(r * n + ((c + 1) % n));
        if (hasArm(sol[i]!, 2)) parent[find(i)] = find(((r + 1) % n) * n + c);
      }
    const all2 = new Map<number, number[]>();
    for (let i = 0; i < n * n; i++) all2.set(find(i), [...(all2.get(find(i)) ?? []), i]);
    const sizes = [...all2.values()].map((c) => c.length).sort((a, b) => a - b);
    const med = sizes.length % 2 ? sizes[sizes.length >> 1]! : (sizes[sizes.length / 2 - 1]! + sizes[sizes.length / 2]!) / 2;
    const info = { pieces: all2.size, medianSize: med, largest: sizes.at(-1)! };
    const key = `${ctx.tier}|${[...new Set(ctx.classes)].join('+')}`;
    const st = (D3_STATS[key] ??= { solutions: 0, reject: 0, searchNeeded: 0, searchOk: 0 });
    st.solutions++;
    // 2. Components bigger than the cap can never be in a viable set.
    const comps = [...all2.values()].filter((c) => c.length <= ctx.cap);
    const union = comps.flat();
    // 3. One feasibility check on the union of what is left.
    const probe: (Tile | null)[] = new Array(n * n).fill(null);
    for (const i of union) probe[i] = sol[i]!;
    if (union.length < ctx.minGivens || !solves(ctx, probe).solved) {
      st.reject++;
      return fail(`the networks of at most ${ctx.cap} cells (${union.length} cells) do not solve`, info);
    }
    // 4. Greedy removal of whole components over the passes.
    const out = greedyBest(ctx, sol, union, comps, info);
    const total = out.ok ? countGivens(out.givens) : Infinity;
    if (out.ok && total <= ctx.cap) return { ...out, extra: { components: all2.size, largest: sizes.at(-1) } };
    // Over the cap: sample subsets whose size sum lies in [min, cap], try the smallest first (at most 300 grades).
    st.searchNeeded++;
    const seen = new Set<string>();
    const cands: { idx: number[]; sum: number }[] = [];
    for (let t = 0; t < 4000; t++) {
      const target = ctx.minGivens + ctx.rng.int(ctx.cap - ctx.minGivens + 1);
      const idx: number[] = [];
      let sum = 0;
      for (const k of ctx.rng.shuffle(comps.map((_, i) => i))) {
        if (sum + comps[k]!.length <= target) {
          idx.push(k);
          sum += comps[k]!.length;
        }
      }
      if (sum < ctx.minGivens) continue;
      idx.sort((a, b) => a - b);
      const key2 = idx.join(',');
      if (seen.has(key2)) continue;
      seen.add(key2);
      cands.push({ idx, sum });
    }
    cands.sort((a, b) => a.sum - b.sum);
    for (const cand of cands.slice(0, 300)) {
      const g: (Tile | null)[] = new Array(n * n).fill(null);
      for (const k of cand.idx) for (const i of comps[k]!) g[i] = sol[i]!;
      if (solves(ctx, g).solved) {
        st.searchOk++;
        return { ok: true, givens: g, solution: sol, extra: { components: all2.size, largest: sizes.at(-1) }, info };
      }
    }
    return out.ok ? { ...out, extra: { components: all2.size, largest: sizes.at(-1) } } : out;
  },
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

const near4 = (n: number, i: number): number[] => {
  const r = Math.floor(i / n);
  const c = i % n;
  return [((r - 1 + n) % n) * n + c, r * n + ((c + 1) % n), ((r + 1) % n) * n + c, r * n + ((c - 1 + n) % n)];
};
const near8 = (n: number, i: number): number[] => {
  const r = Math.floor(i / n);
  const c = i % n;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) out.push(((r + dr + n) % n) * n + ((c + dc + n) % n));
  return out;
};

function isolatedPattern(id: string, name: string, desc: string, near: (n: number, i: number) => number[]): Pattern {
  return {
    id,
    group: 'D',
    name: `${id} ${name}`,
    desc,
    run: (ctx, sol) => {
      let best: Outcome | null = null;
      let bestN = Infinity;
      let last: Outcome = fail('no start tried');
      for (let s = 0; s < ctx.passes; s++) {
        const taken: number[] = [];
        const blocked = new Set<number>();
        for (const i of ctx.rng.shuffle(all(ctx.size))) {
          if (blocked.has(i)) continue;
          taken.push(i);
          blocked.add(i);
          for (const j of near(ctx.size, i)) blocked.add(j);
        }
        last = greedyBest({ ...ctx, passes: 1 }, sol, taken);
        if (last.ok) {
          const n = countGivens(last.givens);
          if (n < bestN) {
            bestN = n;
            best = last;
          }
        }
      }
      return best ?? last;
    },
    check: (p) => {
      for (let i = 0; i < p.size * p.size; i++) {
        if (p.givens[i] === null) continue;
        for (const j of near(p.size, i)) if (j !== i && p.givens[j] !== null) return false;
      }
      return true;
    },
  };
}

type Region = (n: number, r: number, c: number) => boolean;
function regionPattern(id: string, name: string, desc: string, inRegion: Region): Pattern {
  return {
    id,
    group: 'D',
    name: `${id} ${name}`,
    desc,
    run: (ctx, sol) => greedyBest(ctx, sol, all(ctx.size).filter((i) => inRegion(ctx.size, Math.floor(i / ctx.size), i % ctx.size))),
    check: (p) => p.givens.every((v, i) => v === null || inRegion(p.size, Math.floor(i / p.size), i % p.size)),
  };
}

/**
 * Pipes point at the centre (turns 0) or away from it (turns 2). Centre band: the middle row and column, or the middle two of an even grid.
 * Quadrants and arms are numbered clockwise from the upper left and left arm, and each allows its tiles turned that many quarter turns.
 */
function radialAllowed(n: number, sol: readonly Tile[], i: number, turns: number): boolean {
  const lo = (n - 1) >> 1;
  const hi = n >> 1;
  const r = Math.floor(i / n);
  const c = i % n;
  const rowBand = r >= lo && r <= hi;
  const colBand = c >= lo && c <= hi;
  const t = sol[i]!;
  if (rowBand && colBand) return [0, 15, N | S, E | W].includes(t);
  const k = rowBand ? (c < lo ? 0 : 2) : colBand ? (r < lo ? 1 : 3) : r < lo ? (c < lo ? 0 : 1) : c > hi ? 2 : 3;
  const base = rowBand || colBand ? [E, N | E | S, N | S, E | W] : [E | S];
  return base.some((b) => rotate(b, k + turns) === t);
}

function radialPattern(id: string, name: string, desc: string, turns: number): Pattern {
  return {
    id,
    group: 'D',
    name: `${id} ${name}`,
    desc,
    run: (ctx, sol) => greedyBest(ctx, sol, all(ctx.size).filter((i) => radialAllowed(ctx.size, sol, i, turns))),
    check: (p) => p.givens.every((v, i) => v === null || radialAllowed(p.size, p.solution, i, turns)),
  };
}

export const PATTERNS: Pattern[] = [
  positionSym('A1', 'rot180', 'position, rot180'),
  positionSym('A2', 'rot90', 'position, rot90'),
  positionSym('A3', 'mlr', 'position, mirror left-right'),
  positionSym('A4', 'diag', 'position, mirror diagonal'),
  positionSym('A5', 'both', 'position, both mirrors'),
  positionSym('A6', 'd4', 'position, full 8-fold'),
  subsetPattern('C1a', 'one colour: stub (coral)', 'Givens only on cells whose solution tile is a stub.', ['stub']),
  subsetPattern('C1b', 'one colour: straight (green)', 'Givens only on cells whose solution tile is a straight.', ['straight']),
  subsetPattern('C1c', 'one colour: L (teal)', 'Givens only on cells whose solution tile is an L.', ['L']),
  subsetPattern('C1d', 'one colour: T (blue)', 'Givens only on cells whose solution tile is a T.', ['T']),
  subsetPattern('C1e', 'one colour: empty only', 'Givens only on empty tiles.', ['empty']),
  subsetPattern('C1f', 'one colour: cross only', 'Givens only on cross tiles.', ['cross']),
  subsetPattern('C1g', 'one colour: violet (empty + cross)', 'Givens only on empty and cross tiles, which share a colour.', ['empty', 'cross'], true),
  subsetPattern('C3', 'no direction information', 'Givens only on empty, cross and straight tiles, whose arms say nothing about which way they turn.', ['empty', 'cross', 'straight']),
  closedOutline,
  wholePipes,
  isolatedPattern('D4', 'isolated givens', 'No two givens touch orthogonally (wrapping). Starts from a random maximal independent set of cells, then removes greedily.', near4),
  isolatedPattern('D4b', 'isolated, no diagonal touching either', 'No two givens touch in any of the 8 directions (wrapping). Starts from a random maximal such set, then removes greedily.', near8),
  regionPattern('D5a', 'frame', 'Givens only on the outer ring: rows 0 and N-1, columns 0 and N-1.', (n, r, c) => r === 0 || c === 0 || r === n - 1 || c === n - 1),
  regionPattern('D5b', 'X', 'Givens only on the two diagonals.', (n, r, c) => r === c || r + c === n - 1),
  radialPattern('D6a', 'inward', 'Givens only on tiles that point at the centre: the corner facing the centre in each quadrant, stubs, Ts and straights on the centre arms, and empty, cross or straight in the middle.', 0),
  radialPattern('D6b', 'outward', 'Givens only on tiles that point away from the centre: each quadrant corner turned half a turn, and the same centre-arm and middle rules as inward.', 2),
  regionPattern('D5d', 'checkerboard', 'Givens only where row + column is even.', (_n, r, c) => (r + c) % 2 === 0),
];

export const holds = (p: Pattern, puz: Puzzle): boolean => p.check(puz);
