import { describe, expect, it } from 'vitest';
import { generate } from '../engine/generator';
import { armsFromTile, type PlayerBoard } from '../engine/validate';
import { initialBoard } from './game';
import { createStore, type Saved } from './storage';
import { memoryBackend, throwingBackend } from './testing';

const puzzle = generate('easy', 'storage-seed');
const progress = (): Saved => {
  const board = initialBoard(puzzle).map((c, i) => (c.kind === 'arms' && i === puzzle.givens.findIndex((g) => g === null) ? { kind: 'arms' as const, arms: armsFromTile(puzzle.solution[i]!) } : c));
  return { puzzle, board, solved: false };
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
    ['a missing solved flag', JSON.stringify({ puzzle, board: progress().board })],
    ['a puzzle of another tier', JSON.stringify({ ...progress(), puzzle: { ...puzzle, tier: 'hard' } })],
    ['a malformed cell', JSON.stringify({ ...progress(), board: [{ kind: 'arms', arms: ['pipe'] }] })],
    ['an unknown arm state', JSON.stringify({ ...progress(), board: progress().board.map((c) => (c.kind === 'arms' ? { kind: 'arms', arms: ['x', 'x', 'x', 'x'] } : c)) })],
  ])('discards %s', (_, raw) => {
    const store = createStore(memoryBackend({ [KEY]: raw }));
    expect(store.load('2026-11-16', 'easy')).toBeNull();
  });

  it('discards a board that does not fit the puzzle', () => {
    const short: PlayerBoard = progress().board.slice(1);
    const store = createStore(memoryBackend({ [KEY]: JSON.stringify({ ...progress(), board: short }) }));
    expect(store.load('2026-11-16', 'easy')).toBeNull();
  });

  it('discards a board that disagrees with the puzzle givens', () => {
    const givenAt = puzzle.givens.findIndex((g) => g !== null);
    const board = progress().board.map((c, i) => (i === givenAt ? { kind: 'arms' as const, arms: armsFromTile(0) } : c));
    const store = createStore(memoryBackend({ [KEY]: JSON.stringify({ ...progress(), board }) }));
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

  it('remembers the last tier and ignores a bad value', () => {
    const backend = memoryBackend();
    const store = createStore(backend);
    expect(store.lastTier()).toBeNull();
    store.setLastTier('expert');
    expect(store.lastTier()).toBe('expert');
    backend.setItem('pipedoku:v1:tier', 'nonsense');
    expect(store.lastTier()).toBeNull();
  });
});
