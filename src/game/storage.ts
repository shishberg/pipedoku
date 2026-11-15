import type { Puzzle } from '../engine/generator';
import { TIER_IDS, type TierId } from '../engine/tiers';
import { validate, type Arm, type PlayerBoard, type PlayerCell } from '../engine/validate';

export interface Saved {
  puzzle: Puzzle;
  board: PlayerBoard;
  solved: boolean;
}

/** The slice of `Storage` the game uses. */
export interface Backend {
  readonly length: number;
  key(i: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Store {
  /** Today's saved game for a tier, or null when there is none or it cannot be trusted. */
  load(date: string, tier: TierId): Saved | null;
  save(date: string, tier: TierId, saved: Saved): void;
  /** Removes every saved game that is not for `date`. */
  prune(date: string): void;
  lastTier(): TierId | null;
  setLastTier(tier: TierId): void;
}

const PREFIX = 'pipedoku:v1:';
const TIER_KEY = `${PREFIX}tier`;
const gameKey = (date: string, tier: TierId): string => `${PREFIX}${date}:${tier}`;

const isTier = (v: unknown): v is TierId => TIER_IDS.includes(v as TierId);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isTile = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 16;
const ARMS: readonly unknown[] = ['ghost', 'pipe', 'none'] satisfies Arm[];

function parsePuzzle(v: unknown, tier: TierId): Puzzle | null {
  if (!isObject(v) || v.tier !== tier) return null;
  const { size, tiles, givens, solution } = v;
  if (!Number.isInteger(size) || (size as number) < 2 || (size as number) > 16) return null;
  const cells = (size as number) ** 2;
  if (!Array.isArray(tiles) || !tiles.every(isTile)) return null;
  if (!Array.isArray(givens) || givens.length !== cells || !givens.every((g) => g === null || isTile(g))) return null;
  if (!Array.isArray(solution) || solution.length !== cells || !solution.every(isTile)) return null;
  return { tier, size: size as number, tiles, givens, solution };
}

function parseCell(v: unknown): PlayerCell | null {
  if (!isObject(v)) return null;
  if (v.kind === 'given') return isTile(v.tile) ? { kind: 'given', tile: v.tile } : null;
  const { arms } = v;
  if (v.kind === 'arms' && Array.isArray(arms) && arms.length === 4 && arms.every((a) => ARMS.includes(a))) {
    return { kind: 'arms', arms: arms as [Arm, Arm, Arm, Arm] };
  }
  return null;
}

function parseSaved(raw: string, tier: TierId): Saved | null {
  const data: unknown = JSON.parse(raw);
  if (!isObject(data) || typeof data.solved !== 'boolean' || !Array.isArray(data.board)) return null;
  const puzzle = parsePuzzle(data.puzzle, tier);
  if (puzzle === null) return null;
  const board = data.board.map(parseCell);
  if (board.some((c) => c === null)) return null;
  const cells = board as PlayerCell[];
  const givensKept = cells.every((c, i) => {
    const g = puzzle.givens[i];
    return g === null ? c.kind === 'arms' : c.kind === 'given' && c.tile === g;
  });
  if (!givensKept || !validate(puzzle, cells).compatible) return null;
  return { puzzle, board: cells, solved: data.solved };
}

/** Every read and write is guarded: a missing or throwing backend makes the game run without saving. */
export function createStore(backend: Backend | null): Store {
  const guard = <T>(fallback: T, f: (b: Backend) => T): T => {
    if (backend === null) return fallback;
    try {
      return f(backend);
    } catch {
      return fallback;
    }
  };
  return {
    load: (date, tier) =>
      guard(null, (b) => {
        const raw = b.getItem(gameKey(date, tier));
        if (raw === null) return null;
        try {
          return parseSaved(raw, tier);
        } catch {
          return null;
        }
      }),
    save: (date, tier, saved) => guard(undefined, (b) => b.setItem(gameKey(date, tier), JSON.stringify(saved))),
    prune: (date) =>
      guard(undefined, (b) => {
        const keep = `${PREFIX}${date}:`;
        const stale: string[] = [];
        for (let i = 0; i < b.length; i++) {
          const k = b.key(i);
          if (k !== null && k.startsWith(PREFIX) && k !== TIER_KEY && !k.startsWith(keep)) stale.push(k);
        }
        for (const k of stale) b.removeItem(k);
      }),
    lastTier: () =>
      guard(null, (b) => {
        const t = b.getItem(TIER_KEY);
        return isTier(t) ? t : null;
      }),
    setLastTier: (tier) => guard(undefined, (b) => b.setItem(TIER_KEY, tier)),
  };
}

export function browserStore(): Store {
  let backend: Backend | null = null;
  try {
    backend = window.localStorage;
  } catch {
    backend = null;
  }
  return createStore(backend);
}
