import { hasArm, tileClass, type Tile, type TileClass } from './tiles';

/** Which way the hotbar's slots run: along a row under the board, or down a column beside it. */
export type HotbarAxis = 'horizontal' | 'vertical';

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
export function hotbarOrder(tiles: readonly Tile[], axis: HotbarAxis): Tile[] {
  const sorted = [...tiles].sort((a, b) => rank(a) - rank(b) || a - b);
  const key = `${axis}:${sorted.join(',')}`;
  const hit = cache.get(key);
  if (hit) return [...hit];
  const order = search(sorted, axis);
  cache.set(key, order);
  return [...order];
}

/** Exact search over (set of placed tiles, last tile): the cost of adding a tile depends only on those two. */
function search(tiles: readonly Tile[], axis: HotbarAxis): Tile[] {
  const n = tiles.length;
  if (n < 2) return [...tiles];
  const [out, into] = axis === 'horizontal' ? ([1, 3] as const) : ([2, 0] as const);
  const full = (1 << n) - 1;
  const cost = new Float64Array((1 << n) * n).fill(Infinity);
  const from = new Int8Array((1 << n) * n).fill(-1);
  const add = (placed: number, last: number, next: number): number => {
    const t = tiles[next]!;
    let c = 0;
    if (last >= 0) {
      const l = tiles[last]!;
      if (hasArm(l, out) !== hasArm(t, into)) c += BROKEN;
      if (rank(l) !== rank(t)) c += CLASS_CHANGE;
    }
    for (let k = 0; k < n; k++) {
      if (!((placed >> k) & 1)) continue;
      const p = tiles[k]!;
      if (rank(p) > rank(t)) c += CLASS_INVERSION;
      else if (rank(p) === rank(t) && p > t) c += VALUE_INVERSION;
    }
    return c;
  };
  for (let j = 0; j < n; j++) cost[(1 << j) * n + j] = add(0, -1, j);
  for (let placed = 1; placed <= full; placed++) {
    for (let last = 0; last < n; last++) {
      const here = cost[placed * n + last]!;
      if (here === Infinity) continue;
      for (let next = 0; next < n; next++) {
        if ((placed >> next) & 1) continue;
        const state = (placed | (1 << next)) * n + next;
        const c = here + add(placed, last, next);
        if (c < cost[state]!) {
          cost[state] = c;
          from[state] = last;
        }
      }
    }
  }
  let last = 0;
  for (let l = 1; l < n; l++) if (cost[full * n + l]! < cost[full * n + last]!) last = l;
  const order: Tile[] = [];
  let placed = full;
  while (last >= 0) {
    order.push(tiles[last]!);
    const prev = from[placed * n + last]!;
    placed ^= 1 << last;
    last = prev;
  }
  return order.reverse();
}
