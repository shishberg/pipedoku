import { describe, expect, it } from 'vitest';
import { CELL, cellOrigin, cellTransform, wrapCopies } from './boardGeometry';

describe('cellOrigin and cellTransform', () => {
  it('place a cell by its row and column', () => {
    expect(cellOrigin(0, 4)).toEqual({ x: 0, y: 0 });
    expect(cellOrigin(6, 4)).toEqual({ x: 2 * CELL, y: CELL });
    expect(cellTransform(6, 4)).toBe('translate(200 100)');
  });
});

describe('wrapCopies', () => {
  const copiesOf = (size: number, cell: number) => wrapCopies(size).filter((c) => c.cell === cell);

  it('gives an interior cell no copy, an edge cell one and a corner cell three', () => {
    expect(copiesOf(4, 5)).toHaveLength(0);
    expect(copiesOf(4, 4)).toHaveLength(1);
    expect(copiesOf(4, 1)).toHaveLength(1);
    expect(copiesOf(4, 0)).toHaveLength(3);
    expect(wrapCopies(4)).toHaveLength(20);
  });

  it('puts each copy one board width beyond the opposite edge', () => {
    const span = 4 * CELL;
    expect(copiesOf(4, 4).map((c) => [c.x, c.y])).toEqual([[span, 0]]);
    expect(copiesOf(4, 7).map((c) => [c.x, c.y])).toEqual([[-span, 0]]);
    expect(copiesOf(4, 1).map((c) => [c.x, c.y])).toEqual([[0, span]]);
    expect(copiesOf(4, 13).map((c) => [c.x, c.y])).toEqual([[0, -span]]);
    expect(copiesOf(4, 0).map((c) => [c.x, c.y]).sort()).toEqual([[0, span], [span, 0], [span, span]].sort());
  });

  it('keys every copy uniquely', () => {
    const keys = wrapCopies(6).map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
