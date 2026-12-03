import { allCells, dropIfSolved, givensOf, removeBest, REMOVAL_ORDERS, solves, type SearchContext } from './removal';
import { E, N, S, W, hasArm, opposite, rotate, tileClass, type Dir, type Tile, type TileClass } from './tiles';
import type { TierId } from './tiers';

/**
 * A rule the givens of a daily puzzle follow, so that the clues have a shape the player can see.
 * The grid is a torus unless a pattern says otherwise.
 */
export interface Pattern {
  id: string;
  /** Extra givens this pattern may leave over the tier's cap. */
  capBonus: number;
  /** Whether the pattern can work on a tile set with these tile classes. */
  applies(classes: readonly TileClass[]): boolean;
  /** The tiers the generator may use it on. Every tier when absent. */
  tiers?: readonly TierId[];
  /** Whether the givens follow the rule. */
  holds(size: number, solution: readonly Tile[], givens: readonly (Tile | null)[]): boolean;
  /** Cells of a given set that follows the rule and that the grader solves, or null when the search found none. May leave more than `ctx.cap` givens. */
  run(ctx: SearchContext): number[] | null;
}

const always = (): boolean => true;
const isGiven = (givens: readonly (Tile | null)[], i: number): boolean => givens[i] !== null && givens[i] !== undefined;
const givenCells = (givens: readonly (Tile | null)[]): number[] => givens.flatMap((g, i) => (g === null ? [] : [i]));

const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];
const DIRS: readonly Dir[] = [0, 1, 2, 3];

// Symmetry: the givens are a union of cell orbits. The tiles need not match.

type CellMap = (r: number, c: number, size: number) => [number, number];

const ROT180: CellMap = (r, c, n) => [n - 1 - r, n - 1 - c];
const ROT90: CellMap = (r, c, n) => [c, n - 1 - r];
const MIRROR_LR: CellMap = (r, c, n) => [r, n - 1 - c];
const MIRROR_TB: CellMap = (r, c, n) => [n - 1 - r, c];
const MIRROR_DIAG: CellMap = (r, c) => [c, r];

const SYMMETRIES: Record<string, CellMap[]> = {
  rot180: [ROT180],
  rot90: [ROT90],
  'mirror-lr': [MIRROR_LR],
  'mirror-diag': [MIRROR_DIAG],
  'mirror-both': [MIRROR_LR, MIRROR_TB],
  d4: [ROT90, MIRROR_LR],
};

const imageOf = (map: CellMap, size: number, i: number): number => {
  const [r, c] = map(Math.floor(i / size), i % size, size);
  return r * size + c;
};

/** The cell orbits of a symmetry pattern's group. */
export function orbitsOf(id: string, size: number): number[][] {
  const maps = SYMMETRIES[id]!;
  const parent = allCells(size);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
  for (const i of parent.keys()) for (const map of maps) parent[find(i)] = find(imageOf(map, size, i));
  const orbits = new Map<number, number[]>();
  for (const i of parent.keys()) orbits.set(find(i), [...(orbits.get(find(i)) ?? []), i]);
  return [...orbits.values()];
}

function symmetry(id: string): Pattern {
  const maps = SYMMETRIES[id]!;
  return {
    id,
    capBonus: 0,
    applies: always,
    holds: (size, _solution, givens) => givenCells(givens).every((i) => maps.every((map) => isGiven(givens, imageOf(map, size, i)))),
    // The full grid always solves, and every orbit is a group of cells to drop together.
    run: (ctx) => removeBest(ctx, allCells(ctx.size), orbitsOf(id, ctx.size)),
  };
}

// Allowed cells: the givens lie in a fixed region or on tiles of some classes. Start from every allowed cell, then drop single cells.

function allowedCells(id: string, applies: Pattern['applies'], allowed: (size: number, solution: readonly Tile[], i: number) => boolean): Pattern {
  return {
    id,
    capBonus: 0,
    applies,
    holds: (size, solution, givens) => givenCells(givens).every((i) => allowed(size, solution, i)),
    run: (ctx) => removeBest(ctx, allCells(ctx.size).filter((i) => allowed(ctx.size, ctx.solution, i))),
  };
}

const inRegion = (region: (r: number, c: number, n: number) => boolean) => (size: number, _solution: readonly Tile[], i: number): boolean =>
  region(Math.floor(i / size), i % size, size);

const regionPattern = (id: string, region: (r: number, c: number, n: number) => boolean): Pattern => allowedCells(id, always, inRegion(region));

/** `needAll`: every class must be in the tile set. Otherwise one is enough. */
function classPattern(id: string, classes: readonly TileClass[], needAll: boolean): Pattern {
  return allowedCells(
    id,
    (present) => (needAll ? classes.every((c) => present.includes(c)) : classes.some((c) => present.includes(c))),
    (_size, solution, i) => classes.includes(tileClass(solution[i]!)),
  );
}

// Isolated: no two givens touch, so every one stands alone. Start from a random maximal set of such cells, then drop single cells.

const ISOLATED_STARTS = 5;

function neighbours(size: number, i: number, diagonal: boolean): number[] {
  const r = Math.floor(i / size);
  const c = i % size;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if ((dr === 0 && dc === 0) || (!diagonal && dr !== 0 && dc !== 0)) continue;
      out.push(((r + dr + size) % size) * size + ((c + dc + size) % size));
    }
  }
  return out;
}

function isolated(id: string, diagonal: boolean): Pattern {
  return {
    id,
    capBonus: 0,
    applies: always,
    holds: (size, _solution, givens) => givenCells(givens).every((i) => neighbours(size, i, diagonal).every((j) => !isGiven(givens, j))),
    run: (ctx) => {
      let best: number[] | null = null;
      for (let start = 0; start < ISOLATED_STARTS; start++) {
        const taken: number[] = [];
        const blocked = new Set<number>();
        for (const i of ctx.rng.shuffle(allCells(ctx.size))) {
          if (blocked.has(i)) continue;
          taken.push(i);
          blocked.add(i);
          for (const j of neighbours(ctx.size, i, diagonal)) blocked.add(j);
        }
        const result = removeBest(ctx, taken, undefined, 1);
        if (result !== null && (best === null || result.length < best.length)) best = result;
      }
      return best;
    },
  };
}

// Closed outline: no wrapping. A given has an arm in a direction exactly when the next given that way (or none) is reached by it, so the pipes
// join consecutive givens in each row and column and never run off the board. Each connected piece owns its rows and columns.

const BUILD_ATTEMPTS = 1500;
/** Valid sets found by the build step before it stops. */
const BUILT_SETS = 12;

/** The next given from cell `i` in direction `d` without wrapping, or -1 at the board edge. */
function nextGiven(size: number, has: ArrayLike<number>, i: number, d: Dir): number {
  for (let r = Math.floor(i / size) + DR[d]!, c = (i % size) + DC[d]!; r >= 0 && r < size && c >= 0 && c < size; r += DR[d]!, c += DC[d]!) {
    if (has[r * size + c]) return r * size + c;
  }
  return -1;
}

function closedHolds(size: number, solution: readonly Tile[], has: ArrayLike<number>): boolean {
  for (let i = 0; i < size * size; i++) {
    if (!has[i]) continue;
    for (const d of DIRS) if (hasArm(solution[i]!, d) !== (nextGiven(size, has, i, d) >= 0)) return false;
  }
  return true;
}

const maskOf = (givens: readonly (Tile | null)[]): Uint8Array => Uint8Array.from(givens, (g) => (g === null ? 0 : 1));
const maskCells = (has: ArrayLike<number>): number[] => Array.from({ length: has.length }, (_, i) => i).filter((i) => has[i]);

/** The pieces of a valid set: givens joined by the pipes between consecutive givens. */
function closedPieces(size: number, solution: readonly Tile[], has: ArrayLike<number>): number[][] {
  const parent = allCells(size);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
  for (let i = 0; i < size * size; i++) {
    if (!has[i]) continue;
    for (const d of [1, 2] as const) {
      const j = hasArm(solution[i]!, d) ? nextGiven(size, has, i, d) : -1;
      if (j >= 0) parent[find(i)] = find(j);
    }
  }
  const pieces = new Map<number, number[]>();
  for (let i = 0; i < size * size; i++) if (has[i]) pieces.set(find(i), [...(pieces.get(find(i)) ?? []), i]);
  return [...pieces.values()];
}

/** Cells that can be in some valid set: drops cells with an arm whose ray reaches the board edge without passing a surviving cell with the opposite arm. */
function closedCandidates(size: number, solution: readonly Tile[]): Uint8Array {
  const alive = new Uint8Array(size * size).fill(1);
  const hasPartner = (i: number, d: Dir): boolean => {
    for (let r = Math.floor(i / size) + DR[d]!, c = (i % size) + DC[d]!; r >= 0 && r < size && c >= 0 && c < size; r += DR[d]!, c += DC[d]!) {
      if (alive[r * size + c] && hasArm(solution[r * size + c]!, opposite(d))) return true;
    }
    return false;
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < size * size; i++) {
      if (alive[i] && DIRS.some((d) => hasArm(solution[i]!, d) && !hasPartner(i, d))) {
        alive[i] = 0;
        changed = true;
      }
    }
  }
  return alive;
}

/** Random valid sets: walk the cells in order with a state per row and column (no given yet, last given has an arm onward, closed). */
function buildClosedSets(ctx: SearchContext, candidates: Uint8Array): Uint8Array[] {
  const { size, solution, rng } = ctx;
  const found: Uint8Array[] = [];
  for (let attempt = 0; attempt < BUILD_ATTEMPTS && found.length < BUILT_SETS; attempt++) {
    const keep = attempt === 0 ? 1 : 1 - 0.3 * rng.next();
    const rowState = new Uint8Array(size);
    const colState = new Uint8Array(size);
    const has = new Uint8Array(size * size);
    let count = 0;
    for (let i = 0; i < size * size; i++) {
      if (!candidates[i]) continue;
      const r = Math.floor(i / size);
      const c = i % size;
      const t = solution[i]!;
      const rowOk = rowState[r] === 0 ? !hasArm(t, 3) : rowState[r] === 1 && hasArm(t, 3);
      const colOk = colState[c] === 0 ? !hasArm(t, 0) : colState[c] === 1 && hasArm(t, 0);
      if (!rowOk || !colOk || (keep < 1 && rng.next() > keep)) continue;
      rowState[r] = hasArm(t, 1) ? 1 : 2;
      colState[c] = hasArm(t, 2) ? 1 : 2;
      has[i] = 1;
      count++;
    }
    if (count < ctx.minGivens || !closedHolds(size, solution, has)) continue;
    if (found.some((f) => f.every((v, i) => v === has[i]))) continue;
    if (solves(ctx, givensOf(solution, maskCells(has)))) found.push(has);
  }
  return found;
}

/** Tiles that pass straight through in both axes, or have no arm along it, so a single given of one can go while the set stays valid. */
const isPassThrough = (t: Tile): boolean => hasArm(t, 0) === hasArm(t, 2) && hasArm(t, 1) === hasArm(t, 3);

/** Greedy removal over whole pieces and pass-through single cells, regrouping after each sweep because a removal can split a piece. */
function removeClosed(ctx: SearchContext, start: Uint8Array): number[] {
  const { size, solution } = ctx;
  const has = start.slice();
  const givens = givensOf(solution, maskCells(has));
  const failed = new Set<string>();
  let count = has.reduce((a, b) => a + b, 0);
  for (let changed = true; changed; ) {
    changed = false;
    const singles = allCells(size).filter((i) => has[i] && isPassThrough(solution[i]!)).map((i) => [i]);
    for (const unit of ctx.rng.shuffle([...closedPieces(size, solution, has), ...singles])) {
      const key = unit.join(',');
      if (failed.has(key) || count - unit.length < ctx.minGivens || !unit.every((i) => has[i])) continue;
      if (dropIfSolved(ctx, givens, unit)) {
        for (const i of unit) has[i] = 0;
        count -= unit.length;
        changed = true;
      } else failed.add(key);
    }
  }
  return maskCells(has);
}

const closedOutline: Pattern = {
  id: 'closed-outline',
  capBonus: 0,
  applies: always,
  holds: (size, solution, givens) => closedHolds(size, solution, maskOf(givens)),
  run: (ctx) => {
    const candidates = closedCandidates(ctx.size, ctx.solution);
    const cells = allCells(ctx.size).filter((i) => candidates[i]);
    if (cells.length < ctx.minGivens || !solves(ctx, givensOf(ctx.solution, cells))) return null;
    const starts = buildClosedSets(ctx, candidates);
    if (starts.length === 0) return null;
    let best: number[] | null = null;
    for (let order = 0; order < REMOVAL_ORDERS; order++) {
      const result = removeClosed(ctx, starts[ctx.rng.int(starts.length)]!);
      if (best === null || result.length < best.length) best = result;
    }
    return best;
  },
};

// Whole pipes: every arm of a given leads to a given, so the givens are complete pipe networks of the solution.

const SUBSET_SAMPLES = 4000;
const SUBSET_GRADES = 300;

/** The solution's connected pipe networks, with wrapping. An empty tile is a network of one cell. */
function networks(size: number, solution: readonly Tile[]): number[][] {
  const parent = allCells(size);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      if (hasArm(solution[i]!, 1)) parent[find(i)] = find(r * size + ((c + 1) % size));
      if (hasArm(solution[i]!, 2)) parent[find(i)] = find(((r + 1) % size) * size + c);
    }
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < size * size; i++) groups.set(find(i), [...(groups.get(find(i)) ?? []), i]);
  return [...groups.values()];
}

/** Tries random unions of networks with a total size in [minGivens, cap], the smallest first. */
function searchNetworks(ctx: SearchContext, pieces: readonly number[][]): number[] | null {
  const tried = new Set<string>();
  const candidates: { picked: number[]; total: number }[] = [];
  for (let sample = 0; sample < SUBSET_SAMPLES; sample++) {
    const target = ctx.minGivens + ctx.rng.int(ctx.cap - ctx.minGivens + 1);
    const picked: number[] = [];
    let total = 0;
    for (const k of ctx.rng.shuffle([...pieces.keys()])) {
      if (total + pieces[k]!.length > target) continue;
      picked.push(k);
      total += pieces[k]!.length;
    }
    const key = picked.sort((a, b) => a - b).join(',');
    if (total < ctx.minGivens || tried.has(key)) continue;
    tried.add(key);
    candidates.push({ picked, total });
  }
  candidates.sort((a, b) => a.total - b.total);
  for (const { picked } of candidates.slice(0, SUBSET_GRADES)) {
    const cells = picked.flatMap((k) => pieces[k]!);
    if (solves(ctx, givensOf(ctx.solution, cells))) return cells;
  }
  return null;
}

const wholePipes: Pattern = {
  id: 'whole-pipes',
  capBonus: 3,
  applies: always,
  holds: (size, solution, givens) =>
    givenCells(givens).every((i) =>
      DIRS.every((d) => !hasArm(solution[i]!, d) || isGiven(givens, ((Math.floor(i / size) + DR[d]! + size) % size) * size + ((i % size) + DC[d]! + size) % size)),
    ),
  run: (ctx) => {
    const pieces = networks(ctx.size, ctx.solution).filter((p) => p.length <= ctx.cap);
    const result = removeBest(ctx, pieces.flat(), pieces);
    // Null means even the union of every network does not solve, so no subset does.
    if (result === null) return null;
    return result.length <= ctx.cap ? result : searchNetworks(ctx, pieces);
  },
};

/**
 * Pipes point at the centre (`turns` 0) or away from it (`turns` 2). The centre band is the middle row and column, or the middle two of an even grid.
 * Quadrants and arms are numbered clockwise from the upper left and left arm, and each allows its tiles turned that many quarter turns.
 * Not used on easy: so few cells qualify that easy's minimum givens are almost never reached.
 */
function radial(id: string, turns: number): Pattern {
  const allowed = allowedCells(id, always, (n, solution, i) => {
    const lo = (n - 1) >> 1;
    const hi = n >> 1;
    const r = Math.floor(i / n);
    const c = i % n;
    const rowBand = r >= lo && r <= hi;
    const colBand = c >= lo && c <= hi;
    const t = solution[i]!;
    if (rowBand && colBand) return [0, 15, N | S, E | W].includes(t);
    const k = rowBand ? (c < lo ? 0 : 2) : colBand ? (r < lo ? 1 : 3) : (r < lo ? (c < lo ? 0 : 1) : c > hi ? 2 : 3);
    const base = rowBand || colBand ? [E, N | E | S, E | W] : [E | S];
    return base.some((b) => rotate(b, k + turns) === t);
  });
  return { ...allowed, tiers: ['medium', 'hard', 'expert'] };
}

export const PATTERNS: readonly Pattern[] = [
  symmetry('rot180'),
  symmetry('rot90'),
  symmetry('mirror-lr'),
  symmetry('mirror-diag'),
  symmetry('mirror-both'),
  symmetry('d4'),
  regionPattern('frame', (r, c, n) => r === 0 || c === 0 || r === n - 1 || c === n - 1),
  regionPattern('x', (r, c, n) => r === c || r + c === n - 1),
  classPattern('colour-stub', ['stub'], true),
  classPattern('colour-straight', ['straight'], true),
  classPattern('colour-L', ['L'], true),
  classPattern('colour-T', ['T'], true),
  classPattern('colour-violet', ['empty', 'cross'], true),
  classPattern('no-direction', ['empty', 'cross', 'straight'], false),
  isolated('isolated', false),
  isolated('isolated-diagonal', true),
  closedOutline,
  wholePipes,
];

/** Patterns v3 leaves out: their givens look like random scattering. */
export const DROPPED_IN_V3: readonly string[] = ['mirror-lr', 'mirror-diag', 'isolated', 'isolated-diagonal'];

export const PATTERNS_V3: readonly Pattern[] = [...PATTERNS.filter((p) => !DROPPED_IN_V3.includes(p.id)), radial('inward', 0), radial('outward', 2)];
