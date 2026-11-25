import { cellArms, modelOf } from '../engine/board';
import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import type { PuzzleLoader } from './loader';
import { createSession } from './session';
import { generate } from '../engine/generator';
import { createGame } from './game';
import { createStore } from './storage';
import { encodeShare, type ShareOrigin } from './share';
import { memoryBackend, smallPuzzle, solve, throwingBackend, withoutSolution } from './testing';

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

  describe('shared games', () => {
    const date = '2026-11-16';
    const origin: ShareOrigin = { tier: 'easy', date: '2026-11-10' };
    const puzzle = generate('easy', 'session-shared');
    const other = generate('easy', 'session-shared-other');
    const open = puzzle.givens.findIndex((g) => g === null);
    const startCode = encodeShare({ puzzle, origin });
    const boardWith = (p: typeof puzzle, cell: number) => {
      const g = createGame(p);
      g.cycleWall(cell, 0);
      return g.board;
    };
    const wallsCode = encodeShare({ puzzle, walls: boardWith(puzzle, open), origin });
    const sessionOn = (backend = memoryBackend(), day: () => string = () => date) => {
      const { loader, pending } = manualLoader();
      return { s: createSession(loader, day, createStore(backend)), pending, backend };
    };

    it('rejects a code that does not decode and stays on the daily game', () => {
      const { s } = sessionOn();
      expect(s.openShared('nonsense')).toBe(false);
      expect(s.shared).toBeNull();
    });

    it('opens a start link as the current game and reports its origin and start code', () => {
      const { s } = sessionOn();
      expect(s.openShared(startCode)).toBe(true);
      expect(s.shared).toEqual({ origin, code: startCode });
      expect(s.current?.puzzle).toEqual(withoutSolution(puzzle));
      expect(s.current?.board).toEqual(createGame(puzzle).board);
      expect(s.origin).toEqual(origin);
    });

    it('opens a link with walls with those walls on the board and reports the start code', () => {
      const { s } = sessionOn();
      expect(s.openShared(wallsCode)).toBe(true);
      expect(s.shared?.code).toBe(startCode);
      expect(s.current?.board).toEqual(boardWith(puzzle, open));
    });

    it('does not load a daily puzzle, change the last tier or count as a solved tier', () => {
      const backend = memoryBackend();
      const { s, pending } = sessionOn(backend);
      s.select('hard');
      pending[0]!.resolve({ ...smallPuzzle(), tier: 'hard' });
      s.openShared(startCode);
      solve(s.current!, puzzle.solution);
      expect(s.current?.solved).toBe(true);
      expect(s.solvedTiers).toEqual([]);
      expect(createStore(backend).lastTier()).toBe('hard');
      expect(s.tier).toBe('hard');
    });

    it('saves progress in the shared slot, not under a daily key', () => {
      const { s, backend } = sessionOn();
      s.openShared(startCode);
      s.current!.cycleWall(open, 0);
      expect([...backend.data.keys()]).toEqual(['pipedoku:v1:shared']);
      expect(createStore(backend).loadSharedFor(startCode, puzzle)?.walls).toEqual(boardWith(puzzle, open));
    });

    it('resumes saved progress when the start link for the same puzzle is opened again', () => {
      const backend = memoryBackend();
      sessionOn(backend).s.openShared(startCode);
      const first = createSession(manualLoader().loader, () => date, createStore(backend));
      first.openShared(startCode);
      first.current!.cycleWall(open, 0);
      const again = createSession(manualLoader().loader, () => date, createStore(backend));
      expect(again.openShared(startCode)).toBe(true);
      expect(again.current?.board).toEqual(boardWith(puzzle, open));
    });

    it('keeps the solved flag when the same puzzle is reopened from its start link', () => {
      const backend = memoryBackend();
      const a = sessionOn(backend).s;
      a.openShared(startCode);
      solve(a.current!, puzzle.solution);
      a.current!.reset();
      const b = sessionOn(backend).s;
      b.openShared(startCode);
      expect(b.current?.solved).toBe(true);
      expect(b.current?.locked).toBe(false);
    });

    it('does not carry a solved flag from the slot onto the unsolved board of a link with walls', () => {
      const backend = memoryBackend();
      const a = sessionOn(backend).s;
      a.openShared(startCode);
      solve(a.current!, puzzle.solution);
      expect(a.current?.solved).toBe(true);
      const b = sessionOn(backend).s;
      b.openShared(wallsCode);
      expect(b.current?.solved).toBe(false);
      expect(b.current?.board).toEqual(boardWith(puzzle, open));
    });

    it('replaces saved progress with the walls of a link that has walls', () => {
      const backend = memoryBackend();
      const a = sessionOn(backend).s;
      a.openShared(startCode);
      const second = puzzle.givens.findIndex((g, i) => g === null && i !== open);
      a.current!.cycleWall(second, 2);
      const b = sessionOn(backend).s;
      b.openShared(wallsCode);
      expect(b.current?.board).toEqual(boardWith(puzzle, open));
      expect(createStore(backend).loadSharedFor(startCode, puzzle)?.walls).toEqual(boardWith(puzzle, open));
    });

    it('replaces the slot when a different puzzle is opened', () => {
      const backend = memoryBackend();
      const a = sessionOn(backend).s;
      a.openShared(startCode);
      a.current!.cycleWall(open, 0);
      a.openShared(encodeShare({ puzzle: other, origin }));
      expect(a.current?.puzzle).toEqual(withoutSolution(other));
      expect(createStore(backend).loadSharedFor(encodeShare({ puzzle: other, origin }), other)).not.toBeNull();
      a.openShared(startCode);
      expect(a.current?.board).toEqual(createGame(puzzle).board);
    });

    it('gives each opened link a fresh view key, even for the same puzzle', () => {
      const { s } = sessionOn();
      const daily = s.viewKey;
      s.openShared(startCode);
      const first = s.viewKey;
      s.openShared(startCode);
      expect(new Set([daily, first, s.viewKey]).size).toBe(3);
    });

    it('leaves shared mode when a tier is selected and shows that tier\'s daily game', async () => {
      const backend = memoryBackend();
      createStore(backend).save(date, 'easy', { puzzle, walls: createGame(puzzle).board, solved: false });
      const { s, pending } = sessionOn(backend);
      s.openShared(encodeShare({ puzzle: other, origin }));
      s.select('easy');
      expect(s.shared).toBeNull();
      expect(s.current?.puzzle).toEqual(puzzle);
      s.select('hard');
      expect(s.current).toBeNull();
      expect(pending).toHaveLength(1);
      expect(s.viewKey).toBe('hard');
    });

    it('selecting the tier that is already selected still leaves shared mode', () => {
      const backend = memoryBackend();
      createStore(backend).save(date, 'easy', { puzzle, walls: createGame(puzzle).board, solved: false });
      const { s } = sessionOn(backend);
      s.select('easy');
      s.openShared(encodeShare({ puzzle: other, origin }));
      s.select('easy');
      expect(s.shared).toBeNull();
      expect(s.current?.puzzle).toEqual(puzzle);
    });

    it('keeps the shared slot when saves from other days are pruned', () => {
      const backend = memoryBackend();
      let day = date;
      const { s } = sessionOn(backend, () => day);
      s.openShared(startCode);
      day = '2026-11-17';
      s.refresh();
      expect(createStore(backend).loadSharedFor(startCode, puzzle)).not.toBeNull();
      expect(createSession(manualLoader().loader, () => day, createStore(backend)).openShared(startCode)).toBe(true);
    });

    it('stays in shared mode when the day changes, and resets the daily games', async () => {
      const backend = memoryBackend();
      let day = date;
      const { s, pending } = sessionOn(backend, () => day);
      s.select('easy');
      pending[0]!.resolve(puzzle);
      await flush();
      s.openShared(startCode);
      s.current!.cycleWall(open, 0);
      day = '2026-11-17';
      s.refresh();
      expect(s.shared).not.toBeNull();
      expect(s.current?.board).toEqual(boardWith(puzzle, open));
      s.select('easy');
      expect(pending[1]).toMatchObject({ tier: 'easy', date: '2026-11-17' });
    });

    it('reports the date of the daily game as its origin', async () => {
      const { s, pending } = sessionOn();
      s.select('hard');
      expect(s.origin).toEqual({ tier: 'hard', date });
      pending[0]!.resolve({ ...smallPuzzle(), tier: 'hard' });
      await flush();
      expect(s.origin).toEqual({ tier: 'hard', date });
    });

    it('does not restore the shared game on its own at start', () => {
      const backend = memoryBackend();
      sessionOn(backend).s.openShared(startCode);
      expect(sessionOn(backend).s.shared).toBeNull();
    });
  });
});
