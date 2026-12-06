import { describe, expect, it } from 'vitest';
import { diagonalPairs, echo, translationMatches } from './echo';

describe('translationMatches', () => {
  it('counts the cells equal to the cell (dr, dc) away, wrapping around the edges', () => {
    // 3x3 grid; shifting one column right wraps the last column to the first.
    const grid = [1, 1, 2, 3, 3, 4, 5, 5, 6];
    expect(translationMatches(grid, 3, 0, 1)).toBe(3);
    expect(translationMatches(grid, 3, 0, 2)).toBe(3);
    expect(translationMatches(grid, 3, 1, 0)).toBe(0);
  });

  it('treats a negative offset as the same offset wrapped around', () => {
    const grid = [0, 0, 1, 1, 0, 2, 1, 3, 4, 4, 5, 5, 4, 6, 5, 7];
    expect(translationMatches(grid, 4, -1, -1)).toBe(translationMatches(grid, 4, 3, 3));
    expect(translationMatches(grid, 4, 0, -1)).toBe(translationMatches(grid, 4, 0, 3));
    expect(translationMatches(grid, 4, -5, 6)).toBe(translationMatches(grid, 4, 3, 2));
    expect(translationMatches(new Array<number>(16).fill(7), 4, -1, -1)).toBe(16);
  });
});

describe('echo', () => {
  it('is the cell count for a grid that repeats under a translation', () => {
    const rows = [0, 1, 2, 3];
    const grid = Array.from({ length: 16 }, (_, i) => rows[((i % 4) + Math.floor(i / 4)) % 4]!);
    expect(echo(grid, 4)).toBe(16);
  });

  it('is the best match over all non-zero translations', () => {
    // Rows 0 and 2 are equal and rows 1 and 3 are equal, so only (2, 0) matches every cell.
    const grid = [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7];
    expect(echo(grid, 4)).toBe(16);
    expect(translationMatches(grid, 4, 1, 0)).toBe(0);
  });

  it('ignores the zero translation, which matches every cell', () => {
    const distinct = Array.from({ length: 16 }, (_, i) => i);
    expect(echo(distinct, 4)).toBe(0);
  });
});

describe('diagonalPairs', () => {
  it('adds the matches at (1, 1) and (1, size - 1)', () => {
    const constant = new Array<number>(16).fill(7);
    expect(diagonalPairs(constant, 4)).toBe(32);
    const distinct = Array.from({ length: 16 }, (_, i) => i);
    expect(diagonalPairs(distinct, 4)).toBe(0);
  });

  it('counts a repeat along one diagonal direction only once per cell', () => {
    // Each cell equals the cell one down and one right: (c - r) mod 4 decides the tile.
    const grid = Array.from({ length: 16 }, (_, i) => (((i % 4) - Math.floor(i / 4)) % 4 + 4) % 4);
    expect(diagonalPairs(grid, 4)).toBe(16);
  });
});
