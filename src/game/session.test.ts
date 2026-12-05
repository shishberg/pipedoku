import { cellArms, } from '../engine/board';
import { describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import type { PuzzleLoader } from './loader';
import { createSession } from './session';
import { fixturePuzzle, memoryBackend, smallPuzzle, solve, throwingBackend, withoutSolution } from './testing';
import { createGame } from './game';
import { createStore } from './storage';
import { encodeShare, type ShareOrigin } from './share';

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
    expect(s.view.game).toBeNull();
    expect(pending[0]).toMatchObject({ tier: 'easy', date: '2026-11-16' });
    pending[0]!.resolve(smallPuzzle());
    await flush();
    expect(s.view.game).not.toBeNull();
  });

  it('keeps in-progress boards while switching tiers and does not reload them', async () => {
    const { loader, pending } = manualLoader();
    const s = createSession(loader, () => '2026-11-16', store());
    s.select('easy');
    pending[0]!.resolve(smallPuzzle());
    await flush();
    s.view.game!.cycleWall(5, 0);
    s.select('hard');
    expect(s.view.game).toBeNull();
    pending[1]!.resolve({ ...smallPuzzle(), tier: 'hard' });
    await flush();
    s.select('easy');
    expect(pending).toHaveLength(2);
    expect(cellArms(smallPuzzle(), s.view.game!.board, 5)[0]).toBe('pipe');
  });

  it('ignores a late reply for a tier that is no longer selected, but keeps it for later', async () => {
    const { loader, pending } = manualLoader();
    const s = createSession(loader, () => '2026-11-16', store());
    s.select('easy');
    s.select('hard');
    pending[0]!.resolve(smallPuzzle());
    await flush();
    expect(s.view.game).toBeNull();
    s.select('easy');
    expect(s.view.game).not.toBeNull();
  });

  it('reports a failure and retries when the tier is selected again', async () => {
    const { loader, pending } = manualLoader();
    const s = createSession(loader, () => '2026-11-16', store());
    s.select('easy');
    pending[0]!.reject(new Error('x'));
    await flush();
    expect(s.view).toMatchObject({ kind: 'daily', failed: true });
    s.select('easy');
    expect(s.view).toMatchObject({ kind: 'daily', failed: false });
    expect(pending).toHaveLength(2);
  });

  it('keeps a loaded game when an earlier load of the same tier fails afterwards', async () => {
    const { loader, pending } = manualLoader();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = createSession(loader, () => '2026-11-16', store());
    s.select('easy');
    s.select('easy');
    pending[1]!.resolve(smallPuzzle());
    await flush();
    pending[0]!.reject(new Error('x'));
    await flush();
    expect(s.view).toMatchObject({ kind: 'daily', failed: false });
    expect(s.view.game).not.toBeNull();
  });

  describe('new day', () => {
    const setup = (backend = memoryBackend()) => {
      const { loader, pending } = manualLoader();
      let day = '2026-11-16';
      const onNewDay = vi.fn();
      const s = createSession(loader, () => day, createStore(backend), onNewDay);
      return { s, pending, onNewDay, backend, nextDay: () => (day = '2026-11-17') };
    };

    it('does nothing on refresh when the day is unchanged', async () => {
      const { s, pending, onNewDay } = setup();
      s.select('easy');
      pending[0]!.resolve(smallPuzzle());
      await flush();
      const before = s.view.game;
      s.refresh();
      expect(onNewDay).not.toHaveBeenCalled();
      expect(pending).toHaveLength(1);
      expect(s.view.game).toBe(before);
    });

    it('calls onNewDay once on refresh after midnight, without loading or saving for the new day', async () => {
      const { s, pending, onNewDay, backend, nextDay } = setup();
      s.select('easy');
      pending[0]!.resolve(smallPuzzle());
      await flush();
      nextDay();
      s.refresh();
      expect(onNewDay).toHaveBeenCalledTimes(1);
      expect(pending).toHaveLength(1);
      expect(createStore(backend).load('2026-11-17', 'easy')).toBeNull();
    });

    it('calls onNewDay on select after midnight, without loading, and stores the chosen tier', () => {
      const { s, pending, onNewDay, backend, nextDay } = setup();
      s.select('easy');
      nextDay();
      s.select('hard');
      expect(onNewDay).toHaveBeenCalledTimes(1);
      expect(pending).toHaveLength(1);
      expect(createStore(backend).lastTier()).toBe('hard');
      expect(createStore(backend).load('2026-11-17', 'hard')).toBeNull();
    });
  });

  describe('persistence', () => {
    const date = '2026-11-16';
    const easy = fixturePuzzle('easy', 'session-persist');
    const open = easy.givens.findIndex((g) => g === null);

    it('saves the puzzle when it loads and the board on every change', async () => {
      const backend = memoryBackend();
      const { loader, pending } = manualLoader();
      const s = createSession(loader, () => date, createStore(backend));
      s.select('easy');
      pending[0]!.resolve(easy);
      await flush();
      expect(createStore(backend).load(date, 'easy')?.puzzle).toEqual(easy);
      s.view.game!.cycleWall(open, 0);
      const saved = createStore(backend).load(date, 'easy')!;
      expect(cellArms(easy, saved.walls, open)[0]).toBe('pipe');
    });

    it('restores saved progress without calling the loader', () => {
      const backend = memoryBackend();
      createStore(backend).save(date, 'easy', { puzzle: easy, walls: createGame(easy).board, solved: false });
      const { loader, pending } = manualLoader();
      const s = createSession(loader, () => date, createStore(backend));
      s.select('easy');
      expect(pending).toHaveLength(0);
      expect(s.view.game?.puzzle).toEqual(easy);
    });

    it('falls back to the loader when the saved game is corrupt', () => {
      const backend = memoryBackend({ [`pipedoku:v1:${date}:easy`]: '{broken' });
      const { loader, pending } = manualLoader();
      const s = createSession(loader, () => date, createStore(backend));
      s.select('easy');
      expect(pending).toHaveLength(1);
    });

    it('prunes saves from other days at start', () => {
      const backend = memoryBackend();
      const old = createStore(backend);
      old.save('2026-11-15', 'easy', { puzzle: easy, walls: createGame(easy).board, solved: false });
      createSession(manualLoader().loader, () => date, createStore(backend));
      expect([...backend.data.keys()]).toEqual([]);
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

    it('keeps the tier check and stores it after the board is solved, reset and reloaded', async () => {
      const backend = memoryBackend();
      const { loader, pending } = manualLoader();
      const first = createSession(loader, () => date, createStore(backend));
      first.select('easy');
      pending[0]!.resolve(easy);
      await flush();
      solve(first.view.game!);
      expect(first.solvedTiers).toEqual(['easy']);
      first.view.game!.reset();
      expect(first.solvedTiers).toEqual(['easy']);
      expect(createStore(backend).load(date, 'easy')).toMatchObject({ solved: true, walls: createGame(easy).board });
      const again = createSession(manualLoader().loader, () => date, createStore(backend));
      expect(again.solvedTiers).toEqual(['easy']);
    });

    it('shows a stored solved board as locked and checked, even when its solved flag was never saved', () => {
      const backend = memoryBackend();
      const solved = createGame(easy);
      solve(solved);
      createStore(backend).save(date, 'easy', { puzzle: easy, walls: solved.board, solved: false });
      const s = createSession(manualLoader().loader, () => date, createStore(backend));
      s.select('easy');
      expect(s.view.game?.locked).toBe(true);
      expect(s.solvedTiers).toEqual(['easy']);
    });

    it('plays, solves and restores an Expert puzzle', () => {
      const expert = fixturePuzzle('expert', 'session-expert');
      expect(expert.size).toBe(10);
      const backend = memoryBackend();
      const game = createGame(expert);
      solve(game);
      expect(game.locked).toBe(true);
      createStore(backend).save(date, 'expert', { puzzle: expert, walls: game.board, solved: true });
      const { loader, pending } = manualLoader();
      const s = createSession(loader, () => date, createStore(backend));
      s.select('expert');
      expect(pending).toHaveLength(0);
      expect(s.view.game?.locked).toBe(true);
      expect(s.solvedTiers).toEqual(['expert']);
    }, 30_000);

    it('keeps playing when storage throws', async () => {
      const { loader, pending } = manualLoader();
      const s = createSession(loader, () => date, createStore(throwingBackend()));
      s.select('easy');
      pending[0]!.resolve(easy);
      await flush();
      expect(() => s.view.game!.cycleWall(open, 0)).not.toThrow();
    });
  });

  describe('shared games', () => {
    const date = '2026-11-16';
    const origin: ShareOrigin = { tier: 'easy', date: '2026-11-10' };
    const puzzle = fixturePuzzle('easy', 'session-shared');
    const other = fixturePuzzle('easy', 'session-shared-other');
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
      expect(s.openShared('nonsense')).toBeNull();
      expect(s.view.kind).toBe('daily');
    });

    it('opens a start link as the current game and reports its origin and start code', () => {
      const { s } = sessionOn();
      expect(s.openShared(startCode)).toBe(startCode);
      expect(s.view).toMatchObject({ kind: 'shared', origin, code: startCode });
      expect(s.view.game?.puzzle).toEqual(withoutSolution(puzzle));
      expect(s.view.game?.board).toEqual(createGame(puzzle).board);
    });

    it('opens a link with walls with those walls on the board and reports the start code', () => {
      const { s } = sessionOn();
      expect(s.openShared(wallsCode)).toBe(startCode);
      expect(s.view.game?.board).toEqual(boardWith(puzzle, open));
    });

    it('does not load a daily puzzle, change the last tier or count as a solved tier', () => {
      const backend = memoryBackend();
      const { s, pending } = sessionOn(backend);
      s.select('hard');
      pending[0]!.resolve({ ...smallPuzzle(), tier: 'hard' });
      s.openShared(startCode);
      solve(s.view.game!, puzzle.solution);
      expect(s.view.game?.locked).toBe(true);
      expect(s.solvedTiers).toEqual([]);
      expect(createStore(backend).lastTier()).toBe('hard');
      expect(s.tier).toBe('hard');
    });

    it('saves progress in the shared slot, not under a daily key', () => {
      const { s, backend } = sessionOn();
      s.openShared(startCode);
      s.view.game!.cycleWall(open, 0);
      expect([...backend.data.keys()]).toEqual(['pipedoku:v1:shared']);
      expect(createStore(backend).loadShared(startCode, puzzle)?.walls).toEqual(boardWith(puzzle, open));
    });

    it('resumes saved progress when the start link for the same puzzle is opened again', () => {
      const backend = memoryBackend();
      sessionOn(backend).s.openShared(startCode);
      const first = createSession(manualLoader().loader, () => date, createStore(backend));
      first.openShared(startCode);
      first.view.game!.cycleWall(open, 0);
      const again = createSession(manualLoader().loader, () => date, createStore(backend));
      expect(again.openShared(startCode)).toBe(startCode);
      expect(again.view.game?.board).toEqual(boardWith(puzzle, open));
    });

    it('replaces saved progress with the walls of a link that has walls', () => {
      const backend = memoryBackend();
      const a = sessionOn(backend).s;
      a.openShared(startCode);
      const second = puzzle.givens.findIndex((g, i) => g === null && i !== open);
      a.view.game!.cycleWall(second, 2);
      const b = sessionOn(backend).s;
      b.openShared(wallsCode);
      expect(b.view.game?.board).toEqual(boardWith(puzzle, open));
      expect(createStore(backend).loadShared(startCode, puzzle)?.walls).toEqual(boardWith(puzzle, open));
    });

    it('replaces the slot when a different puzzle is opened', () => {
      const backend = memoryBackend();
      const a = sessionOn(backend).s;
      a.openShared(startCode);
      a.view.game!.cycleWall(open, 0);
      a.openShared(encodeShare({ puzzle: other, origin }));
      expect(a.view.game?.puzzle).toEqual(withoutSolution(other));
      expect(createStore(backend).loadShared(encodeShare({ puzzle: other, origin }), other)).not.toBeNull();
      a.openShared(startCode);
      expect(a.view.game?.board).toEqual(createGame(puzzle).board);
    });

    it('gives each opened link a fresh view key, even for the same puzzle', () => {
      const { s } = sessionOn();
      const daily = s.view.key;
      s.openShared(startCode);
      const first = s.view.key;
      s.openShared(startCode);
      expect(new Set([daily, first, s.view.key]).size).toBe(3);
    });

    it('leaves shared mode when a tier is selected and shows that tier\'s daily game', async () => {
      const backend = memoryBackend();
      createStore(backend).save(date, 'easy', { puzzle, walls: createGame(puzzle).board, solved: false });
      const { s, pending } = sessionOn(backend);
      s.openShared(encodeShare({ puzzle: other, origin }));
      s.select('easy');
      expect(s.view.kind).toBe('daily');
      expect(s.view.game?.puzzle).toEqual(puzzle);
      s.select('hard');
      expect(s.view.game).toBeNull();
      expect(pending).toHaveLength(1);
      expect(s.view.key).toBe('hard');
    });

    it('selecting the tier that is already selected still leaves shared mode', () => {
      const backend = memoryBackend();
      createStore(backend).save(date, 'easy', { puzzle, walls: createGame(puzzle).board, solved: false });
      const { s } = sessionOn(backend);
      s.select('easy');
      s.openShared(encodeShare({ puzzle: other, origin }));
      s.select('easy');
      expect(s.view.kind).toBe('daily');
      expect(s.view.game?.puzzle).toEqual(puzzle);
    });

    it('calls onNewDay on refresh after midnight while a shared puzzle is open', () => {
      const backend = memoryBackend();
      let day = date;
      const onNewDay = vi.fn();
      const s = createSession(manualLoader().loader, () => day, createStore(backend), onNewDay);
      s.openShared(startCode);
      s.refresh();
      expect(onNewDay).not.toHaveBeenCalled();
      day = '2026-11-17';
      s.refresh();
      expect(onNewDay).toHaveBeenCalledTimes(1);
      expect(createStore(backend).loadShared(startCode, puzzle)).not.toBeNull();
    });

    it('reports the date of the daily game as its origin', async () => {
      const { s, pending } = sessionOn();
      s.select('hard');
      expect(s.view.origin).toEqual({ tier: 'hard', date });
      pending[0]!.resolve({ ...smallPuzzle(), tier: 'hard' });
      await flush();
      expect(s.view.origin).toEqual({ tier: 'hard', date });
    });

    it('does not restore the shared game on its own at start', () => {
      const backend = memoryBackend();
      sessionOn(backend).s.openShared(startCode);
      expect(sessionOn(backend).s.view.kind).toBe('daily');
    });
  });
});
