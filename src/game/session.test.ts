import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import type { PuzzleLoader } from './loader';
import { createSession } from './session';
import { smallPuzzle } from './testing';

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
    const s = createSession(loader, () => '2026-11-16');
    s.select('easy');
    expect(s.current).toBeNull();
    expect(pending[0]).toMatchObject({ tier: 'easy', date: '2026-11-16' });
    pending[0]!.resolve(smallPuzzle());
    await flush();
    expect(s.current).not.toBeNull();
  });

  it('keeps in-progress boards while switching tiers and does not reload them', async () => {
    const { loader, pending } = manualLoader();
    const s = createSession(loader, () => '2026-11-16');
    s.select('easy');
    pending[0]!.resolve(smallPuzzle());
    await flush();
    s.current!.cycleArm(5, 0);
    s.select('hard');
    expect(s.current).toBeNull();
    pending[1]!.resolve({ ...smallPuzzle(), tier: 'hard' });
    await flush();
    s.select('easy');
    expect(pending).toHaveLength(2);
    const cell = s.current!.board[5]!;
    expect(cell.kind === 'arms' && cell.arms[0]).toBe('pipe');
  });

  it('ignores a late reply for a tier that is no longer selected, but keeps it for later', async () => {
    const { loader, pending } = manualLoader();
    const s = createSession(loader, () => '2026-11-16');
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
    const s = createSession(loader, () => '2026-11-16');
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
    const s = createSession(loader, () => day);
    s.select('easy');
    pending[0]!.resolve(smallPuzzle());
    await flush();
    s.current!.cycleArm(5, 0);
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
    const s = createSession(loader, () => day);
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
    const s = createSession(loader, () => day);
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
});
