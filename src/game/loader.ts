import type { Puzzle } from '../engine/generator';
import type { TierId } from '../engine/tiers';

export interface LoadRequest {
  id: number;
  tier: TierId;
  /** Local date, YYYY-MM-DD. */
  date: string;
}

export type LoadResponse = { id: number; puzzle: Puzzle } | { id: number; error: string };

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
  resolve(p: Puzzle): void;
  reject(e: Error): void;
}

/** Talks to one lazily-spawned worker. Concurrent loads of the same tier and date share a request. */
export function createPuzzleLoader(spawn: () => WorkerLike): PuzzleLoader {
  let worker: WorkerLike | null = null;
  let nextId = 0;
  const pending = new Map<number, Pending>();
  const inFlight = new Map<string, Promise<Puzzle>>();
  const keyById = new Map<number, string>();

  function settle(id: number, f: (p: Pending) => void): void {
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    inFlight.delete(keyById.get(id)!);
    keyById.delete(id);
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
      const key = `${tier}:${date}`;
      const existing = inFlight.get(key);
      if (existing) return existing;
      let w: WorkerLike;
      try {
        w = worker ??= start();
      } catch (e) {
        return Promise.reject(e instanceof Error ? e : new Error(String(e)));
      }
      const id = nextId++;
      const promise = new Promise<Puzzle>((resolve, reject) => pending.set(id, { resolve, reject }));
      inFlight.set(key, promise);
      keyById.set(id, key);
      w.postMessage({ id, tier, date });
      return promise;
    },
  };
}

export const createWorkerLoader = (): PuzzleLoader =>
  createPuzzleLoader(() => new Worker(new URL('./puzzle.worker.ts', import.meta.url), { type: 'module' }));
