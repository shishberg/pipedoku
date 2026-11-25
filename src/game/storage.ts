import type { Puzzle } from '../engine/generator';
import { TIER_IDS, type TierId } from '../engine/tiers';
import { getModel } from '../engine/model';
import { DIRS, hasArm, opposite, rotate, type Tile } from '../engine/tiles';
import { givensAgree, isWall, type Walls } from '../engine/board';
import { validate } from '../engine/validate';
import { encodeShare, type ShareOrigin } from './share';

export interface Saved {
  puzzle: Puzzle;
  walls: Walls;
  solved: boolean;
}

/** The game opened from a share link. It is one slot, whatever day or tier the link came from. */
export interface SavedShared {
  puzzle: Puzzle;
  origin: ShareOrigin;
  walls: Walls;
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
  /** The saved walls and solved flag when the slot's start code is `code`, the code of `puzzle`. Skips decoding the slot, since the caller already has the puzzle. */
  loadSharedFor(code: string, puzzle: Puzzle): { walls: Walls; solved: boolean } | null;
  /** Replaces the shared slot. */
  saveShared(saved: SavedShared): void;
  lastTier(): TierId | null;
  setLastTier(tier: TierId): void;
}

const PREFIX = 'pipedoku:v1:';
const TIER_KEY = `${PREFIX}tier`;
const SHARED_KEY = `${PREFIX}shared`;
const gameKey = (date: string, tier: TierId): string => `${PREFIX}${date}:${tier}`;

const isTier = (v: unknown): v is TierId => TIER_IDS.includes(v as TierId);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isTile = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 16;

const MIN_SIZE = 4;
const MAX_SIZE = 12;

/** True when `tiles` is a sorted list of distinct tiles that contains every rotation of each of its tiles. */
const isTileSet = (tiles: readonly number[]): boolean =>
  tiles.every((t, i) => isTile(t) && (i === 0 || tiles[i - 1]! < t) && [1, 2, 3].every((k) => tiles.includes(rotate(t, k))));

/** True when `solution` fills every row and column with each tile once and the arms of neighbouring cells match, wrapping at the edges. */
function isSolvedGrid(size: number, tiles: readonly Tile[], solution: readonly Tile[]): boolean {
  const m = getModel(size, tiles);
  if (!solution.every((t) => m.tileIndex[t]! >= 0)) return false;
  if (!m.lines.every((cells) => new Set(Array.from(cells, (c) => solution[c])).size === size)) return false;
  return solution.every((t, cell) => DIRS.every((d) => hasArm(t, d) === hasArm(solution[m.neighbour[cell * 4 + d]!]!, opposite(d))));
}

/**
 * A saved puzzle is kept for its date when it is a valid puzzle on its own terms, whatever the tier's spec is now.
 * A tier change therefore takes effect from the next day for anyone who already loaded today's puzzle.
 */
function parsePuzzle(v: unknown, tier: TierId): Puzzle | null {
  if (!isObject(v) || v.tier !== tier) return null;
  const { size, tiles, givens, solution } = v;
  if (typeof size !== 'number' || !Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE) return null;
  const cells = size ** 2;
  if (!Array.isArray(tiles) || tiles.length !== size || !tiles.every(isTile) || !isTileSet(tiles)) return null;
  if (!Array.isArray(givens) || givens.length !== cells || !givens.every((g) => g === null || isTile(g))) return null;
  if (!Array.isArray(solution) || solution.length !== cells || !solution.every(isTile)) return null;
  if (!isSolvedGrid(size, tiles, solution)) return null;
  if (!givens.every((g, i) => g === null || g === solution[i])) return null;
  const puzzle: Puzzle = { tier, size, tiles, givens, solution };
  return givensAgree(puzzle) ? puzzle : null;
}

function parseSaved(raw: string, tier: TierId): Saved | null {
  const data: unknown = JSON.parse(raw);
  if (!isObject(data) || typeof data.solved !== 'boolean' || !Array.isArray(data.walls) || !data.walls.every(isWall)) return null;
  const puzzle = parsePuzzle(data.puzzle, tier);
  if (puzzle === null || !validate(puzzle, data.walls).compatible) return null;
  return { puzzle, walls: data.walls, solved: data.solved };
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
          if (k !== null && k.startsWith(PREFIX) && k !== TIER_KEY && k !== SHARED_KEY && !k.startsWith(keep)) stale.push(k);
        }
        for (const k of stale) b.removeItem(k);
      }),
    loadSharedFor: (code, puzzle) =>
      guard(null, (b) => {
        const raw = b.getItem(SHARED_KEY);
        if (raw === null) return null;
        try {
          const data: unknown = JSON.parse(raw);
          if (!isObject(data) || data.code !== code || typeof data.solved !== 'boolean') return null;
          if (!Array.isArray(data.walls) || !data.walls.every(isWall) || !validate(puzzle, data.walls).compatible) return null;
          return { walls: data.walls, solved: data.solved };
        } catch {
          return null;
        }
      }),
    saveShared: (saved) =>
      guard(undefined, (b) =>
        b.setItem(SHARED_KEY, JSON.stringify({ code: encodeShare({ puzzle: saved.puzzle, origin: saved.origin }), walls: saved.walls, solved: saved.solved })),
      ),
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
