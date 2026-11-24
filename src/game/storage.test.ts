import { describe, expect, it } from 'vitest';
import { generate } from '../engine/generator';
import { initialBoard, type Walls } from '../engine/board';
import { TIERS, TIER_IDS, tierTileSets } from '../engine/tiers';
import { tilesOfClasses } from '../engine/tiles';
import { createStore, type Saved, type SavedShared } from './storage';
import { encodeShare } from './share';
import { memoryBackend, throwingBackend } from './testing';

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

  it.each([
    ['another grid size', { ...puzzle, size: 6, givens: new Array(36).fill(null), solution: new Array(36).fill(0) }],
    ['a tile set that is not one of the tier\'s', { ...puzzle, tiles: puzzle.tiles.slice(1) }],
    ['a tile set from another tier', { ...puzzle, tiles: tilesOfClasses(['straight', 'stub', 'L']) }],
    ['a reordered tile set', { ...puzzle, tiles: [...puzzle.tiles].reverse() }],
  ])('discards a puzzle with %s from the tier spec', (_, p) => {
    const raw = JSON.stringify({ puzzle: p, walls: initialBoard(puzzle), solved: false });
    expect(createStore(memoryBackend({ [KEY]: raw })).load('2026-11-16', 'easy')).toBeNull();
  });

  it.each(TIER_IDS.flatMap((tier) => tierTileSets(tier).map((tiles) => [tier, tiles] as const)))(
    'loads a saved %s puzzle with tiles %j',
    (tier, tiles) => {
      const size = TIERS[tier].size;
      const p = { tier, size, tiles, givens: new Array(size * size).fill(null), solution: new Array(size * size).fill(0) };
      const saved: Saved = { puzzle: p, walls: initialBoard(p), solved: false };
      const store = createStore(memoryBackend());
      store.save('2026-11-16', tier, saved);
      expect(store.load('2026-11-16', tier)).toEqual(saved);
    },
  );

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

  it('discards a puzzle whose neighbouring givens disagree on a shared wall', () => {
    const withGivens = (first: number) => {
      const givens = puzzle.givens.map(() => null) as (number | null)[];
      givens[0] = first;
      givens[1] = 1;
      const p = { ...puzzle, givens };
      return JSON.stringify({ puzzle: p, walls: initialBoard(p), solved: false });
    };
    const load = (raw: string) => createStore(memoryBackend({ [KEY]: raw })).load('2026-11-16', 'easy');
    expect(load(withGivens(1))).not.toBeNull();
    expect(load(withGivens(2))).toBeNull();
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

  it('loads a Hard puzzle saved before Expert existed', () => {
    const size = TIERS.hard.size;
    const tiles = tierTileSets('hard')[0]!;
    const p = { tier: 'hard' as const, size, tiles, givens: new Array(size * size).fill(null), solution: new Array(size * size).fill(0) };
    const raw = JSON.stringify({ puzzle: p, walls: initialBoard(p), solved: true });
    const loaded = createStore(memoryBackend({ 'pipedoku:v1:2026-11-16:hard': raw })).load('2026-11-16', 'hard');
    expect(loaded).toMatchObject({ solved: true, puzzle: { tier: 'hard', size: 10 } });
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
      expect(store.loadShared()).toEqual(shared());
    });

    it('replaces the slot when another puzzle is saved', () => {
      const backend = memoryBackend();
      const store = createStore(backend);
      store.saveShared(shared());
      const other = generate('easy', 'storage-other');
      store.saveShared({ puzzle: other, origin, walls: initialBoard(other), solved: true });
      expect(backend.data.size).toBe(1);
      expect(store.loadShared()?.puzzle).toEqual(other);
      expect(store.loadShared()?.solved).toBe(true);
    });

    it('is empty when nothing was saved', () => {
      expect(createStore(memoryBackend()).loadShared()).toBeNull();
    });

    it.each([
      ['unparseable JSON', '{nope'],
      ['a non-object', '42'],
      ['a missing code', JSON.stringify({ walls: progress().walls, solved: false })],
      ['a code that does not decode', JSON.stringify({ code: 'nonsense', walls: progress().walls, solved: false })],
      ['a code with walls in it', JSON.stringify({ code: encodeShare({ puzzle, walls: progress().walls, origin }), walls: progress().walls, solved: false })],
      ['a missing solved flag', JSON.stringify({ code: encodeShare({ puzzle, origin }), walls: progress().walls })],
      ['unknown wall states', JSON.stringify({ code: encodeShare({ puzzle, origin }), walls: progress().walls.map(() => 'x'), solved: false })],
      ['walls of the wrong length', JSON.stringify({ code: encodeShare({ puzzle, origin }), walls: progress().walls.slice(1), solved: false })],
    ])('discards %s', (_, raw) => {
      expect(createStore(memoryBackend({ [SHARED_KEY]: raw })).loadShared()).toBeNull();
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
      expect(store.loadShared()).toBeNull();
    });
  });
});
