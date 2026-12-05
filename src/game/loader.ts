import type { Puzzle } from '../engine/puzzle';
import type { TierId } from '../engine/tiers';

export interface LoadRequest {
  /** `tier:date`. At most one request per id is outstanding. */
  id: string;
  tier: TierId;
  /** Local date, YYYY-MM-DD. */
  date: string;
}

export type LoadResponse = { id: string; puzzle: Puzzle } | { id: string; error: string };

/** The slice of `Worker` the loader uses, so tests can stub it. */
export interface WorkerLike {
  postMessage(message: LoadRequest): void;
  onmessage: ((e: MessageEvent<LoadResponse>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  terminate?(): void;
}

export interface PuzzleLoader {
  load(tier: TierId, date: string): Promise<Puzzle>;
}

interface Pending {
  promise: Promise<Puzzle>;
  resolve(p: Puzzle): void;
  reject(e: Error): void;
}

/** Talks to one lazily-spawned worker. Concurrent loads of the same tier and date share a request. */
export function createPuzzleLoader(spawn: () => WorkerLike): PuzzleLoader {
  let worker: WorkerLike | null = null;
  const pending = new Map<string, Pending>();

  function settle(id: string, f: (p: Pending) => void): void {
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    f(p);
  }

  function start(): WorkerLike {
    const w = spawn();
    w.onmessage = ({ data }) => {
      settle(data.id, (p) => ('error' in data ? p.reject(new Error(data.error)) : p.resolve(data.puzzle)));
    };
    w.onerror = (e) => {
      w.terminate?.();
      if (worker === w) worker = null;
      for (const id of [...pending.keys()]) settle(id, (p) => p.reject(new Error(e.message || 'worker failed')));
    };
    return w;
  }

  return {
    load(tier, date) {
      const id = `${tier}:${date}`;
      const existing = pending.get(id);
      if (existing) return existing.promise;
      let w: WorkerLike;
      try {
        w = worker ??= start();
      } catch (e) {
        return Promise.reject(e instanceof Error ? e : new Error(String(e)));
      }
      let callbacks!: Pick<Pending, 'resolve' | 'reject'>;
      const promise = new Promise<Puzzle>((resolve, reject) => (callbacks = { resolve, reject }));
      pending.set(id, { promise, ...callbacks });
      w.postMessage({ id, tier, date });
      return promise;
    },
  };
}

export const createWorkerLoader = (): PuzzleLoader =>
  createPuzzleLoader(() => new Worker(new URL('./puzzle.worker.ts', import.meta.url), { type: 'module' }));
