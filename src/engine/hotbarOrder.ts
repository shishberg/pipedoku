import { hasArm, tileClass, type Dir, type Tile, type TileClass } from './tiles';

/**
 * How the hotbar's slots are laid out: along a row under the board, down one column beside it, or in two columns
 * beside it, filled row by row (left slot, then right slot).
 */
export type HotbarShape = 'row' | 'column' | 'two-columns';

/** Also the colour order, because tiles are coloured by class. */
export const CLASS_ORDER: readonly TileClass[] = ['empty', 'cross', 'stub', 'straight', 'L', 'T'];

// Cost weights, in priority order. Each level's total stays below the next weight (at most 16 tiles, so at most 120 pairs).
const BROKEN = 1e9;
const CLASS_CHANGE = 1e6;
const CLASS_INVERSION = 1e3;
const VALUE_INVERSION = 1;

const rank = (t: Tile): number => CLASS_ORDER.indexOf(tileClass(t));

const cache = new Map<string, Tile[]>();

/**
 * The order for a hotbar's tiles. Neighbouring slots follow the board's adjacency rule: across the wall between
 * them, both tiles have an arm or neither does. Among the orders that do, the colours stay grouped and follow
 * `CLASS_ORDER` as closely as that allows. The two ends are free. A tile set with no such chain still gets an
 * order, with as few broken neighbours as possible.
 */
export function hotbarOrder(tiles: readonly Tile[], shape: HotbarShape): Tile[] {
  const sorted = [...tiles].sort((a, b) => rank(a) - rank(b) || a - b);
  const key = `${shape}:${sorted.join(',')}`;
  const hit = cache.get(key);
  if (hit) return [...hit];
  const order = search(sorted, shape);
  cache.set(key, order);
  return [...order];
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
        table[a * w + b] = (hasArm(tiles[a]!, out) !== hasArm(tiles[b]!, into) ? BROKEN : 0) + (ranks[a] !== ranks[b] ? CLASS_CHANGE : 0);
      }
    }
    return table;
  };
  return { pair, higherClass, sameClassGreater, bits };
}

/**
 * Exact search, one grid row at a time. A row's cost depends on the tiles already placed (for inversions) and on the
 * previous row's tiles (for the pairs between rows), so the state is (placed set, previous row's left tile, previous
 * row's right tile). A `row` or `column` hotbar is a chain of rows of one tile, joined east to west or north to south.
 * `two-columns` rows hold two tiles; with an odd count the last row has only its left tile.
 */
function search(tiles: readonly Tile[], shape: HotbarShape): Tile[] {
  const n = tiles.length;
  if (n < 2) return [...tiles];
  const { pair, higherClass, sameClassGreater, bits } = tables(tiles);
  const width = shape === 'two-columns' ? 2 : 1;
  const down = shape === 'row' ? pair(1, 3) : pair(2, 0);
  const across = pair(1, 3);
  const none = n;
  const w = n + 1;
  // A row of one tile has no right tile, so its state has no room for one.
  const rights = width === 1 ? 1 : w;
  const noRight = width === 1 ? 0 : none;
  const full = (1 << n) - 1;
  const id = (placed: number, left: number, right: number): number => (placed * w + left) * rights + right;
  const cost = new Float64Array((1 << n) * w * rights).fill(Infinity);
  const parent = new Int32Array(cost.length).fill(-1);
  const start = id(0, none, noRight);
  cost[start] = 0;
  /** Inversions caused by adding `tile` after the tiles in `placed`. */
  const inversions = (placed: number, tile: number): number =>
    bits[placed & higherClass[tile]!]! * CLASS_INVERSION + bits[placed & sameClassGreater[tile]!]! * VALUE_INVERSION;
  for (let placed = 0; placed < full; placed += 1) {
    // Two-tile rows are the only way to add tiles in twos, so odd masks are reachable only as the end.
    if (width === 2 && bits[placed]! % 2 === 1) continue;
    const first = id(placed, 0, 0);
    for (let a = 0; a < n; a++) {
      if ((placed >> a) & 1) continue;
      const withA = placed | (1 << a);
      const aCost = inversions(placed, a);
      if (width === 1 || withA === full) {
        // A row of one tile: just a left tile.
        let best = Infinity;
        let from = -1;
        for (let left = 0; left <= n; left++) {
          for (let right = 0; right < rights; right++) {
            const here = cost[first + left * rights + right]!;
            if (here === Infinity) continue;
            const c = here + down[left * w + a]!;
            if (c < best) (best = c), (from = first + left * rights + right);
          }
        }
        const state = id(withA, a, noRight);
        if (best + aCost < cost[state]!) {
          cost[state] = best + aCost;
          parent[state] = from;
        }
        continue;
      }
      for (let b = 0; b < n; b++) {
        if ((withA >> b) & 1) continue;
        const row = aCost + inversions(withA, b) + across[a * w + b]!;
        // The cheapest previous row to put this one under.
        let best = Infinity;
        let from = -1;
        for (let left = 0; left <= n; left++) {
          const lc = down[left * w + a]!;
          for (let right = 0; right <= n; right++) {
            const here = cost[first + left * w + right]!;
            if (here === Infinity) continue;
            const c = here + lc + down[right * w + b]!;
            if (c < best) (best = c), (from = first + left * w + right);
          }
        }
        if (from < 0) continue;
        const state = id(withA | (1 << b), a, b);
        if (best + row < cost[state]!) {
          cost[state] = best + row;
          parent[state] = from;
        }
      }
    }
  }
  let best = -1;
  for (let left = 0; left < n; left++) {
    for (let right = 0; right < rights; right++) {
      const state = id(full, left, right);
      if (cost[state]! < (best < 0 ? Infinity : cost[best]!)) best = state;
    }
  }
  const rows: Tile[][] = [];
  for (let state = best; state !== start; state = parent[state]!) {
    const right = state % rights;
    const left = Math.floor(state / rights) % w;
    rows.push(right === noRight ? [tiles[left]!] : [tiles[left]!, tiles[right]!]);
  }
  return rows.reverse().flat();
}
