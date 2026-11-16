import { describe, expect, it } from 'vitest';
import { E, N, S, W, rotate, tileClass, tilesOfClasses, rotations, type TileClass } from './tiles';
import { TIERS, TIER_IDS } from './tiers';

describe('tiles', () => {
  it('rotates clockwise: N to E to S to W', () => {
    expect(rotate(N)).toBe(E);
    expect(rotate(E)).toBe(S);
    expect(rotate(S)).toBe(W);
    expect(rotate(W)).toBe(N);
    expect(rotate(N | E, 2)).toBe(S | W);
    expect(rotate(15)).toBe(15);
  });

  it('classifies all 16 tiles into the documented class sizes', () => {
    const counts: Record<TileClass, number> = { empty: 0, cross: 0, stub: 0, straight: 0, L: 0, T: 0 };
    for (let t = 0; t < 16; t++) counts[tileClass(t)]++;
    expect(counts).toEqual({ empty: 1, cross: 1, stub: 4, straight: 2, L: 4, T: 4 });
  });

  it('tilesOfClasses returns a sorted union', () => {
    expect(tilesOfClasses(['L'])).toEqual([3, 6, 9, 12]);
    const lt = tilesOfClasses(['T', 'L']);
    expect(lt).toEqual([...lt].sort((a, b) => a - b));
    expect(lt).toHaveLength(8);
  });

  it('rotations lists every distinct rotation', () => {
    expect(new Set(rotations(N | E)).size).toBe(4);
    expect(new Set(rotations(N | S)).size).toBe(2);
    expect(rotations(0)).toEqual([0]);
  });

  it('every tier tile set is closed under rotation', () => {
    for (const id of TIER_IDS) {
      const set = new Set(tilesOfClasses(TIERS[id].classes));
      for (const t of set) for (const r of rotations(t)) expect(set.has(r)).toBe(true);
    }
  });

  it('every tier set has as many tiles as the grid has columns', () => {
    for (const id of TIER_IDS) expect(tilesOfClasses(TIERS[id].classes)).toHaveLength(TIERS[id].size);
  });
});
