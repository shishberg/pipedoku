import { describe, expect, it } from 'vitest';
import { initialBoard, wallIndex, type Walls } from '../engine/board';
import type { Puzzle } from '../engine/puzzle';
import { fixturePuzzle, solve, withoutSolution } from './testing';
import { createRng } from '../engine/rng';
import { tilesOfClasses } from '../engine/tiles';
import { TIER_IDS, type TierId } from '../engine/tiers';
import { createGame } from './game';
import { codeFromHash, decodeShare, encodeShare, formatShareDate, shareUrl, type ShareOrigin } from './share';
import { STUB_WALLS, stubPuzzle, wallsOf } from './formatFixtures';

const origin: ShareOrigin = { tier: 'hard', date: '2026-11-21' };
const puzzle = fixturePuzzle('hard', 'share-seed');

const bytesOf = (code: string): number[] => [...Buffer.from(code, 'base64url')];
const codeOf = (bytes: number[]): string => Buffer.from(bytes).toString('base64url');
const withByte = (code: string, i: number, f: (b: number) => number): string => {
  const bytes = bytesOf(code);
  bytes[i] = f(bytes[i]!);
  return codeOf(bytes);
};

/** A board with a few of the player's walls set, away from the givens. */
function playedWalls(p: Puzzle): Walls {
  const game = createGame(p);
  const open = p.givens.flatMap((g, i) => (g === null ? [i] : [])).slice(0, 6);
  open.forEach((cell, i) => (i % 2 === 0 ? game.cycleWall(cell, 1) : game.placeTile(cell, p.tiles[i]!)));
  return game.board;
}

describe('encodeShare and decodeShare', () => {
  it('round-trips a starting puzzle', () => {
    const decoded = decodeShare(encodeShare({ puzzle, origin }))!;
    expect(decoded).toEqual({ puzzle: withoutSolution(puzzle), walls: null, origin });
  });

  it('round-trips a puzzle with the player walls', () => {
    const walls = playedWalls(puzzle);
    expect(walls).not.toEqual(initialBoard(puzzle));
    expect(decodeShare(encodeShare({ puzzle, walls, origin }))).toEqual({ puzzle: withoutSolution(puzzle), walls, origin });
  });

  it('round-trips a solved board', () => {
    const game = createGame(puzzle);
    solve(game);
    expect(game.locked).toBe(true);
    expect(decodeShare(encodeShare({ puzzle, walls: game.board, origin }))?.walls).toEqual(game.board);
  });

  it.each(TIER_IDS)('round-trips a %s puzzle, starting and with walls', (tier) => {
    const p = fixturePuzzle(tier, `share-${tier}`);
    const o: ShareOrigin = { tier, date: '2027-02-28' };
    expect(decodeShare(encodeShare({ puzzle: p, origin: o }))).toEqual({ puzzle: withoutSolution(p), walls: null, origin: o });
    const walls = playedWalls(p);
    expect(decodeShare(encodeShare({ puzzle: p, walls, origin: o }))).toEqual({ puzzle: withoutSolution(p), walls, origin: o });
  }, 30_000);

  it('leaves the solution unknown and takes the tier from the origin', () => {
    const decoded = decodeShare(encodeShare({ puzzle: { ...puzzle, tier: 'easy' }, origin }))!;
    expect(decoded.puzzle.solution).toBeUndefined();
    expect(decoded.puzzle.tier).toBe('hard');
  });

  it('keeps a 10x10 starting link short, and a link with walls not much longer than 100 characters', () => {
    const start = encodeShare({ puzzle, origin });
    const state = encodeShare({ puzzle, walls: playedWalls(puzzle), origin });
    expect(start.length).toBeLessThan(100);
    expect(state.length).toBeLessThan(120);
    expect(start).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(state).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('is deterministic and gives different puzzles different codes', () => {
    const other = fixturePuzzle('hard', 'share-seed-2');
    expect(encodeShare({ puzzle, origin })).toBe(encodeShare({ puzzle, origin }));
    expect(encodeShare({ puzzle: other, origin })).not.toBe(encodeShare({ puzzle, origin }));
  });

  it('stores dates before 2020 and keeps a link working for dates it cannot store', () => {
    const date = (d: string) => decodeShare(encodeShare({ puzzle, origin: { tier: 'hard', date: d } }))?.origin.date;
    expect(date('2019-12-31')).toBe('2019-12-31');
    expect(date('1970-01-01')).toBe('1970-01-01');
    // Out of range or unreadable dates change only the label, never the puzzle.
    for (const d of ['1969-12-31', '3000-01-01', '2026-13-01', 'today']) {
      const decoded = decodeShare(encodeShare({ puzzle, origin: { tier: 'hard', date: d } }));
      expect(decoded?.puzzle).toEqual(withoutSolution(puzzle));
      expect(decoded?.origin.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe('decodeShare accepts whatever it can draw', () => {
  const link = (p: Puzzle, walls?: Walls) => decodeShare(encodeShare({ puzzle: p, walls, origin }));
  const empty = puzzle.givens.map(() => null);

  it('a puzzle with many solutions', () => {
    expect(link({ ...puzzle, givens: empty })?.puzzle.givens).toEqual(empty);
  });

  it('a puzzle with no solution', () => {
    const contradiction: Puzzle = { ...puzzle, givens: puzzle.givens.map((g, i) => (i < 2 ? puzzle.tiles[0]! : g === puzzle.tiles[0] ? null : g)) };
    expect(link(contradiction)?.puzzle.givens).toEqual(contradiction.givens);
  });

  it('a board where every given is a cross', () => {
    const p: Puzzle = { tier: 'hard', size: 8, tiles: tilesOfClasses(['empty', 'cross', 'straight', 'L']), givens: new Array(64).fill(15) };
    expect(link(p)?.puzzle.givens).toEqual(p.givens);
  });

  it('a near-empty 12x12 board', () => {
    const tiles = [1, 2, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
    const big: Puzzle = { tier: 'hard', size: 12, tiles, givens: new Array(144).fill(null) };
    expect(link(big)).not.toBeNull();
    expect(link({ ...big, givens: big.givens.map((g, i) => (i === 0 ? 1 : g)) })).not.toBeNull();
  });

  it('a 16x16 board that uses all 16 tiles, with walls', () => {
    const tiles = Array.from({ length: 16 }, (_, i) => i);
    const givens = new Array<number | null>(256).fill(null);
    // Index 15 sits in both nibble positions, and the last cell is a given.
    [15, 14, 0, 15, 1].forEach((t, i) => (givens[i * 50] = t));
    givens[255] = 15;
    const p: Puzzle = { tier: 'nightmare', size: 16, tiles, givens };
    const o: ShareOrigin = { tier: 'nightmare', date: '2026-12-06' };
    expect(decodeShare(encodeShare({ puzzle: p, origin: o }))).toEqual({ puzzle: p, walls: null, origin: o });
    const walls: Walls = initialBoard(p).map((w, i) => (w === 'ghost' ? (['ghost', 'pipe', 'none'] as const)[i % 3]! : w));
    expect(decodeShare(encodeShare({ puzzle: p, walls, origin: o }))).toEqual({ puzzle: p, walls, origin: o });
  });

  it('a link of every size from 4 to 16 whose tile set has that many tiles', () => {
    for (let size = 4; size <= 16; size++) {
      const tiles = Array.from({ length: size }, (_, i) => i);
      const p: Puzzle = { tier: 'hard', size, tiles, givens: new Array(size * size).fill(null) };
      expect(decodeShare(encodeShare({ puzzle: p, origin })), `size ${size}`).toEqual({ puzzle: p, walls: null, origin });
    }
  });

  it('walls that disagree with a wall a given fixes, taking the given\'s value', () => {
    const walls = playedWalls(puzzle).slice();
    const given = puzzle.givens.findIndex((g) => g !== null);
    const i = wallIndex(puzzle, given, 1);
    const fixed = initialBoard(puzzle)[i]!;
    walls[i] = fixed === 'pipe' ? 'none' : 'pipe';
    const decoded = link(puzzle, walls)!;
    expect(decoded.walls![i]).toBe(fixed);
    expect(decoded.walls!.filter((w, j) => j !== i)).toEqual(walls.filter((w, j) => j !== i));
  });
});

describe('decodeShare rejects', () => {
  const start = encodeShare({ puzzle, origin });
  const state = encodeShare({ puzzle, walls: playedWalls(puzzle), origin });

  it.each([
    ['an empty string', ''],
    ['a character outside the alphabet', `${start.slice(0, 5)}!${start.slice(6)}`],
    ['standard base64 characters', start.replace(/[-_]/, '+') + '+'],
    ['padding', `${start}=`],
    ['whitespace', ` ${start}`],
    ['a truncated code', start.slice(0, -2)],
    ['a code with a byte too many', `${start}AA`],
    ['a code too short for the header', 'AQo'],
    ['a length no bytes encode to', 'A'.repeat(33)],
  ])('%s', (_, code) => {
    expect(decodeShare(code)).toBeNull();
  });

  it('an unknown version', () => {
    expect(decodeShare(withByte(start, 0, () => 2))).toBeNull();
    expect(decodeShare(withByte(start, 0, () => 0))).toBeNull();
  });

  it.each([3, 17, 0, 255])('a size of %i', (size) => {
    expect(decodeShare(withByte(start, 1, () => size))).toBeNull();
  });

  it('a tile count that is not the size', () => {
    const bytes = bytesOf(start);
    const mask = (bytes[2]! << 8) | bytes[3]!;
    const extra = [...Array(16).keys()].find((t) => !(mask & (1 << t)))!;
    const added = mask | (1 << extra);
    expect(decodeShare(codeOf([bytes[0]!, bytes[1]!, added >> 8, added & 255, ...bytes.slice(4)]))).toBeNull();
    const removed = mask & (mask - 1);
    expect(decodeShare(codeOf([bytes[0]!, bytes[1]!, removed >> 8, removed & 255, ...bytes.slice(4)]))).toBeNull();
  });

  it('an unknown origin tier', () => {
    expect(decodeShare(withByte(start, 4, (b) => (b & 0x80) | 9))).toBeNull();
  });

  it('a given index past the end of the tile set, which names no tile', () => {
    const bytes = bytesOf(start);
    const index = 7 + Math.ceil(100 / 8);
    bytes[index] = (puzzle.size << 4) | (bytes[index]! & 15);
    expect(decodeShare(codeOf(bytes))).toBeNull();
  });

  it('neighbouring givens that disagree on their shared wall', () => {
    const givens = puzzle.givens.slice();
    // Cell 0 has an east arm and cell 1 has no west arm.
    const east = puzzle.tiles.find((t) => (t & 2) !== 0)!;
    const noWest = puzzle.tiles.find((t) => (t & 8) === 0)!;
    const bad: Puzzle = { ...puzzle, givens: givens.map((g, i) => (i === 0 ? east : i === 1 ? noWest : g)) };
    expect(decodeShare(encodeShare({ puzzle: bad, origin }))).toBeNull();
  });

  it('a wall byte that is not five valid digits', () => {
    expect(decodeShare(withByte(state, bytesOf(state).length - 1, () => 250))).toBeNull();
  });

  it('a code whose padding digits are not zero', () => {
    // 9x9 has 162 wall digits in 33 bytes, so the last byte ends with three padding digits.
    const p = fixturePuzzle('medium', 'share-padding');
    const code = encodeShare({ puzzle: p, walls: initialBoard(p), origin: { tier: 'medium', date: '2026-11-21' } });
    expect(decodeShare(code)).not.toBeNull();
    expect(decodeShare(withByte(code, bytesOf(code).length - 1, (b) => b + 1))).toBeNull();
  });

  it('random garbage', () => {
    const rng = createRng('share-garbage');
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_+/= !';
    for (let n = 0; n < 300; n++) {
      const code = Array.from({ length: rng.int(150) }, () => alphabet[rng.int(alphabet.length)]).join('');
      expect(decodeShare(code)).toBeNull();
    }
  });

  it('random single-byte corruption of a valid code', () => {
    const rng = createRng('share-corrupt');
    for (let n = 0; n < 100; n++) {
      const i = rng.int(bytesOf(state).length);
      const changed = withByte(state, i, (b) => (b + 1 + rng.int(255)) & 255);
      const decoded = decodeShare(changed);
      // A corrupted code may stand for another puzzle. Its walls may be changed where a given fixes them, so it re-encodes to a code that decodes to the same thing.
      if (decoded !== null) expect(decodeShare(encodeShare(decoded))).toEqual(decoded);
    }
  });
});

describe('formatShareDate', () => {
  it('writes day, short month and year', () => {
    expect(formatShareDate('2026-11-21')).toBe('21 Nov 2026');
    expect(formatShareDate('2027-01-05')).toBe('5 Jan 2027');
  });
});

describe('shareUrl and codeFromHash', () => {
  it('puts the code in the hash of the page address', () => {
    expect(shareUrl('abc', { origin: 'https://example.com', pathname: '/pipedoku/' })).toBe('https://example.com/pipedoku/#abc');
  });

  it('reads the code back out of a location hash', () => {
    expect(codeFromHash('#abc')).toBe('abc');
    expect(codeFromHash('')).toBe('');
    expect(codeFromHash('#')).toBe('');
  });
});

describe('share code format', () => {
  const stub = withoutSolution(stubPuzzle);
  const sparse = (tier: TierId, size: number, tiles: number[], given: Record<number, number>): Puzzle => ({
    tier,
    size,
    tiles,
    givens: Array.from({ length: size * size }, (_, cell) => given[cell] ?? null),
  });

  // The literals were produced by the code once and checked by hand against the layout in share.ts.
  // Bytes: version, size, tile set (2), tier code plus 0x80 with walls, day number (2), given cells, given indices, walls.
  const cases: [string, Parameters<typeof encodeShare>[0], string][] = [
    ['a 4x4 starting puzzle', { puzzle: stub, origin: { tier: 'easy', date: '2026-11-21' } }, 'AQQBFgBRKiEEAwA'],
    ['a 4x4 board with walls in all three states', { puzzle: stub, walls: wallsOf(STUB_WALLS), origin: { tier: 'easy', date: '2026-11-21' } }, 'AQQBFoBRKiEEAwDpOd0G2FEA'],
    [
      'an 8x8 Medium puzzle',
      { puzzle: sparse('medium', 8, [1, 2, 3, 4, 6, 8, 9, 12], { 0: 3, 63: 12 }), origin: { tier: 'medium', date: '2026-12-05' } },
      'AQgTXgFROAEAAAAAAACAJw',
    ],
    [
      'a 9x9 Hard puzzle',
      { puzzle: sparse('hard', 9, [0, 3, 6, 7, 9, 11, 12, 13, 14], { 0: 0, 40: 7, 80: 14 }), origin: { tier: 'hard', date: '2027-02-28' } },
      'AQl6yQJRjQEAAAAAAQAAAAABA4A',
    ],
    [
      'a 10x10 Expert puzzle with tiles 0 and 15 on the first day',
      { puzzle: sparse('expert', 10, [0, 1, 2, 3, 4, 6, 8, 9, 12, 15], { 0: 0, 55: 15, 99: 3 }), origin: { tier: 'expert', date: '1970-01-01' } },
      'AQqTXwMAAAEAAAAAAIAAAAAAAAgJMA',
    ],
  ];

  it.each(cases)('encodes %s to its fixed code', (_, input, code) => {
    expect(encodeShare(input)).toBe(code);
  });

  it.each(cases)('decodes the fixed code of %s', (_, input, code) => {
    expect(decodeShare(code)).toEqual({ puzzle: input.puzzle, walls: input.walls ?? null, origin: input.origin });
  });
});
