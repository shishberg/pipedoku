import { describe, expect, it } from 'vitest';
import { initialBoard, wallIndex, modelOf, type Walls } from '../engine/board';
import { generate, type Puzzle } from '../engine/generator';
import { createRng } from '../engine/rng';
import { TIER_IDS } from '../engine/tiers';
import { createGame } from './game';
import { codeFromHash, decodeShare, encodeShare, formatShareDate, shareUrl, type ShareOrigin } from './share';
import { solve } from './testing';

const origin: ShareOrigin = { tier: 'hard', date: '2026-11-21' };
const puzzle = generate('hard', 'share-seed');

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
    expect(decoded).toEqual({ puzzle, walls: null, origin });
  });

  it('round-trips a puzzle with the player walls', () => {
    const walls = playedWalls(puzzle);
    expect(walls).not.toEqual(initialBoard(puzzle));
    expect(decodeShare(encodeShare({ puzzle, walls, origin }))).toEqual({ puzzle, walls, origin });
  });

  it('round-trips a solved board', () => {
    const game = createGame(puzzle);
    solve(game);
    expect(game.solved).toBe(true);
    expect(decodeShare(encodeShare({ puzzle, walls: game.board, origin }))?.walls).toEqual(game.board);
  });

  it.each(TIER_IDS)('round-trips a %s puzzle, starting and with walls', (tier) => {
    const p = generate(tier, `share-${tier}`);
    const o: ShareOrigin = { tier, date: '2027-02-28' };
    expect(decodeShare(encodeShare({ puzzle: p, origin: o }))).toEqual({ puzzle: p, walls: null, origin: o });
    const walls = playedWalls(p);
    expect(decodeShare(encodeShare({ puzzle: p, walls, origin: o }))).toEqual({ puzzle: p, walls, origin: o });
  }, 30_000);

  it('fills the solution from the solver and takes the tier from the origin', () => {
    const decoded = decodeShare(encodeShare({ puzzle: { ...puzzle, tier: 'easy', solution: [] }, origin }))!;
    expect(decoded.puzzle.solution).toEqual(puzzle.solution);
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
    const other = generate('hard', 'share-seed-2');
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
      expect(decoded?.puzzle).toEqual(puzzle);
      expect(decoded?.origin.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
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

  it.each([3, 13, 0, 255])('a size of %i', (size) => {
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

  it('a given that is not in the tile set', () => {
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

  it('walls that are incompatible with the givens', () => {
    const walls = playedWalls(puzzle).slice();
    const m = modelOf(puzzle);
    const given = puzzle.givens.findIndex((g) => g !== null);
    const i = wallIndex(m, given, 1);
    walls[i] = walls[i] === 'pipe' ? 'none' : 'pipe';
    expect(decodeShare(encodeShare({ puzzle, walls, origin }))).toBeNull();
  });

  it('a wall byte that is not five valid digits', () => {
    expect(decodeShare(withByte(state, bytesOf(state).length - 1, () => 250))).toBeNull();
  });

  it('a code whose padding digits are not zero', () => {
    // 9x9 has 162 wall digits in 33 bytes, so the last byte ends with three padding digits.
    const p = generate('medium', 'share-padding');
    const code = encodeShare({ puzzle: p, walls: initialBoard(p), origin: { tier: 'medium', date: '2026-11-21' } });
    expect(decodeShare(code)).not.toBeNull();
    expect(decodeShare(withByte(code, bytesOf(code).length - 1, (b) => b + 1))).toBeNull();
  });

  it('a puzzle with more than one solution', () => {
    const open: Puzzle = { ...puzzle, givens: puzzle.givens.map(() => null) };
    expect(decodeShare(encodeShare({ puzzle: open, origin }))).toBeNull();
  });

  it('a puzzle with no solution', () => {
    const contradiction: Puzzle = { ...puzzle, givens: puzzle.givens.map((g, i) => (i < 2 ? puzzle.tiles[0]! : g === puzzle.tiles[0] ? null : g)) };
    expect(decodeShare(encodeShare({ puzzle: contradiction, origin }))).toBeNull();
  });

  it('a near-empty large board, quickly, however the search would go', () => {
    const tiles = [1, 2, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
    const big: Puzzle = { tier: 'hard', size: 12, tiles, givens: new Array(144).fill(null), solution: [] };
    const start = performance.now();
    expect(decodeShare(encodeShare({ puzzle: big, origin }))).toBeNull();
    expect(performance.now() - start).toBeLessThan(500);
    // One given only, so propagation does little.
    expect(decodeShare(encodeShare({ puzzle: { ...big, givens: big.givens.map((g, i) => (i === 0 ? 1 : g)) }, origin }))).toBeNull();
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
      // A corrupted code may stand for another valid puzzle, but then it must re-encode to itself.
      if (decoded !== null) expect(encodeShare(decoded)).toBe(changed);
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
    expect(shareUrl('abc', { origin: 'https://shishberg.click', pathname: '/pipedoku/' })).toBe('https://shishberg.click/pipedoku/#abc');
  });

  it('reads the code back out of a location hash', () => {
    expect(codeFromHash('#abc')).toBe('abc');
    expect(codeFromHash('')).toBe('');
    expect(codeFromHash('#')).toBe('');
  });
});
