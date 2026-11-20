import { cellArms, modelOf } from '../engine/board';
import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import type { PuzzleLoader } from './loader';
import { createSession } from './session';
import { generate } from '../engine/generator';
import { createGame } from './game';
import { createStore } from './storage';
import { memoryBackend, smallPuzzle, solve, throwingBackend } from './testing';

const store = () => createStore(memoryBackend());

function manualLoader() {
  const pending: { tier: string; date: string; resolve: (p: ReturnType<typeof smallPuzzle>) => void; reject: (e: Error) => void }[] = [];
  const loader: PuzzleLoader = {
    load: (tier, date) =>
      new Promise((resolve, reject) => {
        pending.push({ tier, date, resolve, reject });
      }),
  };
  return { loader, pending };
}
const flush = async () => {
  await Promise.resolve();
  await nextTick();
};

describe('createSession', () => {
  it('loads the selected tier with the local date and exposes its game', async () => {
    const { loader, pending } = manualLoader();
    const s = createSession(loader, () => '2026-11-16', store());
    s.select('easy');
    expect(s.current).toBeNull();
    expect(pending[0]).toMatchObject({ tier: 'easy', date: '2026-11-16' });
    pending[0]!.resolve(smallPuzzle());
    await flush();
    expect(s.current).not.toBeNull();
  });

  it('keeps in-progress boards while switching tiers and does not reload them', async () => {
    const { loader, pending } = manualLoader();
    const s = createSession(loader, () => '2026-11-16', store());
    s.select('easy');
    pending[0]!.resolve(smallPuzzle());
    await flush();
    s.current!.cycleWall(5, 0);
    s.select('hard');
    expect(s.current).toBeNull();
    pending[1]!.resolve({ ...smallPuzzle(), tier: 'hard' });
    await flush();
    s.select('easy');
    expect(pending).toHaveLength(2);
    expect(cellArms(modelOf(smallPuzzle()), s.current!.board, 5)[0]).toBe('pipe');
  });

  it('ignores a late reply for a tier that is no longer selected, but keeps it for later', async () => {
    const { loader, pending } = manualLoader();
    const s = createSession(loader, () => '2026-11-16', store());
    s.select('easy');
    s.select('hard');
    pending[0]!.resolve(smallPuzzle());
    await flush();
    expect(s.current).toBeNull();
    s.select('easy');
    expect(s.current).not.toBeNull();
  });

  it('reports a failure and retries when the tier is selected again', async () => {
    const { loader, pending } = manualLoader();
    const s = createSession(loader, () => '2026-11-16', store());
    s.select('easy');
    pending[0]!.reject(new Error('x'));
    await flush();
    expect(s.failed).toBe(true);
    s.select('easy');
    expect(s.failed).toBe(false);
    expect(pending).toHaveLength(2);
  });

  it('drops the old day and loads the new one on select after midnight', async () => {
    const { loader, pending } = manualLoader();
    let day = '2026-11-16';
    const s = createSession(loader, () => day, store());
    s.select('easy');
    pending[0]!.resolve(smallPuzzle());
    await flush();
    s.current!.cycleWall(5, 0);
    day = '2026-11-17';
    s.select('hard');
    expect(pending[1]).toMatchObject({ tier: 'hard', date: '2026-11-17' });
    pending[1]!.resolve({ ...smallPuzzle(), tier: 'hard' });
    await flush();
    s.select('easy');
    expect(pending[2]).toMatchObject({ tier: 'easy', date: '2026-11-17' });
    expect(s.current).toBeNull();
  });

  it('reloads the selected tier when the page becomes visible on a new day, and not otherwise', async () => {
    const { loader, pending } = manualLoader();
    let day = '2026-11-16';
    const s = createSession(loader, () => day, store());
    s.select('easy');
    pending[0]!.resolve(smallPuzzle());
    await flush();
    const before = s.current;
    s.refresh();
    expect(pending).toHaveLength(1);
    expect(s.current).toBe(before);
    day = '2026-11-17';
    s.refresh();
    expect(s.current).toBeNull();
    expect(pending[1]).toMatchObject({ tier: 'easy', date: '2026-11-17' });
  });

  it('ignores a reply that was requested for a previous day', async () => {
    const { loader, pending } = manualLoader();
    let day = '2026-11-16';
    const s = createSession(loader, () => day, store());
    s.select('easy');
    day = '2026-11-17';
    s.refresh();
    pending[0]!.resolve(smallPuzzle());
    await flush();
    expect(s.current).toBeNull();
    pending[1]!.resolve(smallPuzzle());
    await flush();
    expect(s.current).not.toBeNull();
  });

  describe('persistence', () => {
    const date = '2026-11-16';
    const easy = generate('easy', 'session-persist');
    const open = easy.givens.findIndex((g) => g === null);

    it('saves the puzzle when it loads and the board on every change', async () => {
      const backend = memoryBackend();
      const { loader, pending } = manualLoader();
      const s = createSession(loader, () => date, createStore(backend));
      s.select('easy');
      pending[0]!.resolve(easy);
      await flush();
      expect(createStore(backend).load(date, 'easy')?.puzzle).toEqual(easy);
      s.current!.cycleWall(open, 0);
      const saved = createStore(backend).load(date, 'easy')!;
      expect(cellArms(modelOf(easy), saved.walls, open)[0]).toBe('pipe');
    });

    it('restores saved progress without calling the loader', () => {
      const backend = memoryBackend();
      createStore(backend).save(date, 'easy', { puzzle: easy, walls: createGame(easy).board, solved: false });
      const { loader, pending } = manualLoader();
      const s = createSession(loader, () => date, createStore(backend));
      s.select('easy');
      expect(pending).toHaveLength(0);
      expect(s.current?.puzzle).toEqual(easy);
    });

    it('falls back to the loader when the saved game is corrupt', () => {
      const backend = memoryBackend({ [`pipedoku:v1:${date}:easy`]: '{broken' });
      const { loader, pending } = manualLoader();
      const s = createSession(loader, () => date, createStore(backend));
      s.select('easy');
      expect(pending).toHaveLength(1);
    });

    it('prunes saves from other days at start and after midnight', async () => {
      const backend = memoryBackend();
      const old = createStore(backend);
      old.save('2026-11-15', 'easy', { puzzle: easy, walls: createGame(easy).board, solved: false });
      let day = date;
      const { loader } = manualLoader();
      const s = createSession(loader, () => day, createStore(backend));
      expect([...backend.data.keys()]).toEqual([]);
      s.select('easy');
      day = '2026-11-17';
      s.refresh();
      expect(s.current).toBeNull();
    });

    it('remembers the selected tier across sessions', () => {
      const backend = memoryBackend();
      createSession(manualLoader().loader, () => date, createStore(backend)).select('hard');
      const again = createSession(manualLoader().loader, () => date, createStore(backend));
      expect(again.tier).toBe('hard');
    });

    it('lists solved tiers, including ones restored but not selected', () => {
      const backend = memoryBackend();
      const solved = createGame(easy);
      solve(solved);
      createStore(backend).save(date, 'easy', { puzzle: easy, walls: solved.board, solved: true });
      const s = createSession(manualLoader().loader, () => date, createStore(backend));
      s.select('hard');
      expect(s.solvedTiers).toEqual(['easy']);
    });

    it('plays, solves and restores an Expert puzzle', () => {
      const expert = generate('expert', 'session-expert');
      expect(expert.size).toBe(10);
      const backend = memoryBackend();
      const game = createGame(expert);
      solve(game);
      expect(game.solved).toBe(true);
      createStore(backend).save(date, 'expert', { puzzle: expert, walls: game.board, solved: true });
      const { loader, pending } = manualLoader();
      const s = createSession(loader, () => date, createStore(backend));
      s.select('expert');
      expect(pending).toHaveLength(0);
      expect(s.current?.solved).toBe(true);
      expect(s.solvedTiers).toEqual(['expert']);
    }, 30_000);

    it('keeps playing when storage throws', async () => {
      const { loader, pending } = manualLoader();
      const s = createSession(loader, () => date, createStore(throwingBackend()));
      s.select('easy');
      pending[0]!.resolve(easy);
      await flush();
      expect(() => s.current!.cycleWall(open, 0)).not.toThrow();
    });
  });
});
