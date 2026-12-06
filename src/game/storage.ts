import { MAX_SIZE, MIN_SIZE, type Puzzle } from '../engine/puzzle';
import { TIER_IDS, type TierId } from '../engine/tiers';
import { validate } from '../engine/validate';
import { rotate } from '../engine/tiles';
import { givensAgree, initialBoard, isWall, wallsFit, type Walls } from '../engine/board';

/** What a slot stores about the player's board. */
export interface Progress {
  walls: Walls;
  solved: boolean;
}

export interface Saved extends Progress {
  puzzle: Puzzle;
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
  /** The shared slot's progress when its start code is `code`, the code of `puzzle`. Skips decoding the slot, since the caller already has the puzzle. */
  loadShared(code: string, puzzle: Puzzle): Progress | null;
  /** Replaces the shared slot, which holds one game whatever day or tier its link came from. */
  saveShared(code: string, progress: Progress): void;
  lastTier(): TierId | null;
  setLastTier(tier: TierId): void;
  /** Whether the player has solved a daily Expert puzzle, which makes Nightmare selectable. The unlock is permanent. */
  nightmareUnlocked(): boolean;
  unlockNightmare(): void;
}

const PREFIX = 'pipedoku:v1:';
export const TIER_KEY = `${PREFIX}tier`;
export const SHARED_KEY = `${PREFIX}shared`;
export const NIGHTMARE_KEY = `${PREFIX}nightmare`;
export const gameKey = (date: string, tier: TierId): string => `${PREFIX}${date}:${tier}`;

const isTier = (v: unknown): v is TierId => TIER_IDS.includes(v as TierId);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isTile = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 16;

/** True when `tiles` is a sorted list of distinct tiles that contains every rotation of each of its tiles. */
const isTileSet = (tiles: readonly number[]): boolean =>
  tiles.every((t, i) => isTile(t) && (i === 0 || tiles[i - 1]! < t) && [1, 2, 3].every((k) => tiles.includes(rotate(t, k))));

/**
 * A saved puzzle is kept for its date when it is a valid puzzle on its own terms, whatever the tier's spec is now.
 * A tier change therefore takes effect from the next day for anyone who already loaded today's puzzle.
 */
function parsePuzzle(v: unknown, tier: TierId): Puzzle | null {
  if (!isObject(v) || v.tier !== tier) return null;
  const { size, tiles, givens, solution } = v;
  if (typeof size !== 'number' || !Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE) return null;
  const cells = size ** 2;
  if (!Array.isArray(tiles) || tiles.length !== size || !isTileSet(tiles)) return null;
  if (!Array.isArray(givens) || givens.length !== cells || !givens.every((g) => g === null || isTile(g))) return null;
  if (!Array.isArray(solution) || solution.length !== cells || !solution.every(isTile)) return null;
  const full: Puzzle = { tier, size, tiles, givens: solution };
  if (!givensAgree(full) || !validate(full, initialBoard(full)).solved) return null;
  if (!givens.every((g, i) => g === null || g === solution[i])) return null;
  return { tier, size, tiles, givens, solution };
}

function parseProgress(data: Record<string, unknown>, puzzle: Puzzle): Progress | null {
  const { walls, solved } = data;
  if (typeof solved !== 'boolean' || !Array.isArray(walls) || !walls.every(isWall)) return null;
  return wallsFit(puzzle, walls) ? { walls, solved } : null;
}

/** The object stored under `key`, or null. Throws on bad JSON, which `guard` turns into its fallback. */
function readObject(b: Backend, key: string): Record<string, unknown> | null {
  const raw = b.getItem(key);
  const data: unknown = raw === null ? null : JSON.parse(raw);
  return isObject(data) ? data : null;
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
        const data = readObject(b, gameKey(date, tier));
        const puzzle = data && parsePuzzle(data.puzzle, tier);
        const progress = puzzle && parseProgress(data, puzzle);
        return puzzle && progress && { puzzle, ...progress };
      }),
    save: (date, tier, saved) => guard(undefined, (b) => b.setItem(gameKey(date, tier), JSON.stringify({ puzzle: saved.puzzle, walls: saved.walls, solved: saved.solved }))),
    prune: (date) =>
      guard(undefined, (b) => {
        const keep = `${PREFIX}${date}:`;
        const stale: string[] = [];
        for (let i = 0; i < b.length; i++) {
          const k = b.key(i);
          if (k !== null && k.startsWith(PREFIX) && k !== TIER_KEY && k !== SHARED_KEY && k !== NIGHTMARE_KEY && !k.startsWith(keep)) stale.push(k);
        }
        for (const k of stale) b.removeItem(k);
      }),
    loadShared: (code, puzzle) =>
      guard(null, (b) => {
        const data = readObject(b, SHARED_KEY);
        return data && data.code === code ? parseProgress(data, puzzle) : null;
      }),
    saveShared: (code, progress) => guard(undefined, (b) => b.setItem(SHARED_KEY, JSON.stringify({ code, walls: progress.walls, solved: progress.solved }))),
    lastTier: () =>
      guard(null, (b) => {
        const t = b.getItem(TIER_KEY);
        return isTier(t) ? t : null;
      }),
    setLastTier: (tier) => guard(undefined, (b) => b.setItem(TIER_KEY, tier)),
    nightmareUnlocked: () => guard(false, (b) => b.getItem(NIGHTMARE_KEY) === '1'),
    unlockNightmare: () => guard(undefined, (b) => b.setItem(NIGHTMARE_KEY, '1')),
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
