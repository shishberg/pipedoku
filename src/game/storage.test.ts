import { describe, expect, it } from 'vitest';
import { generate } from '../engine/generator';
import { initialBoard, type Walls } from '../engine/board';
import { TIER_IDS } from '../engine/tiers';
import { rotations, tileClass } from '../engine/tiles';
import { createStore, type Saved, type SavedShared } from './storage';
import { encodeShare } from './share';
import { memoryBackend, throwingBackend } from './testing';
import { STUB_WALLS, stubPuzzle, wallsOf } from './formatFixtures';

const puzzle = generate('easy', 'storage-seed');
const progress = (): Saved => {
  const walls = [...initialBoard(puzzle)];
  const free = walls.findIndex((w) => w === 'ghost');
  walls[free] = 'pipe';
  return { puzzle, walls, solved: false };
};
const KEY = 'pipedoku:v1:2026-11-16:easy';

describe('store', () => {
  it('round-trips a saved game under a per-date, per-tier key', () => {
    const backend = memoryBackend();
    const store = createStore(backend);
    const saved = progress();
    store.save('2026-11-16', 'easy', saved);
    expect([...backend.data.keys()]).toEqual([KEY]);
    expect(store.load('2026-11-16', 'easy')).toEqual(saved);
    expect(store.load('2026-11-16', 'hard')).toBeNull();
    expect(store.load('2026-11-17', 'easy')).toBeNull();
  });

  it.each([
    ['unparseable JSON', '{nope'],
    ['a non-object', '42'],
    ['a missing solved flag', JSON.stringify({ puzzle, walls: progress().walls })],
    ['a puzzle of another tier', JSON.stringify({ ...progress(), puzzle: { ...puzzle, tier: 'hard' } })],
    ['an unknown wall state', JSON.stringify({ ...progress(), walls: progress().walls.map(() => 'x') })],
    ['the per-cell format of older versions', JSON.stringify({ puzzle, board: puzzle.givens.map(() => ({ kind: 'arms', arms: ['ghost', 'ghost', 'ghost', 'ghost'] })), solved: true })],
  ])('discards %s', (_, raw) => {
    const store = createStore(memoryBackend({ [KEY]: raw }));
    expect(store.load('2026-11-16', 'easy')).toBeNull();
  });

  describe('discards a puzzle that is not valid on its own terms', () => {
    const swapped = puzzle.solution.slice();
    // Swapping two cells of a row keeps the row a permutation but breaks the arm matches.
    [swapped[0], swapped[1]] = [swapped[1]!, swapped[0]!];
    const duplicated = puzzle.solution.slice();
    duplicated[1] = duplicated[0]!;
    const changedGiven = puzzle.givens.slice();
    const givenAt = changedGiven.findIndex((g) => g !== null);
    changedGiven[givenAt] = puzzle.tiles.find((t) => t !== puzzle.solution[givenAt])!;
    const withTiles = (tiles: number[]) => ({ ...puzzle, tiles });
    // Sorted and the right length, but one rotation of a tile is swapped for a tile of another class.
    const notClosed = (tiles: number[]): number[] => {
      const classOf = (t: number) => tileClass(t);
      const drop = tiles.find((t) => rotations(t).length > 1)!;
      const other = [...Array(16).keys()].find((t) => !tiles.includes(t) && classOf(t) !== classOf(drop))!;
      return [...tiles.filter((t) => t !== drop), other].sort((a, b) => a - b);
    };
    it.each<[string, unknown]>([
      ['a size below the range', { ...puzzle, size: 3, tiles: [3, 6, 9], givens: new Array(9).fill(null), solution: new Array(9).fill(3) }],
      ['a size above the range', { ...puzzle, size: 13 }],
      ['a fractional size', { ...puzzle, size: 8.5 }],
      ['a tile set shorter than the size', withTiles(puzzle.tiles.slice(1))],
      ['a tile set longer than the size', withTiles([...puzzle.tiles, 15])],
      ['a tile set that is not closed under rotation', withTiles(notClosed(puzzle.tiles))],
      ['a tile set that is not sorted', withTiles([...puzzle.tiles].reverse())],
      ['a tile set with a repeated tile', withTiles([puzzle.tiles[0]!, ...puzzle.tiles.slice(0, -1)])],
      ['a given that differs from the solution', { ...puzzle, givens: changedGiven }],
      ['a solution with a duplicate in a row', { ...puzzle, solution: duplicated }],
      ['a solution whose arms do not match across a wall', { ...puzzle, solution: swapped }],
      ['a solution of the wrong length', { ...puzzle, solution: puzzle.solution.slice(1) }],
      ['an empty solution', { ...puzzle, solution: [] }],
    ])('%s', (_, p) => {
      const raw = JSON.stringify({ puzzle: p, walls: initialBoard(puzzle), solved: false });
      expect(createStore(memoryBackend({ [KEY]: raw })).load('2026-11-16', 'easy')).toBeNull();
    });
  });

  it.each(TIER_IDS)('loads a saved %s puzzle', (tier) => {
    const p = generate(tier, `storage-${tier}`);
    const saved: Saved = { puzzle: p, walls: initialBoard(p), solved: false };
    const store = createStore(memoryBackend());
    store.save('2026-11-16', tier, saved);
    expect(store.load('2026-11-16', tier)).toEqual(saved);
  }, 30_000);

  it('discards walls that do not fit the puzzle', () => {
    const short: Walls = progress().walls.slice(1);
    const store = createStore(memoryBackend({ [KEY]: JSON.stringify({ ...progress(), walls: short }) }));
    expect(store.load('2026-11-16', 'easy')).toBeNull();
  });

  it('discards walls that disagree with the puzzle givens', () => {
    const walls = [...progress().walls];
    const fixed = initialBoard(puzzle).findIndex((w, i) => w !== 'ghost' && i >= 0);
    walls[fixed] = walls[fixed] === 'pipe' ? 'none' : 'pipe';
    const store = createStore(memoryBackend({ [KEY]: JSON.stringify({ ...progress(), walls }) }));
    expect(store.load('2026-11-16', 'easy')).toBeNull();
  });

  it('runs without saving when storage throws', () => {
    const store = createStore(throwingBackend());
    expect(() => store.save('2026-11-16', 'easy', progress())).not.toThrow();
    expect(store.load('2026-11-16', 'easy')).toBeNull();
    expect(() => store.prune('2026-11-16')).not.toThrow();
    expect(() => store.setLastTier('hard')).not.toThrow();
    expect(store.lastTier()).toBeNull();
  });

  it('runs without saving when there is no storage at all', () => {
    const store = createStore(null);
    store.save('2026-11-16', 'easy', progress());
    expect(store.load('2026-11-16', 'easy')).toBeNull();
  });

  it('prunes games from other dates and keeps today and unrelated keys', () => {
    const backend = memoryBackend({ other: '1' });
    const store = createStore(backend);
    store.save('2026-11-15', 'easy', progress());
    store.save('2026-11-15', 'hard', progress());
    store.save('2026-11-16', 'easy', progress());
    store.setLastTier('hard');
    store.prune('2026-11-16');
    expect([...backend.data.keys()].sort()).toEqual(['other', KEY, 'pipedoku:v1:tier'].sort());
  });

  it('remembers Expert as the last tier', () => {
    const store = createStore(memoryBackend());
    store.setLastTier('expert');
    expect(store.lastTier()).toBe('expert');
  });

  describe('puzzles saved under an earlier tier spec', () => {
    // A 9x9 puzzle saved as Medium and a 10x10 one saved as Hard, as before the tiers moved up one step.
    it.each([
      ['a 9x9 Medium', 'medium', 'hard', 9],
      ['a 10x10 Hard', 'hard', 'expert', 10],
    ] as const)('keeps %s puzzle for its date', (_, saveTier, from, size) => {
      const p = { ...generate(from, `storage-old-${from}`), tier: saveTier };
      expect(p.size).toBe(size);
      const raw = JSON.stringify({ puzzle: p, walls: initialBoard(p), solved: true });
      const loaded = createStore(memoryBackend({ [`pipedoku:v1:2026-11-16:${saveTier}`]: raw })).load('2026-11-16', saveTier);
      expect(loaded).toMatchObject({ solved: true, puzzle: { tier: saveTier, size } });
    });
  });

  it('remembers the last tier and ignores a bad value', () => {
    const backend = memoryBackend();
    const store = createStore(backend);
    expect(store.lastTier()).toBeNull();
    store.setLastTier('hard');
    expect(store.lastTier()).toBe('hard');
    backend.setItem('pipedoku:v1:tier', 'nonsense');
    expect(store.lastTier()).toBeNull();
  });

  describe('shared slot', () => {
    const origin = { tier: 'easy' as const, date: '2026-11-10' };
    const shared = (): SavedShared => ({ puzzle, origin, walls: progress().walls, solved: false });
    const SHARED_KEY = 'pipedoku:v1:shared';

    it('round-trips one shared game under its own key, saving the start code with the walls', () => {
      const backend = memoryBackend();
      const store = createStore(backend);
      store.saveShared(shared());
      expect([...backend.data.keys()]).toEqual([SHARED_KEY]);
      expect(JSON.parse(backend.getItem(SHARED_KEY)!)).toEqual({ code: encodeShare({ puzzle, origin }), walls: progress().walls, solved: false });
      expect(store.loadSharedFor(encodeShare({ puzzle, origin }), puzzle)).toEqual({ walls: progress().walls, solved: false });
    });

    it('replaces the slot when another puzzle is saved', () => {
      const backend = memoryBackend();
      const store = createStore(backend);
      store.saveShared(shared());
      const other = generate('easy', 'storage-other');
      store.saveShared({ puzzle: other, origin, walls: initialBoard(other), solved: true });
      expect(backend.data.size).toBe(1);
      expect(store.loadSharedFor(encodeShare({ puzzle: other, origin }), other)?.solved).toBe(true);
      expect(store.loadSharedFor(encodeShare({ puzzle, origin }), puzzle)).toBeNull();
    });

    it.each([
      ['unparseable JSON', '{nope'],
      ['a non-object', '42'],
      ['a missing solved flag', JSON.stringify({ code: encodeShare({ puzzle, origin }), walls: progress().walls })],
      ['unknown wall states', JSON.stringify({ code: encodeShare({ puzzle, origin }), walls: progress().walls.map(() => 'x'), solved: false })],
    ])('loadSharedFor discards %s', (_, raw) => {
      expect(createStore(memoryBackend({ [SHARED_KEY]: raw })).loadSharedFor(encodeShare({ puzzle, origin }), puzzle)).toBeNull();
    });

    it('loadSharedFor returns the progress only for the same start code, without decoding the slot again', () => {
      const store = createStore(memoryBackend());
      store.saveShared(shared());
      const code = encodeShare({ puzzle, origin });
      expect(store.loadSharedFor(code, puzzle)).toEqual({ walls: progress().walls, solved: false });
      const other = generate('easy', 'storage-other');
      expect(store.loadSharedFor(encodeShare({ puzzle: other, origin }), other)).toBeNull();
      expect(store.loadSharedFor(encodeShare({ puzzle, origin: { ...origin, date: '2026-11-11' } }), puzzle)).toBeNull();
      expect(createStore(memoryBackend()).loadSharedFor(code, puzzle)).toBeNull();
    });

    it('loadSharedFor discards walls that do not fit the puzzle', () => {
      const code = encodeShare({ puzzle, origin });
      const raw = JSON.stringify({ code, walls: progress().walls.slice(1), solved: false });
      expect(createStore(memoryBackend({ [SHARED_KEY]: raw })).loadSharedFor(code, puzzle)).toBeNull();
    });

    it('is kept by prune, and is not a daily game or the last tier', () => {
      const backend = memoryBackend();
      const store = createStore(backend);
      store.saveShared(shared());
      store.save('2026-11-15', 'easy', progress());
      store.prune('2026-11-16');
      expect([...backend.data.keys()]).toEqual([SHARED_KEY]);
      expect(store.lastTier()).toBeNull();
      expect(store.load('2026-11-16', 'easy')).toBeNull();
    });

    it('runs without saving when storage throws', () => {
      const store = createStore(throwingBackend());
      expect(() => store.saveShared(shared())).not.toThrow();
      expect(store.loadSharedFor(encodeShare({ puzzle, origin }), puzzle)).toBeNull();
    });
  });
});

describe('stored format', () => {
  const DAILY_KEY = 'pipedoku:v1:2026-11-16:easy';
  const DAILY_JSON = '{"puzzle":{"tier":"easy","size":4,"tiles":[1,2,4,8],"givens":[1,null,null,null,null,8,null,null,null,null,1,null,null,null,null,null],"solution":[1,2,8,4,2,8,4,1,8,4,1,2,4,1,2,8]},"walls":["none","none","pipe","none","none","ghost","none","ghost","pipe","ghost","none","none","ghost","pipe","none","ghost","ghost","ghost","none","ghost","none","none","ghost","ghost","ghost","pipe","ghost","ghost","ghost","ghost","ghost","ghost"],"solved":false}';
  const SHARED_JSON = '{"code":"AQQBFgBRKiEEAwA","walls":["none","none","pipe","none","none","ghost","none","ghost","pipe","ghost","none","none","ghost","pipe","none","ghost","ghost","ghost","none","ghost","none","none","ghost","ghost","ghost","pipe","ghost","ghost","ghost","ghost","ghost","ghost"],"solved":true}';
  const walls = wallsOf(STUB_WALLS);
  const origin = { tier: 'easy' as const, date: '2026-11-21' };

  it('writes a daily game under its key as this JSON', () => {
    const backend = memoryBackend();
    createStore(backend).save('2026-11-16', 'easy', { puzzle: stubPuzzle, walls, solved: false });
    expect(Object.fromEntries(backend.data)).toEqual({ [DAILY_KEY]: DAILY_JSON });
  });

  it('loads a daily game from this JSON', () => {
    const store = createStore(memoryBackend({ [DAILY_KEY]: DAILY_JSON }));
    expect(store.load('2026-11-16', 'easy')).toEqual({ puzzle: stubPuzzle, walls, solved: false });
  });

  it('writes the shared slot under its key as this JSON', () => {
    const backend = memoryBackend();
    createStore(backend).saveShared({ puzzle: stubPuzzle, origin, walls, solved: true });
    expect(Object.fromEntries(backend.data)).toEqual({ 'pipedoku:v1:shared': SHARED_JSON });
  });

  it('loads shared progress from this JSON for the code in it', () => {
    const store = createStore(memoryBackend({ 'pipedoku:v1:shared': SHARED_JSON }));
    expect(store.loadSharedFor('AQQBFgBRKiEEAwA', stubPuzzle)).toEqual({ walls, solved: true });
  });

  it('writes and reads the last tier as the bare tier name under its key', () => {
    const backend = memoryBackend();
    createStore(backend).setLastTier('medium');
    expect(Object.fromEntries(backend.data)).toEqual({ 'pipedoku:v1:tier': 'medium' });
    expect(createStore(memoryBackend({ 'pipedoku:v1:tier': 'expert' })).lastTier()).toBe('expert');
  });
});
