import { describe, expect, it } from 'vitest';
import { hasArm, tileClass, tilesOfClasses, type Dir, type Tile } from './tiles';
import { CLASS_ORDER, hotbarOrder, type HotbarShape } from './hotbarOrder';
import { TIER_IDS, tierTileSets } from './tiers';

const SHAPES: HotbarShape[] = ['row', 'column', 'two-columns'];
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
    for (const shape of SHAPES) {
      it(`finds the cheapest order in ${shape} for small sets`, () => {
        for (const tiles of sets) {
          const best = Math.min(...perms([...tiles]).map((p) => cost(p, shape)));
          expect(cost(hotbarOrder(tiles, shape), shape)).toBe(best);
        }
      });
    }
  });
});
