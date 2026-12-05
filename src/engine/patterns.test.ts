import { describe, expect, it } from 'vitest';
import { CAPS, asymmetricSolution, tileSetFor } from './generator';
import { grade } from './grader';
import { PATTERNS, orbitsOf, type Pattern, type PatternId } from './patterns';
import { givensOf } from './removal';
import { createRng } from './rng';
import { TIERS } from './tiers';
import { E, N, S, W, rotate, tileClass, tilesOfClasses, type Tile } from './tiles';

const pattern = (id: PatternId): Pattern => PATTERNS[id];

/** Builds a size x size givens array holding `solution[i]` at the listed cells. */
function givensAt(solution: readonly Tile[], cells: number[]): (Tile | null)[] {
  return solution.map((t, i) => (cells.includes(i) ? t : null));
}

/** A board of empty tiles, for patterns that look only at positions. */
const blank = (size: number): Tile[] => new Array<Tile>(size * size).fill(0);

const at = (size: number, ...rc: [number, number][]): number[] => rc.map(([r, c]) => r * size + c);

function holds(id: PatternId, size: number, solution: readonly Tile[], cells: number[]): boolean {
  return pattern(id).holds(size, solution, givensAt(solution, cells));
}

describe('pattern list', () => {
  it('is keyed by pattern id', () => {
    for (const [key, p] of Object.entries(PATTERNS)) expect(p.id).toBe(key);
  });

  it('applies class patterns only to tile sets that have the class', () => {
    const classes = (...c: Parameters<typeof tilesOfClasses>[0]) => [...new Set(tilesOfClasses(c).map(tileClass))];
    expect(pattern('colour-stub').applies(classes('stub', 'L'), 'hard')).toBe(true);
    expect(pattern('colour-stub').applies(classes('L', 'T'), 'hard')).toBe(false);
    expect(pattern('colour-violet').applies(classes('empty', 'cross', 'straight', 'L'), 'hard')).toBe(true);
    expect(pattern('colour-violet').applies(classes('empty', 'stub', 'L'), 'hard')).toBe(false);
    expect(pattern('colour-violet').applies(classes('cross', 'stub', 'L'), 'hard')).toBe(false);
    expect(pattern('no-direction').applies(classes('stub', 'L'), 'hard')).toBe(false);
    expect(pattern('no-direction').applies(classes('cross', 'L', 'T'), 'hard')).toBe(true);
    expect(pattern('rot180').applies(classes('stub', 'L'), 'hard')).toBe(true);
  });
});

describe('symmetry patterns', () => {
  const n = 4;
  const b = blank(n);
  it('rot180', () => {
    expect(holds('rot180', n, b, at(n, [0, 1], [3, 2], [1, 1], [2, 2]))).toBe(true);
    expect(holds('rot180', n, b, at(n, [0, 1], [3, 2], [1, 1]))).toBe(false);
    expect(holds('rot180', n, b, [])).toBe(true);
  });
  it('rot90', () => {
    expect(holds('rot90', n, b, at(n, [0, 0], [0, 3], [3, 3], [3, 0]))).toBe(true);
    expect(holds('rot90', n, b, at(n, [0, 0], [3, 3]))).toBe(false);
  });
  it('mirror-lr', () => {
    expect(holds('mirror-lr', n, b, at(n, [0, 0], [0, 3], [2, 1], [2, 2]))).toBe(true);
    expect(holds('mirror-lr', n, b, at(n, [0, 0], [3, 3]))).toBe(false);
  });
  it('mirror-diag', () => {
    expect(holds('mirror-diag', n, b, at(n, [0, 1], [1, 0], [2, 2]))).toBe(true);
    expect(holds('mirror-diag', n, b, at(n, [0, 1]))).toBe(false);
  });
  it('mirror-both', () => {
    expect(holds('mirror-both', n, b, at(n, [0, 0], [0, 3], [3, 0], [3, 3]))).toBe(true);
    expect(holds('mirror-both', n, b, at(n, [0, 0], [0, 3]))).toBe(false);
  });
  it('d4', () => {
    expect(holds('d4', 5, blank(5), at(5, [2, 2], [0, 0], [0, 4], [4, 0], [4, 4]))).toBe(true);
    expect(holds('d4', 5, blank(5), at(5, [0, 1], [1, 0], [0, 3], [3, 0], [4, 1], [1, 4], [4, 3], [3, 4]))).toBe(true);
    expect(holds('d4', 5, blank(5), at(5, [0, 0], [0, 4], [4, 0]))).toBe(false);
  });

  it('orbits partition the cells', () => {
    for (const id of ['rot180', 'rot90', 'mirror-lr', 'mirror-diag', 'mirror-both', 'd4']) {
      const orbits = orbitsOf(id, 5);
      expect(orbits.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => i));
    }
    expect(orbitsOf('d4', 5).map((o) => o.length).sort((a, b) => a - b)).toEqual([1, 4, 4, 4, 4, 8]);
    expect(orbitsOf('rot180', 4)).toHaveLength(8);
  });
});

describe('allowed-cell patterns', () => {
  const n = 4;
  const b = blank(n);
  it('frame', () => {
    expect(holds('frame', n, b, at(n, [0, 2], [3, 1], [2, 0], [1, 3]))).toBe(true);
    expect(holds('frame', n, b, at(n, [0, 2], [1, 1]))).toBe(false);
  });
  it('x', () => {
    expect(holds('x', n, b, at(n, [0, 0], [1, 2], [2, 2], [3, 0]))).toBe(true);
    expect(holds('x', n, b, at(n, [0, 1]))).toBe(false);
  });

  // Tiles by index: 0 stub (N), 1 L (N+E), 2 straight, 3 cross.
  const mixed: Tile[] = [N, N | E, N | S, 15, 0, E, S | W, E | W, W, N | W, 0, 15, N | S, S, E, N | E];
  const cellsOf = (cls: string): number[] => mixed.flatMap((t, i) => (tileClass(t) === cls ? [i] : []));
  it('one colour', () => {
    expect(holds('colour-stub', n, mixed, cellsOf('stub'))).toBe(true);
    expect(holds('colour-stub', n, mixed, [...cellsOf('stub'), ...cellsOf('L').slice(0, 1)])).toBe(false);
    expect(holds('colour-L', n, mixed, cellsOf('L'))).toBe(true);
    expect(holds('colour-straight', n, mixed, cellsOf('straight'))).toBe(true);
    expect(holds('colour-straight', n, mixed, cellsOf('cross'))).toBe(false);
    expect(holds('colour-T', n, [E | S | W, ...mixed.slice(1)], [0])).toBe(true);
    expect(holds('colour-T', n, mixed, [0])).toBe(false);
  });
  it('violet is empty and cross', () => {
    expect(holds('colour-violet', n, mixed, [...cellsOf('empty'), ...cellsOf('cross')])).toBe(true);
    expect(holds('colour-violet', n, mixed, [...cellsOf('empty'), ...cellsOf('stub')])).toBe(false);
  });
  it('no direction information allows empty, cross and straight', () => {
    expect(holds('no-direction', n, mixed, [...cellsOf('empty'), ...cellsOf('cross'), ...cellsOf('straight')])).toBe(true);
    expect(holds('no-direction', n, mixed, cellsOf('L'))).toBe(false);
    expect(holds('no-direction', n, mixed, cellsOf('stub'))).toBe(false);
  });
});

describe('inward and outward', () => {
  const NES = N | E | S;
  /** An n x n board holding `t` at (r, c); the other cells are empty. */
  const with1 = (n: number, r: number, c: number, t: Tile): Tile[] => blank(n).map((v, i) => (i === r * n + c ? t : v));
  const ok = (id: 'inward' | 'outward', n: number, r: number, c: number, t: Tile): boolean => holds(id, n, with1(n, r, c, t), at(n, [r, c]));

  it('inward allows the corner pointing at the centre in each quadrant', () => {
    expect(ok('inward', 9, 1, 1, E | S)).toBe(true);
    expect(ok('inward', 9, 1, 7, S | W)).toBe(true);
    expect(ok('inward', 9, 7, 7, N | W)).toBe(true);
    expect(ok('inward', 9, 7, 1, N | E)).toBe(true);
    expect(ok('inward', 9, 1, 1, S | W)).toBe(false);
    expect(ok('inward', 9, 7, 7, E | S)).toBe(false);
  });
  it('inward allows the stub and the T on an arm, pointing at the centre', () => {
    expect(ok('inward', 9, 4, 1, E)).toBe(true);
    expect(ok('inward', 9, 4, 1, NES)).toBe(true);
    expect(ok('inward', 9, 4, 1, W)).toBe(false);
    expect(ok('inward', 9, 1, 4, S)).toBe(true);
    expect(ok('inward', 9, 1, 4, rotate(NES, 1))).toBe(true);
    expect(ok('inward', 9, 4, 7, W)).toBe(true);
    expect(ok('inward', 9, 7, 4, N)).toBe(true);
    expect(ok('inward', 9, 1, 1, E)).toBe(false);
    expect(ok('inward', 9, 1, 1, NES)).toBe(false);
  });
  it('inward allows a straight along an arm, but not across it or in a quadrant', () => {
    expect(ok('inward', 9, 4, 1, E | W)).toBe(true);
    expect(ok('inward', 9, 4, 7, E | W)).toBe(true);
    expect(ok('inward', 9, 1, 4, N | S)).toBe(true);
    expect(ok('inward', 9, 7, 4, N | S)).toBe(true);
    expect(ok('inward', 9, 4, 1, N | S)).toBe(false);
    expect(ok('inward', 9, 1, 4, E | W)).toBe(false);
    expect(ok('outward', 9, 4, 1, N | S)).toBe(false);
    expect(ok('outward', 9, 1, 4, N | S)).toBe(true);
    expect(ok('inward', 8, 0, 3, E | W)).toBe(false);
    expect(ok('inward', 8, 0, 4, N | S)).toBe(true);
    expect(ok('inward', 9, 1, 1, N | S)).toBe(false);
    expect(ok('inward', 9, 7, 7, E | W)).toBe(false);
  });
  it('inward allows empty, cross and straights at the centre, and empty and cross not on an arm', () => {
    expect(ok('inward', 9, 4, 4, 0)).toBe(true);
    expect(ok('inward', 9, 4, 4, N | E | S | W)).toBe(true);
    expect(ok('inward', 9, 4, 4, N | S)).toBe(true);
    expect(ok('inward', 9, 4, 4, E | W)).toBe(true);
    expect(ok('inward', 9, 4, 4, E)).toBe(false);
    expect(ok('inward', 9, 4, 1, 0)).toBe(false);
    expect(ok('inward', 9, 4, 1, N | E | S | W)).toBe(false);
  });
  it('splits an even grid into a 2x2 centre and two-cell-wide arms', () => {
    expect(ok('inward', 8, 3, 0, E)).toBe(true);
    expect(ok('inward', 8, 4, 0, E)).toBe(true);
    expect(ok('inward', 8, 3, 0, 0)).toBe(false);
    for (const [r, c] of [[3, 3], [3, 4], [4, 3], [4, 4]] as const) {
      expect(ok('inward', 8, r, c, 0)).toBe(true);
      expect(ok('inward', 8, r, c, E | S)).toBe(false);
    }
    expect(ok('inward', 8, 2, 2, E | S)).toBe(true);
    expect(ok('inward', 8, 5, 5, N | W)).toBe(true);
  });
  it('outward turns the quadrant and arm tiles half a turn', () => {
    expect(ok('outward', 9, 1, 1, N | W)).toBe(true);
    expect(ok('outward', 9, 1, 7, N | E)).toBe(true);
    expect(ok('outward', 9, 7, 7, E | S)).toBe(true);
    expect(ok('outward', 9, 7, 1, S | W)).toBe(true);
    expect(ok('outward', 9, 1, 1, E | S)).toBe(false);
    expect(ok('outward', 9, 4, 1, W)).toBe(true);
    expect(ok('outward', 9, 4, 1, rotate(NES, 2))).toBe(true);
    expect(ok('outward', 9, 4, 1, E)).toBe(false);
    expect(ok('outward', 9, 1, 4, N)).toBe(true);
    expect(ok('outward', 9, 4, 4, 0)).toBe(true);
    expect(ok('outward', 9, 4, 4, N | E | S | W)).toBe(true);
    expect(ok('outward', 9, 1, 1, N | S)).toBe(false);
  });
  it('apply to every tile set except on easy', () => {
    expect(pattern('inward').applies([], 'medium')).toBe(true);
    expect(pattern('outward').applies(['stub'], 'expert')).toBe(true);
    expect(pattern('inward').applies([], 'easy')).toBe(false);
    expect(pattern('outward').applies(['stub'], 'easy')).toBe(false);
  });
});

describe('isolated patterns', () => {
  const n = 4;
  const b = blank(n);
  it('orthogonal', () => {
    expect(holds('isolated', n, b, at(n, [0, 0], [1, 1], [2, 2], [3, 3]))).toBe(true);
    expect(holds('isolated', n, b, at(n, [0, 0], [0, 1]))).toBe(false);
    expect(holds('isolated', n, b, at(n, [0, 0], [0, 3]))).toBe(false);
    expect(holds('isolated', n, b, at(n, [0, 1], [3, 1]))).toBe(false);
  });
  it('diagonal as well', () => {
    expect(holds('isolated-diagonal', n, b, at(n, [0, 0], [2, 2]))).toBe(true);
    expect(holds('isolated-diagonal', n, b, at(n, [0, 0], [1, 1]))).toBe(false);
    expect(holds('isolated-diagonal', n, b, at(n, [0, 0], [3, 3]))).toBe(false);
    expect(holds('isolated-diagonal', n, b, at(n, [0, 0], [0, 1]))).toBe(false);
  });
});

describe('closed outline', () => {
  const n = 3;
  const sol = (...entries: [number, number, Tile][]): Tile[] => {
    const s = blank(n);
    for (const [r, c, t] of entries) s[r * n + c] = t;
    return s;
  };
  it('accepts an empty tile alone, and a chain joined by pipes', () => {
    expect(holds('closed-outline', n, sol(), at(n, [1, 1]))).toBe(true);
    const chain = sol([0, 0, E], [0, 2, W]);
    expect(holds('closed-outline', n, chain, at(n, [0, 0], [0, 2]))).toBe(true);
  });
  it('accepts a cross passing through in both axes', () => {
    const s = sol([1, 1, 15], [1, 0, E], [1, 2, W], [0, 1, S], [2, 1, N]);
    expect(holds('closed-outline', n, s, at(n, [1, 1], [1, 0], [1, 2], [0, 1], [2, 1]))).toBe(true);
    // Without the cross the arms still reach each other along the row and column.
    expect(holds('closed-outline', n, s, at(n, [1, 0], [1, 2], [0, 1], [2, 1]))).toBe(true);
  });
  it('rejects an arm toward the board edge', () => {
    expect(holds('closed-outline', n, sol([0, 0, E]), at(n, [0, 0]))).toBe(false);
  });
  it('rejects consecutive givens with no pipe between them', () => {
    expect(holds('closed-outline', n, sol(), at(n, [0, 0], [0, 2]))).toBe(false);
  });
  it('does not wrap', () => {
    // Both arms point across the wrap, but the outline rule treats the edge as an edge.
    const wrapped = sol([0, 0, W], [0, 2, E]);
    expect(holds('closed-outline', n, wrapped, at(n, [0, 0], [0, 2]))).toBe(false);
  });
  it('rejects a pass-through given with an arm that leads nowhere', () => {
    const s = sol([0, 0, E], [0, 1, E | W | S], [0, 2, W]);
    expect(holds('closed-outline', n, s, at(n, [0, 0], [0, 1], [0, 2]))).toBe(false);
  });
});

describe('whole pipes', () => {
  const n = 3;
  const sol = (...entries: [number, number, Tile][]): Tile[] => {
    const s = blank(n);
    for (const [r, c, t] of entries) s[r * n + c] = t;
    return s;
  };
  it('accepts complete networks, including across the wrap', () => {
    const s = sol([0, 0, E], [0, 1, W], [1, 0, W], [1, 2, E]);
    expect(holds('whole-pipes', n, s, at(n, [0, 0], [0, 1]))).toBe(true);
    expect(holds('whole-pipes', n, s, at(n, [1, 0], [1, 2]))).toBe(true);
    expect(holds('whole-pipes', n, s, at(n, [2, 2]))).toBe(true);
  });
  it('rejects a given whose pipe leads to a non-given', () => {
    const s = sol([0, 0, E], [0, 1, W]);
    expect(holds('whole-pipes', n, s, at(n, [0, 0]))).toBe(false);
  });
});

describe('every pattern', () => {
  // Runs each pattern directly, so the ones the generator rarely reaches are checked too. A result may be over the cap.
  it.each(Object.keys(PATTERNS) as PatternId[])('%s: any set it returns follows the rule and is solved by the grader', (id) => {
    const p = PATTERNS[id];
    let found = 0;
    for (const tier of ['medium', 'hard'] as const) {
      const spec = TIERS[tier];
      const { size, rules, minGivens } = spec;
      for (let k = 0; k < 12; k++) {
        const rng = createRng(`pattern:${id}:${tier}:${k}`);
        const tiles = tileSetFor(spec, rng);
        const solution = asymmetricSolution(size, tiles, rng);
        if (!p.applies([...new Set(tiles.map(tileClass))], tier)) continue;
        const cells = p.run({ size, tiles, rules, minGivens, cap: CAPS[tier] + p.capBonus, rng, solution });
        if (cells === null) continue;
        found++;
        const givens = givensOf(solution, cells);
        expect(p.holds(size, solution, givens), `${tier} ${k}`).toBe(true);
        expect(grade({ size, tiles, givens }, rules).solved, `${tier} ${k}`).toBe(true);
        expect(cells.length).toBeGreaterThanOrEqual(minGivens);
      }
    }
    expect(found).toBeGreaterThan(0);
  }, 120_000);
});
