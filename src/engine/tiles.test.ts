import { describe, expect, it } from 'vitest';
import { E, N, S, W, rotate, tileClass, tileColour, tileLabel, tilesOfClasses, rotations, type TileClass } from './tiles';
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

  it('colours empty and cross the same and every other class its own', () => {
    expect(tileColour(0)).toBe(tileColour(15));
    const colours = new Set(Array.from({ length: 16 }, (_, t) => tileColour(t)));
    expect(colours.size).toBe(5);
    for (let a = 0; a < 16; a++) {
      for (let b = 0; b < 16; b++) {
        const sameGroup = tileClass(a) === tileClass(b) || (a + b === 15 && (a === 0 || a === 15));
        expect(tileColour(a) === tileColour(b), `${a} and ${b}`).toBe(sameGroup);
      }
    }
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

  it('names a tile by its class and its arms', () => {
    expect(tileLabel(0)).toBe('empty');
    expect(tileLabel(15)).toBe('cross');
    expect(tileLabel(N)).toBe('stub, north');
    expect(tileLabel(N | S)).toBe('straight, north and south');
    expect(tileLabel(E | S)).toBe('L, east and south');
    expect(tileLabel(N | E | W)).toBe('T, north, east and west');
    expect(new Set(Array.from({ length: 16 }, (_, t) => tileLabel(t))).size).toBe(16);
  });

  it('every tier tile set is closed under rotation', () => {
    for (const id of TIER_IDS) {
      for (const classes of TIERS[id].sets) {
        const set = new Set(tilesOfClasses(classes));
        for (const t of set) for (const r of rotations(t)) expect(set.has(r)).toBe(true);
      }
    }
  });
});
