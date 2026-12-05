import { givensAgree, initialBoard, type Wall, type Walls } from '../engine/board';
import type { Puzzle } from '../engine/puzzle';
import { TIER_IDS, type TierId } from '../engine/tiers';
import type { Tile } from '../engine/tiles';

/**
 * Share codes encode a whole puzzle, not a seed, so a link keeps working after the generator or the tier definitions change.
 *
 * A code is base64url (no padding) of these bytes:
 *
 *     1 byte   format version (1)
 *     1 byte   grid size, 4 to 12
 *     2 bytes  tile set: bit t is set when tile t is in the set (big-endian)
 *     1 byte   origin tier code (see TIER_CODES) in the low bits, plus 0x80 when walls follow
 *     2 bytes  origin date: days since 1970-01-01 (big-endian). A date that cannot be stored (before 1970, after 2149 or unreadable) is replaced by the nearest one that can, so a wrong clock changes the label and never the link
 *     n bytes  which cells are givens: one bit per cell, cell 0 in the lowest bit of the first byte
 *     m bytes  each given's index in the sorted tile set, 4 bits each, high nibble first, a zero low nibble pads an odd count
 *     w bytes  only with walls: two walls per cell in the walls array's order, 5 base-3 digits per byte
 *              (ghost 0, pipe 1, none 2; first digit most significant; zero digits pad the last byte)
 *
 * The origin only labels the link, for example "Medium, 21 Nov 2026". It does not select a generator.
 */

export interface ShareOrigin {
  tier: TierId;
  /** Local date, YYYY-MM-DD. */
  date: string;
}

export interface Shared {
  puzzle: Puzzle;
  /** The player's walls, or null for a link to the starting puzzle. */
  walls: Walls | null;
  origin: ShareOrigin;
}

const VERSION = 1;
/** The grid sizes a puzzle may have, here and in a saved game. */
export const MIN_SIZE = 4;
export const MAX_SIZE = 12;
const HAS_WALLS = 0x80;
const HEADER = 7;
const EPOCH_MS = 0;
const MAX_DAYS = 0xfffe;
const DAY_MS = 86_400_000;
const WALL_STATES: readonly Wall[] = ['ghost', 'pipe', 'none'];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Fixed codes for the origin tier. They are stored in links, so they must never be renumbered when `TIER_IDS` changes. */
const TIER_CODES: readonly TierId[] = ['easy', 'medium', 'hard', 'expert'];

function toBase64Url(bytes: readonly number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = Math.min(4, bytes.length - i + 1);
    for (let c = 0; c < chars; c++) out += ALPHABET[(n >> (18 - 6 * c)) & 63];
  }
  return out;
}

/** Null for a character outside the alphabet or a length no byte string encodes to. */
function fromBase64Url(code: string): number[] | null {
  if (code.length % 4 === 1) return null;
  const bytes: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const ch of code) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) return null;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 255);
      acc &= (1 << bits) - 1;
    }
  }
  return bytes;
}

/** Days since 1970-01-01, clamped to what two bytes hold. An unreadable date counts as day 0. */
function dayNumber(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (m === null) return 0;
  const days = Math.floor((Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - EPOCH_MS) / DAY_MS);
  return Number.isNaN(days) ? 0 : Math.max(0, Math.min(MAX_DAYS, days));
}

function dateString(days: number): string {
  return new Date(EPOCH_MS + days * DAY_MS).toISOString().slice(0, 10);
}

/** The share code for a puzzle. With `walls` the code is for the player's current board, without it for the starting puzzle. */
export function encodeShare(input: { puzzle: Puzzle; walls?: Walls | null; origin: ShareOrigin }): string {
  const { puzzle, origin } = input;
  const walls = input.walls ?? null;
  const tierCode = TIER_CODES.indexOf(origin.tier);
  if (tierCode < 0) throw new Error(`unknown tier ${origin.tier}`);
  const cells = puzzle.size * puzzle.size;
  const mask = puzzle.tiles.reduce((m, t) => m | (1 << t), 0);
  const days = dayNumber(origin.date);
  const bytes: number[] = [VERSION, puzzle.size, mask >> 8, mask & 255, tierCode | (walls ? HAS_WALLS : 0), days >> 8, days & 255];

  const present = new Array<number>(Math.ceil(cells / 8)).fill(0);
  const indices: number[] = [];
  puzzle.givens.forEach((g, cell) => {
    if (g === null) return;
    present[cell >> 3]! |= 1 << (cell & 7);
    indices.push(puzzle.tiles.indexOf(g));
  });
  bytes.push(...present);
  for (let i = 0; i < indices.length; i += 2) bytes.push((indices[i]! << 4) | (indices[i + 1] ?? 0));

  if (walls) {
    for (let i = 0; i < walls.length; i += 5) {
      let v = 0;
      for (let j = 0; j < 5; j++) v = v * 3 + (i + j < walls.length ? WALL_STATES.indexOf(walls[i + j]!) : 0);
      bytes.push(v);
    }
  }
  return toBase64Url(bytes);
}

/**
 * The puzzle and walls a code stands for, or null when the code cannot be drawn: it is not well formed or canonical, its size or
 * length is wrong, its tile set does not have `size` tiles (the engine model needs that), or two neighbouring givens disagree on a wall.
 * Nothing else is checked: the puzzle may have no solution or many, and a wall that a given fixes takes the given's value.
 * The decoded puzzle has no `solution`.
 */
export function decodeShare(code: string): Shared | null {
  const bytes = fromBase64Url(code);
  if (bytes === null || bytes.length < HEADER) return null;
  const [version, size, maskHigh, maskLow, flags, daysHigh, daysLow] = bytes as [number, number, number, number, number, number, number];
  if (version !== VERSION || size < MIN_SIZE || size > MAX_SIZE) return null;
  const tier = TIER_CODES[flags & ~HAS_WALLS];
  if (tier === undefined || !TIER_IDS.includes(tier)) return null;
  const hasWalls = (flags & HAS_WALLS) !== 0;

  const mask = (maskHigh << 8) | maskLow;
  const tiles: Tile[] = [];
  for (let t = 0; t < 16; t++) if (mask & (1 << t)) tiles.push(t);
  if (tiles.length !== size) return null;

  const cells = size * size;
  const presentBytes = Math.ceil(cells / 8);
  if (bytes.length < HEADER + presentBytes) return null;
  const given = (cell: number): boolean => (bytes[HEADER + (cell >> 3)]! & (1 << (cell & 7))) !== 0;
  let count = 0;
  for (let cell = 0; cell < cells; cell++) if (given(cell)) count++;
  const indexEnd = HEADER + presentBytes + Math.ceil(count / 2);
  const wallEnd = indexEnd + (hasWalls ? Math.ceil((cells * 2) / 5) : 0);
  if (bytes.length !== wallEnd) return null;

  const givens: (Tile | null)[] = [];
  let n = 0;
  for (let cell = 0; cell < cells; cell++) {
    if (!given(cell)) {
      givens.push(null);
      continue;
    }
    const b = bytes[HEADER + presentBytes + (n >> 1)]!;
    const index = n % 2 === 0 ? b >> 4 : b & 15;
    if (index >= size) return null;
    givens.push(tiles[index]!);
    n++;
  }

  const origin: ShareOrigin = { tier, date: dateString((daysHigh << 8) | daysLow) };
  const puzzle: Puzzle = { tier, size, tiles, givens };
  if (!givensAgree(puzzle)) return null;

  let walls: Walls | null = null;
  if (hasWalls) {
    const decoded: Wall[] = [];
    for (let i = indexEnd; i < wallEnd; i++) {
      let v = bytes[i]!;
      if (v >= 243) return null;
      const digits: number[] = [];
      for (let j = 0; j < 5; j++) {
        digits.unshift(v % 3);
        v = Math.floor(v / 3);
      }
      for (const d of digits) decoded.push(WALL_STATES[d]!);
    }
    walls = decoded.slice(0, cells * 2);
  }

  // Padding bits must be zero, so one puzzle has one code. This compares the walls as encoded, before givens overrule them.
  if (encodeShare({ puzzle, walls, origin }) !== code) return null;
  const initial = initialBoard(puzzle);
  return { puzzle, walls: walls && walls.map((w, i) => (initial[i] === 'ghost' ? w : initial[i]!)), origin };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-21" as "21 Nov 2026". */
export function formatShareDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m! - 1]} ${y}`;
}

/** The link to a share code: the page's own address with the code as the hash, so a static host never sees it. */
export const shareUrl = (code: string, location: { origin: string; pathname: string }): string => `${location.origin}${location.pathname}#${code}`;

/** The code in a location hash, or an empty string when there is none. */
export const codeFromHash = (hash: string): string => (hash.startsWith('#') ? hash.slice(1) : hash);
