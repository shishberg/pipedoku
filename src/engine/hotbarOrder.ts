import { hasArm, tileClass, tileColour, transpose, type Dir, type Tile, type TileClass } from './tiles';

/**
 * How the hotbar's slots are laid out: along a row under the board, down one column beside it, or in two columns
 * beside it, filled row by row (left slot, then right slot), or in two rows under it, the top row filled first.
 */
export type HotbarShape = 'row' | 'column' | 'two-columns' | 'two-rows';

/** The order of classes in the search, and so the order of colours where the search has a free choice. Empty comes before cross, and both are violet. */
export const CLASS_ORDER: readonly TileClass[] = ['empty', 'cross', 'stub', 'straight', 'L', 'T'];

// Cost weights, in priority order. Each level's total stays below the next weight up: at most 22 neighbour pairs (16 tiles in
// two columns: 8 across and 14 down), so under 2.2e7 for broken pairs, and at most 120 pairs of tiles for inversions.
const COLOUR_CHANGE = 1e9;
const BROKEN = 1e6;
const CLASS_INVERSION = 1e3;
const VALUE_INVERSION = 1;

const rank = (t: Tile): number => CLASS_ORDER.indexOf(tileClass(t));

const cache = new Map<string, Tile[]>();

/** The tiles in the order the search takes them: by class, then by value. */
export const sortedTiles = (tiles: readonly Tile[]): Tile[] => [...tiles].sort((a, b) => rank(a) - rank(b) || a - b);

/**
 * The orders for all 16 tiles, as the search finds them. The search takes about 35 ms for `row`, 40 ms for `column` and 320 ms for
 * `two-columns`, and the full set is always the same, so a page load returns these instead. `two-rows` derives from `two-columns`.
 * A test checks each against the search.
 */
export const FULL_SET_ORDERS = {
  row: [0, 15, 8, 1, 4, 2, 10, 5, 3, 9, 6, 12, 7, 11, 14, 13],
  column: [0, 15, 1, 2, 8, 4, 5, 10, 6, 3, 12, 9, 14, 7, 13, 11],
  'two-columns': [0, 15, 8, 1, 4, 2, 5, 10, 3, 12, 6, 9, 7, 14, 11, 13],
} as const satisfies Record<Exclude<HotbarShape, 'two-rows'>, readonly Tile[]>;
const FULL_SET_KEY = sortedTiles(Array.from({ length: 16 }, (_, i) => i)).join(',');

/**
 * The order for a hotbar's tiles. Tiles of one colour stay together: in a row or column as one run, in
 * two columns as one block, with as few colour changes between neighbours as possible. Empty and cross are one colour, so they sit together. Within that, neighbouring slots
 * follow the board's adjacency rule as far as possible: across the wall between them, both tiles have an arm or
 * neither does. Then the classes follow `CLASS_ORDER` and the tiles within a class follow tile value, as closely as
 * the first two allow. The two ends are free. Some sets have broken neighbours, because grouping comes first.
 */
export function hotbarOrder(tiles: readonly Tile[], shape: HotbarShape): Tile[] {
  if (shape === 'two-rows') return twoRows(tiles);
  const sorted = sortedTiles(tiles);
  if (sorted.join(',') === FULL_SET_KEY) return [...FULL_SET_ORDERS[shape]];
  const key = `${shape}:${sorted.join(',')}`;
  const hit = cache.get(key);
  if (hit) return [...hit];
  const order = searchOrder(sorted, shape);
  cache.set(key, order);
  return [...order];
}

/**
 * Two rows are two columns turned on their side. Reflecting every tile across the main diagonal swaps its horizontal and
 * vertical neighbours, so the two-columns order of the reflected tiles, with its left column as the top row and its right
 * column as the bottom row, is the two-rows order once the tiles are reflected back. With an odd count the extra tile
 * is the last of the top row, as in the grid.
 */
function twoRows(tiles: readonly Tile[]): Tile[] {
  const flat = hotbarOrder(tiles.map(transpose), 'two-columns').map(transpose);
  const top = flat.filter((_, i) => i % 2 === 0);
  const bottom = flat.filter((_, i) => i % 2 === 1);
  return [...top, ...bottom];
}

/** Costs that depend on the set of tiles alone, worked out once per search. */
interface Tables {
  /** Cost of tile `b` directly after tile `a` across a wall; index `a * (n + 1) + b`, and 0 when either is the extra index `n`. */
  pair: (out: Dir, into: Dir) => Float64Array;
  /** Per tile, the bit mask of tiles that, placed earlier, count as a class inversion with it. */
  higherClass: Int32Array;
  /** Per tile, the bit mask of same-class tiles with a greater value, which count as a value inversion when placed earlier. */
  sameClassGreater: Int32Array;
  /** Number of set bits, for every mask of `n` bits. */
  bits: Uint8Array;
}

function tables(tiles: readonly Tile[]): Tables {
  const n = tiles.length;
  const ranks = tiles.map(rank);
  const colours = tiles.map(tileColour);
  const higherClass = new Int32Array(n);
  const sameClassGreater = new Int32Array(n);
  for (let t = 0; t < n; t++) {
    for (let p = 0; p < n; p++) {
      if (ranks[p]! > ranks[t]!) higherClass[t]! |= 1 << p;
      else if (ranks[p] === ranks[t] && tiles[p]! > tiles[t]!) sameClassGreater[t]! |= 1 << p;
    }
  }
  const bits = new Uint8Array(1 << n);
  for (let m = 1; m < bits.length; m++) bits[m] = bits[m >> 1]! + (m & 1);
  const pair = (out: Dir, into: Dir): Float64Array => {
    const w = n + 1;
    const table = new Float64Array(w * w);
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        table[a * w + b] = (hasArm(tiles[a]!, out) !== hasArm(tiles[b]!, into) ? BROKEN : 0) + (colours[a] !== colours[b] ? COLOUR_CHANGE : 0);
      }
    }
    return table;
  };
  return { pair, higherClass, sameClassGreater, bits };
}

/**
 * Exact search over tiles already in `sortedTiles` order, one grid row at a time. A row's cost depends on the tiles already placed (for inversions) and on the
 * previous row's tiles (for the pairs between rows), so the state is (placed set, previous row's left tile, previous
 * row's right tile). A `row` or `column` hotbar is a chain of rows of one tile, joined east to west or north to south.
 * `two-columns` rows hold two tiles; with an odd count the last row has only its left tile.
 *
 * The previous row's tiles are always in the placed set, so a placed set holds one state per choice of them rather than
 * one per pair of tiles. That keeps 16 tiles in two columns to a few million states. `ids` maps a state to its slot.
 */
export function searchOrder(tiles: readonly Tile[], shape: Exclude<HotbarShape, 'two-rows'>): Tile[] {
  const n = tiles.length;
  if (n < 2) return [...tiles];
  const { pair, higherClass, sameClassGreater, bits } = tables(tiles);
  const width = shape === 'two-columns' ? 2 : 1;
  const down = shape === 'row' ? pair(1, 3) : pair(2, 0);
  const across = pair(1, 3);
  const none = n;
  const w = n + 1;
  const full = (1 << n) - 1;
  /** The tiles a previous row can end in: those placed, or `none` before any is. */
  const members = (placed: number): number => Math.max(bits[placed]!, 1);
  /** Slots per left tile: one per right tile, plus `none` for a last row of one tile. A row of one tile has no right tile. */
  const rightSlots = (placed: number): number => (width === 1 ? 1 : members(placed) + 1);
  /** Placed sets that no row ends on get no slots: with two tiles to a row, only even counts, and the full set. */
  const slots = (placed: number): number => (width === 2 && bits[placed]! % 2 === 1 && placed !== full ? 0 : members(placed) * rightSlots(placed));
  const base = new Int32Array(full + 2);
  for (let placed = 0; placed <= full; placed++) base[placed + 1] = base[placed]! + slots(placed);
  const rank = (placed: number, tile: number): number => (tile === none ? 0 : bits[placed & ((1 << tile) - 1)]!);
  const id = (placed: number, left: number, right: number): number =>
    base[placed]! + rank(placed, left) * rightSlots(placed) + (width === 1 ? 0 : right === none ? (placed === 0 ? 0 : members(placed)) : rank(placed, right));
  const cost = new Float64Array(base[full + 1]!).fill(Infinity);
  const parent = new Int32Array(cost.length).fill(-1);
  const leftOf = new Uint8Array(cost.length);
  const rightOf = new Uint8Array(cost.length);
  const start = id(0, none, none);
  cost[start] = 0;
  const set = (state: number, from: number, left: number, right: number, value: number): void => {
    cost[state] = value;
    parent[state] = from;
    leftOf[state] = left;
    rightOf[state] = right;
  };
  /** The tiles of the placed set the loop is on, in order. */
  const prev = new Int32Array(w);
  /** Inversions caused by adding `tile` after the tiles in `placed`. */
  const inversions = (placed: number, tile: number): number =>
    bits[placed & higherClass[tile]!]! * CLASS_INVERSION + bits[placed & sameClassGreater[tile]!]! * VALUE_INVERSION;
  for (let placed = 0; placed < full; placed += 1) {
    // Two-tile rows are the only way to add tiles in twos, so odd masks are reachable only as the end.
    if (width === 2 && bits[placed]! % 2 === 1) continue;
    const first = base[placed]!;
    const count = members(placed);
    if (placed === 0) prev[0] = none;
    else for (let i = 0, rest = placed; rest; rest &= rest - 1) prev[i++] = 31 - Math.clz32(rest & -rest);
    const rs = rightSlots(placed);
    for (let a = 0; a < n; a++) {
      if ((placed >> a) & 1) continue;
      const withA = placed | (1 << a);
      const aCost = inversions(placed, a);
      if (width === 1 || withA === full) {
        // A row of one tile: just a left tile.
        let best = Infinity;
        let from = -1;
        for (let li = 0; li < count; li++) {
          for (let ri = 0; ri < rs; ri++) {
            const slot = first + li * rs + ri;
            const here = cost[slot]!;
            if (here === Infinity) continue;
            const c = here + down[prev[li]! * w + a]!;
            if (c < best) (best = c), (from = slot);
          }
        }
        const state = id(withA, a, none);
        if (best + aCost < cost[state]!) set(state, from, a, none, best + aCost);
        continue;
      }
      for (let b = 0; b < n; b++) {
        if ((withA >> b) & 1) continue;
        const row = aCost + inversions(withA, b) + across[a * w + b]!;
        // The cheapest previous row to put this one under.
        let best = Infinity;
        let from = -1;
        for (let li = 0; li < count; li++) {
          const lc = down[prev[li]! * w + a]!;
          for (let ri = 0; ri < count; ri++) {
            const slot = first + li * rs + ri;
            const here = cost[slot]!;
            if (here === Infinity) continue;
            const c = here + lc + down[prev[ri]! * w + b]!;
            if (c < best) (best = c), (from = slot);
          }
        }
        if (from < 0) continue;
        const state = id(withA | (1 << b), a, b);
        if (best + row < cost[state]!) set(state, from, a, b, best + row);
      }
    }
  }
  let best = -1;
  for (let left = 0; left < n; left++) {
    for (let right = 0; right <= (width === 1 ? none : n); right++) {
      if (width === 1 && right !== none) continue;
      const state = id(full, left, right);
      if (cost[state]! < (best < 0 ? Infinity : cost[best]!)) best = state;
    }
  }
  const rows: Tile[][] = [];
  for (let state = best; state !== start; state = parent[state]!) {
    const left = leftOf[state]!;
    const right = rightOf[state]!;
    rows.push(right === none ? [tiles[left]!] : [tiles[left]!, tiles[right]!]);
  }
  return rows.reverse().flat();
}
