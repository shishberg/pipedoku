import { describe, expect, it } from 'vitest';
import { hasArm, tileClass, tilesOfClasses, type Dir, type Tile } from './tiles';
import { CLASS_ORDER, FULL_SET_ORDERS, hotbarOrder, searchOrder, sortedTiles, type HotbarShape } from './hotbarOrder';
import { TIER_IDS, tierTileSets } from './tiers';

const SHAPES: HotbarShape[] = ['row', 'column', 'two-columns', 'two-rows'];
/** The neighbouring pairs of a shape as [first, second, arm of the first, arm of the second facing it], by index in reading order. */
const neighbours = (n: number, shape: HotbarShape): [number, number, Dir, Dir][] => {
  const pairs: [number, number, Dir, Dir][] = [];
  for (let i = 0; i < n; i++) {
    if (shape === 'row' && i + 1 < n) pairs.push([i, i + 1, 1, 3]);
    if (shape === 'column' && i + 1 < n) pairs.push([i, i + 1, 2, 0]);
    if (shape === 'two-columns') {
      if (i % 2 === 0 && i + 1 < n) pairs.push([i, i + 1, 1, 3]);
      if (i + 2 < n) pairs.push([i, i + 2, 2, 0]);
    }
    if (shape === 'two-rows') {
      const columns = Math.ceil(n / 2);
      if ((i + 1) % columns !== 0 && i + 1 < n) pairs.push([i, i + 1, 1, 3]);
      if (i + columns < n) pairs.push([i, i + columns, 2, 0]);
    }
  }
  return pairs;
};
/** Neighbouring slots connect: across the wall between them, both have an arm or neither does. */
const breaks = (order: readonly Tile[], shape: HotbarShape): number =>
  neighbours(order.length, shape).filter(([a, b, out, into]) => hasArm(order[a]!, out) !== hasArm(order[b]!, into)).length;
const classChanges = (order: readonly Tile[]): number => order.slice(1).filter((t, i) => tileClass(t) !== tileClass(order[i]!)).length;
const glyph = (t: Tile): string => ' ╵╶└╷│┌├╴┘─┴┐┤┬┼'[t]!;
const glyphs = (order: readonly Tile[]): string => order.map(glyph).join('');
const set = (...c: Parameters<typeof tilesOfClasses>[0]) => tilesOfClasses(c);

describe('hotbarOrder', () => {
  for (const tier of TIER_IDS) {
    for (const tiles of tierTileSets(tier)) {
      for (const shape of SHAPES) {
        it(`${tier} ${glyphs(tiles)} ${shape}: a permutation whose neighbours all connect`, () => {
          const order = hotbarOrder(tiles, shape);
          expect([...order].sort((a, b) => a - b)).toEqual([...tiles].sort((a, b) => a - b));
          expect(breaks(order, shape)).toBe(0);
        });
      }
    }
  }

  it('orders the horizontal row as the prototype did', () => {
    expect(glyphs(hotbarOrder(set('stub', 'L'), 'row'))).toBe('╵╶╴╷└┘┌┐');
    expect(glyphs(hotbarOrder(set('stub', 'T'), 'row'))).toBe('╵╶╴╷├┴┬┤');
    expect(glyphs(hotbarOrder(set('L', 'T'), 'row'))).toBe('└┘┌┐├┴┬┤');
    expect(glyphs(hotbarOrder(set('empty', 'cross', 'straight', 'L'), 'row'))).toBe(' │└┼─┘┌┐');
  });

  it('keeps colours grouped as tightly as the arm rule allows', () => {
    expect(classChanges(hotbarOrder(set('stub', 'L'), 'row'))).toBe(1);
    expect(classChanges(hotbarOrder(set('stub', 'L'), 'column'))).toBe(1);
    expect(classChanges(hotbarOrder(set('L', 'T'), 'row'))).toBe(1);
  });

  it('gives each shape its own order', () => {
    const tiles = set('stub', 'L');
    expect(hotbarOrder(tiles, 'column')).not.toEqual(hotbarOrder(tiles, 'row'));
  });

  it('still orders a set with no connecting chain, and does not wrap the ends', () => {
    // Both tiles have an east arm and no west arm, so no order connects them.
    const order = hotbarOrder([2, 3], 'row');
    expect([...order].sort()).toEqual([2, 3]);
    expect(breaks(order, 'row')).toBe(1);
  });

  it('does not depend on the input order', () => {
    const tiles = set('stub', 'L');
    expect(hotbarOrder([...tiles].reverse(), 'column')).toEqual(hotbarOrder(tiles, 'column'));
  });

  describe('two columns', () => {
    it('orders a few sets as expected', () => {
      expect(glyphs(hotbarOrder(set('stub', 'L'), 'two-columns'))).toBe('╵╶╴╷┌┘└┐');
      expect(glyphs(hotbarOrder(set('L', 'T'), 'two-columns'))).toBe('└┐┌┘├┬┴┤');
      expect(glyphs(hotbarOrder(set('empty', 'cross', 'straight', 'L'), 'two-columns'))).toBe(' │─┼┌┘└┐');
    });

    it('returns a permutation when the count is odd, so the last row has one slot', () => {
      const odd = tierTileSets('expert').map((t) => t.slice(0, t.length - 1));
      for (const tiles of odd) {
        const order = hotbarOrder(tiles, 'two-columns');
        expect(order).toHaveLength(tiles.length);
        expect([...order].sort((a, b) => a - b)).toEqual([...tiles].sort((a, b) => a - b));
      }
    });

    it('handles zero, one and two tiles', () => {
      expect(hotbarOrder([], 'two-columns')).toEqual([]);
      expect(hotbarOrder([5], 'two-columns')).toEqual([5]);
      expect(breaks(hotbarOrder([0, 5], 'two-columns'), 'two-columns')).toBe(0);
    });

    it('is deterministic and does not depend on the input order', () => {
      const tiles = set('stub', 'L');
      expect(hotbarOrder([...tiles].reverse(), 'two-columns')).toEqual(hotbarOrder(tiles, 'two-columns'));
      expect(hotbarOrder(tiles, 'two-columns')).toEqual(hotbarOrder(tiles, 'two-columns'));
    });
  });

  describe('two rows', () => {
    const all = Array.from({ length: 16 }, (_, i) => i);

    it('fills the top row left to right, then the bottom row, with every neighbour connecting in both directions', () => {
      const order = hotbarOrder(all, 'two-rows');
      expect([...order].sort((a, b) => a - b)).toEqual(all);
      expect(breaks(order, 'two-rows')).toBe(0);
      const top = order.slice(0, 8);
      const bottom = order.slice(8);
      for (let i = 0; i < 7; i++) {
        expect(hasArm(top[i]!, 1)).toBe(hasArm(top[i + 1]!, 3));
        expect(hasArm(bottom[i]!, 1)).toBe(hasArm(bottom[i + 1]!, 3));
      }
      for (let i = 0; i < 8; i++) {
        expect(hasArm(top[i]!, 2)).toBe(hasArm(bottom[i]!, 0));
      }
    });

    it('gives the top row the extra slot when the count is odd', () => {
      const tiles = set('stub', 'L', 'straight');
      const order = hotbarOrder(tiles, 'two-rows');
      expect(order).toHaveLength(tiles.length);
      expect(breaks(order, 'two-rows')).toBe(0);
    });

    it('handles zero, one and two tiles', () => {
      expect(hotbarOrder([], 'two-rows')).toEqual([]);
      expect(hotbarOrder([5], 'two-rows')).toEqual([5]);
      expect([...hotbarOrder([5, 10], 'two-rows')].sort((a, b) => a - b)).toEqual([5, 10]);
    });

    it('does not depend on the input order', () => {
      expect(hotbarOrder([...all].reverse(), 'two-rows')).toEqual(hotbarOrder(all, 'two-rows'));
    });
  });

  describe('all 16 tiles', () => {
    const all = Array.from({ length: 16 }, (_, i) => i);
    const expected: Record<Exclude<HotbarShape, 'two-rows'>, Tile[]> = {
      row: [0, 1, 2, 15, 10, 8, 4, 5, 3, 9, 6, 12, 7, 11, 14, 13],
      column: [0, 2, 4, 15, 5, 1, 8, 10, 6, 3, 12, 9, 14, 7, 13, 11],
      'two-columns': [0, 5, 8, 1, 4, 2, 15, 10, 3, 12, 6, 9, 7, 14, 11, 13],
    };

    it.each(SHAPES.filter((s): s is Exclude<HotbarShape, 'two-rows'> => s !== 'two-rows'))('%s: orders them as the exact search always has', (shape) => {
      expect(hotbarOrder(all, shape)).toEqual(expected[shape]);
    });

    // The shipped orders are what makes the page open without a search, so they must stay equal to what the search finds.
    it.each(['row', 'column', 'two-columns'] as const)('%s: the shipped order equals the search result', (shape) => {
      expect(FULL_SET_ORDERS[shape]).toEqual(searchOrder(sortedTiles(all), shape));
    }, 10_000);
  });

  describe('against brute force', () => {
    const perms = <T>(a: T[]): T[][] => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
    const rank = (t: Tile): number => CLASS_ORDER.indexOf(tileClass(t));
    /** The cost the search minimises, written out directly: broken pairs, class changes, class inversions, value inversions. */
    const cost = (order: readonly Tile[], shape: HotbarShape): number => {
      let c = 0;
      for (const [a, b, out, into] of neighbours(order.length, shape)) {
        if (hasArm(order[a]!, out) !== hasArm(order[b]!, into)) c += 1e9;
        if (rank(order[a]!) !== rank(order[b]!)) c += 1e6;
      }
      for (let i = 0; i < order.length; i++) {
        for (let j = i + 1; j < order.length; j++) {
          if (rank(order[i]!) > rank(order[j]!)) c += 1e3;
          else if (rank(order[i]!) === rank(order[j]!) && order[i]! > order[j]!) c += 1;
        }
      }
      return c;
    };
    const sets: Tile[][] = [[0, 15, 1, 2, 4, 8, 3], [1, 2, 4, 8, 3, 6], [0, 15, 5, 10, 3, 6, 12], [1, 2, 3, 6, 12, 9, 7], [3, 6, 12, 9, 7, 14, 13], [5, 10, 1, 2], [3, 6, 5]];
    // A two-rows order is derived from the two-columns search, which counts inversions in its own slot order, so only its connections are checked above.
    for (const shape of SHAPES.filter((s) => s !== 'two-rows')) {
      it(`finds the cheapest order in ${shape} for small sets`, () => {
        for (const tiles of sets) {
          const best = Math.min(...perms([...tiles]).map((p) => cost(p, shape)));
          expect(cost(hotbarOrder(tiles, shape), shape)).toBe(best);
        }
      });
    }
  });
});
