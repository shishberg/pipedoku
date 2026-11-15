import { describe, expect, it } from 'vitest';
import { createPuzzleLoader, type LoadRequest, type LoadResponse, type WorkerLike } from './loader';
import { smallPuzzle } from './testing';

function fakeWorker() {
  const sent: LoadRequest[] = [];
  const worker: WorkerLike = {
    postMessage: (m) => sent.push(m),
    onmessage: null,
    onerror: null,
  };
  const reply = (r: LoadResponse) => worker.onmessage?.({ data: r } as MessageEvent<LoadResponse>);
  return { worker, sent, reply };
}

describe('createPuzzleLoader', () => {
  it('resolves with the puzzle the worker returns for that request', async () => {
    const { worker, sent, reply } = fakeWorker();
    const loader = createPuzzleLoader(() => worker);
    const p = loader.load('easy', '2026-11-16');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ tier: 'easy', date: '2026-11-16' });
    reply({ id: sent[0]!.id, puzzle: smallPuzzle() });
    await expect(p).resolves.toEqual(smallPuzzle());
  });

  it('matches out-of-order replies to their requests', async () => {
    const { worker, sent, reply } = fakeWorker();
    const loader = createPuzzleLoader(() => worker);
    const a = loader.load('easy', '2026-11-16');
    const b = loader.load('hard', '2026-11-16');
    const pa = { ...smallPuzzle(), tier: 'easy' as const };
    const pb = { ...smallPuzzle(), tier: 'hard' as const };
    reply({ id: sent[1]!.id, puzzle: pb });
    reply({ id: sent[0]!.id, puzzle: pa });
    await expect(a).resolves.toBe(pa);
    await expect(b).resolves.toBe(pb);
  });

  it('shares one request between concurrent loads of the same tier and date', async () => {
    const { worker, sent, reply } = fakeWorker();
    const loader = createPuzzleLoader(() => worker);
    const a = loader.load('easy', '2026-11-16');
    const b = loader.load('easy', '2026-11-16');
    expect(sent).toHaveLength(1);
    reply({ id: sent[0]!.id, puzzle: smallPuzzle() });
    expect(await a).toBe(await b);
  });

  it('rejects on an error reply and retries afresh next time', async () => {
    const { worker, sent, reply } = fakeWorker();
    const loader = createPuzzleLoader(() => worker);
    const a = loader.load('easy', '2026-11-16');
    reply({ id: sent[0]!.id, error: 'boom' });
    await expect(a).rejects.toThrow('boom');
    const b = loader.load('easy', '2026-11-16');
    expect(sent).toHaveLength(2);
    reply({ id: sent[1]!.id, puzzle: smallPuzzle() });
    await expect(b).resolves.toBeDefined();
  });

  it('rejects pending loads when the worker errors', async () => {
    const { worker } = fakeWorker();
    const loader = createPuzzleLoader(() => worker);
    const a = loader.load('easy', '2026-11-16');
    worker.onerror?.({ message: 'crashed' } as ErrorEvent);
    await expect(a).rejects.toThrow('crashed');
  });

  it('does not start the worker until the first load', () => {
    let spawned = 0;
    const { worker } = fakeWorker();
    const loader = createPuzzleLoader(() => (spawned++, worker));
    expect(spawned).toBe(0);
    void loader.load('easy', '2026-11-16');
    void loader.load('hard', '2026-11-16');
    expect(spawned).toBe(1);
  });

  it('terminates a crashed worker and spawns a fresh one for the retry', async () => {
    const first = fakeWorker();
    const second = fakeWorker();
    let terminated = 0;
    first.worker.terminate = () => void terminated++;
    const workers = [first, second];
    const loader = createPuzzleLoader(() => workers.shift()!.worker);
    const a = loader.load('easy', '2026-11-16');
    first.worker.onerror?.({ message: 'crashed' } as ErrorEvent);
    await expect(a).rejects.toThrow('crashed');
    expect(terminated).toBe(1);
    const b = loader.load('easy', '2026-11-16');
    expect(first.sent).toHaveLength(1);
    expect(second.sent).toHaveLength(1);
    second.reply({ id: second.sent[0]!.id, puzzle: smallPuzzle() });
    await expect(b).resolves.toEqual(smallPuzzle());
  });

  it('returns a rejected promise when the worker cannot be spawned, and retries the spawn later', async () => {
    const { worker, sent, reply } = fakeWorker();
    let attempts = 0;
    const loader = createPuzzleLoader(() => {
      if (attempts++ === 0) throw new Error('no workers');
      return worker;
    });
    let a: Promise<unknown> | undefined;
    expect(() => (a = loader.load('easy', '2026-11-16'))).not.toThrow();
    await expect(a).rejects.toThrow('no workers');
    const b = loader.load('easy', '2026-11-16');
    reply({ id: sent[0]!.id, puzzle: smallPuzzle() });
    await expect(b).resolves.toBeDefined();
  });
});
