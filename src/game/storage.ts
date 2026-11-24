import type { Puzzle } from '../engine/generator';
import { TIERS, TIER_IDS, tierTileSets, type TierId } from '../engine/tiers';
import { givensAgree, isWall, type Walls } from '../engine/board';
import { validate } from '../engine/validate';
import { decodeShare, encodeShare, type ShareOrigin } from './share';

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
  /** The saved shared game, or null when there is none or it cannot be trusted. */
  loadShared(): SavedShared | null;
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

function parsePuzzle(v: unknown, tier: TierId): Puzzle | null {
  if (!isObject(v) || v.tier !== tier) return null;
  const { size, tiles, givens, solution } = v;
  const spec = TIERS[tier];
  if (size !== spec.size) return null;
  const cells = (size as number) ** 2;
  if (!Array.isArray(tiles)) return null;
  const expected = tierTileSets(tier).find((e) => tiles.length === e.length && tiles.every((t, i) => t === e[i]));
  if (expected === undefined) return null;
  if (!Array.isArray(givens) || givens.length !== cells || !givens.every((g) => g === null || isTile(g))) return null;
  if (!Array.isArray(solution) || solution.length !== cells || !solution.every(isTile)) return null;
  const puzzle: Puzzle = { tier, size: spec.size, tiles: expected, givens, solution };
  return givensAgree(puzzle) ? puzzle : null;
}

function parseSaved(raw: string, tier: TierId): Saved | null {
  const data: unknown = JSON.parse(raw);
  if (!isObject(data) || typeof data.solved !== 'boolean' || !Array.isArray(data.walls) || !data.walls.every(isWall)) return null;
  const puzzle = parsePuzzle(data.puzzle, tier);
  if (puzzle === null || !validate(puzzle, data.walls).compatible) return null;
  return { puzzle, walls: data.walls, solved: data.solved };
}

/** The slot holds the start code (so it is checked like any link), the walls and the solved flag. */
function parseSavedShared(raw: string): SavedShared | null {
  const data: unknown = JSON.parse(raw);
  if (!isObject(data) || typeof data.code !== 'string' || typeof data.solved !== 'boolean') return null;
  if (!Array.isArray(data.walls) || !data.walls.every(isWall)) return null;
  const start = decodeShare(data.code);
  if (start === null || start.walls !== null || !validate(start.puzzle, data.walls).compatible) return null;
  return { puzzle: start.puzzle, origin: start.origin, walls: data.walls, solved: data.solved };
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
    loadShared: () =>
      guard(null, (b) => {
        const raw = b.getItem(SHARED_KEY);
        if (raw === null) return null;
        try {
          return parseSavedShared(raw);
        } catch {
          return null;
        }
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
