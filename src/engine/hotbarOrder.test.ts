import { describe, expect, it } from 'vitest';
import { hasArm, tileClass, tilesOfClasses, type Tile } from './tiles';
import { hotbarOrder, type HotbarAxis } from './hotbarOrder';
import { TIER_IDS, tierTileSets } from './tiers';

const AXES: HotbarAxis[] = ['horizontal', 'vertical'];
/** Neighbouring slots connect: across the wall between them, both have an arm or neither does. */
const breaks = (order: readonly Tile[], axis: HotbarAxis): number =>
  order.slice(1).filter((t, i) => (axis === 'horizontal' ? hasArm(order[i]!, 1) !== hasArm(t, 3) : hasArm(order[i]!, 2) !== hasArm(t, 0))).length;
const classChanges = (order: readonly Tile[]): number => order.slice(1).filter((t, i) => tileClass(t) !== tileClass(order[i]!)).length;
const glyph = (t: Tile): string => ' ╵╶└╷│┌├╴┘─┴┐┤┬┼'[t]!;
const glyphs = (order: readonly Tile[]): string => order.map(glyph).join('');
const set = (...c: Parameters<typeof tilesOfClasses>[0]) => tilesOfClasses(c);

describe('hotbarOrder', () => {
  for (const tier of TIER_IDS) {
    for (const tiles of tierTileSets(tier)) {
      for (const axis of AXES) {
        it(`${tier} ${glyphs(tiles)} ${axis}: a permutation whose neighbours all connect`, () => {
          const order = hotbarOrder(tiles, axis);
          expect([...order].sort((a, b) => a - b)).toEqual([...tiles].sort((a, b) => a - b));
          expect(breaks(order, axis)).toBe(0);
        });
      }
    }
  }

  it('orders the horizontal row as the prototype did', () => {
    expect(glyphs(hotbarOrder(set('stub', 'L'), 'horizontal'))).toBe('╵╶╴╷└┘┌┐');
    expect(glyphs(hotbarOrder(set('stub', 'T'), 'horizontal'))).toBe('╵╶╴╷├┴┬┤');
    expect(glyphs(hotbarOrder(set('L', 'T'), 'horizontal'))).toBe('└┘┌┐├┴┬┤');
    expect(glyphs(hotbarOrder(set('empty', 'cross', 'straight', 'L'), 'horizontal'))).toBe(' │└┼─┘┌┐');
  });

  it('keeps colours grouped as tightly as the arm rule allows', () => {
    expect(classChanges(hotbarOrder(set('stub', 'L'), 'horizontal'))).toBe(1);
    expect(classChanges(hotbarOrder(set('stub', 'L'), 'vertical'))).toBe(1);
    expect(classChanges(hotbarOrder(set('L', 'T'), 'horizontal'))).toBe(1);
  });

  it('gives each axis its own order', () => {
    const tiles = set('stub', 'L');
    expect(hotbarOrder(tiles, 'vertical')).not.toEqual(hotbarOrder(tiles, 'horizontal'));
  });

  it('still orders a set with no connecting chain, and does not wrap the ends', () => {
    // Both tiles have an east arm and no west arm, so no order connects them.
    const order = hotbarOrder([2, 3], 'horizontal');
    expect([...order].sort()).toEqual([2, 3]);
    expect(breaks(order, 'horizontal')).toBe(1);
  });

  it('does not depend on the input order', () => {
    const tiles = set('stub', 'L');
    expect(hotbarOrder([...tiles].reverse(), 'vertical')).toEqual(hotbarOrder(tiles, 'vertical'));
  });
});
