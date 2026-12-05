import type { Grid } from './puzzle';
import { type Tile, DIRS } from './tiles';

/** Precomputed topology and tile masks shared by the solver and the grader. */
export interface Model {
  size: number;
  cells: number;
  tiles: readonly Tile[];
  /** Candidate mask with every tile set. */
  full: number;
  /** neighbour[cell * 4 + dir] is the wrapped neighbour cell. */
  neighbour: Int32Array;
  /** withArm[d]: mask of tile indices with arm d. */
  withArm: Uint16Array;
  withoutArm: Uint16Array;
  /** Rows first, then columns; each line lists its cells. */
  lines: Int32Array[];
  /** For each cell, the cells sharing its row or column, excluding itself. */
  peers: Int32Array[];
  tileIndex: Int8Array;
}

/** Wrapped neighbours of each cell: `neighbour[cell * 4 + dir]`. Independent of the tile set. */
export function neighbourTable(size: number): Int32Array {
  const neighbour = new Int32Array(size * size * 4);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      neighbour[i * 4] = ((r + size - 1) % size) * size + c;
      neighbour[i * 4 + 1] = r * size + ((c + 1) % size);
      neighbour[i * 4 + 2] = ((r + 1) % size) * size + c;
      neighbour[i * 4 + 3] = r * size + ((c + size - 1) % size);
    }
  }
  return neighbour;
}

export function buildModel(size: number, tiles: readonly Tile[]): Model {
  const cells = size * size;
  if (tiles.length !== size) throw new Error(`a ${size}x${size} grid needs ${size} tiles, got ${tiles.length}`);
  const k = tiles.length;
  const neighbour = neighbourTable(size);
  const withArm = new Uint16Array(4);
  const withoutArm = new Uint16Array(4);
  const full = (1 << k) - 1;
  for (const d of DIRS) {
    tiles.forEach((t, i) => {
      if (t & (1 << d)) withArm[d]! |= 1 << i;
      else withoutArm[d]! |= 1 << i;
    });
  }
  const lines: Int32Array[] = [];
  for (let r = 0; r < size; r++) lines.push(Int32Array.from({ length: size }, (_, c) => r * size + c));
  for (let c = 0; c < size; c++) lines.push(Int32Array.from({ length: size }, (_, r) => r * size + c));
  const peers: Int32Array[] = [];
  for (let i = 0; i < cells; i++) {
    const r = Math.floor(i / size);
    const c = i % size;
    const ps: number[] = [];
    for (const j of lines[r]!) if (j !== i) ps.push(j);
    for (const j of lines[size + c]!) if (j !== i) ps.push(j);
    peers.push(Int32Array.from(ps));
  }
  const tileIndex = new Int8Array(16).fill(-1);
  tiles.forEach((t, i) => (tileIndex[t] = i));
  return { size, cells, tiles, full, neighbour, withArm, withoutArm, lines, peers, tileIndex };
}

/** Candidate masks from givens, or null when a given is not in the tile set. */
export function initialCandidates(m: Model, givens: readonly (Tile | null)[]): Uint16Array | null {
  const cands = new Uint16Array(m.cells).fill(m.full);
  for (let i = 0; i < m.cells; i++) {
    const g = givens[i];
    if (g === null || g === undefined) continue;
    const idx = m.tileIndex[g]!;
    if (idx < 0) return null;
    cands[i] = 1 << idx;
  }
  return cands;
}

export const lowestBitIndex = (mask: number): number => 31 - Math.clz32(mask & -mask);

/**
 * Mask the neighbour across direction d must fit when every candidate in `mask` agrees on that arm,
 * or -1 when they disagree and nothing is forced.
 */
export function neighbourFit(m: Model, mask: number, d: number): number {
  const od = (d + 2) & 3;
  if ((mask & m.withArm[d]!) === 0) return m.withoutArm[od]!;
  if ((mask & m.withoutArm[d]!) === 0) return m.withArm[od]!;
  return -1;
}

const modelCache = new Map<string, Model>();

/** Cached model for a size and tile set. */
export function getModel({ size, tiles }: Grid): Model {
  const key = `${size}:${tiles.join(',')}`;
  let m = modelCache.get(key);
  if (!m) {
    m = buildModel(size, tiles);
    modelCache.set(key, m);
  }
  return m;
}
