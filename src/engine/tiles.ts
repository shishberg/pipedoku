/** A tile is the set of pipe arms it has, as a 4-bit value 0..15. */
export type Tile = number;

/** Arm direction index: 0 = N, 1 = E, 2 = S, 3 = W. Clockwise. */
export type Dir = 0 | 1 | 2 | 3;

export const DIRS: readonly Dir[] = [0, 1, 2, 3];

export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

export const armBit = (d: Dir): number => 1 << d;
export const opposite = (d: Dir): Dir => ((d + 2) & 3) as Dir;
export const hasArm = (t: Tile, d: Dir): boolean => (t & (1 << d)) !== 0;

/** Rotates clockwise by `steps` quarter turns. */
export function rotate(t: Tile, steps = 1): Tile {
  const s = ((steps % 4) + 4) % 4;
  return ((t << s) | (t >> (4 - s))) & 15;
}

/** The tile reflected across the main diagonal: north and west swap, south and east swap. */
export const transpose = (t: Tile): Tile => (hasArm(t, 0) ? W : 0) | (hasArm(t, 3) ? N : 0) | (hasArm(t, 1) ? S : 0) | (hasArm(t, 2) ? E : 0);

export const TILE_CLASSES = ['empty', 'cross', 'stub', 'straight', 'L', 'T'] as const;
export type TileClass = (typeof TILE_CLASSES)[number];

export function tileClass(t: Tile): TileClass {
  switch (t) {
    case 0:
      return 'empty';
    case 15:
      return 'cross';
    case 5:
    case 10:
      return 'straight';
    default:
      switch (popcount(t)) {
        case 1:
          return 'stub';
        case 2:
          return 'L';
        default:
          return 'T';
      }
  }
}

/** The colour a tile is drawn in. Empty and cross share one; every other class has its own. */
export type TileColour = 'violet' | 'coral' | 'green' | 'teal' | 'blue';

const CLASS_COLOURS: Record<TileClass, TileColour> = {
  empty: 'violet',
  cross: 'violet',
  stub: 'coral',
  straight: 'green',
  L: 'teal',
  T: 'blue',
};

export const tileColour = (t: Tile): TileColour => CLASS_COLOURS[tileClass(t)];

const DIR_WORDS = ['north', 'east', 'south', 'west'];

/** A short spoken name: the class, then the arms for every class that has some but not all, for example "L, east and south". */
export function tileLabel(t: Tile): string {
  const cls = tileClass(t);
  if (cls === 'empty' || cls === 'cross') return cls;
  const arms = DIRS.filter((d) => hasArm(t, d)).map((d) => DIR_WORDS[d]!);
  const list = arms.length > 1 ? `${arms.slice(0, -1).join(', ')} and ${arms.at(-1)}` : arms[0]!;
  return `${cls}, ${list}`;
}

/** Set bits in a 16-bit value. */
export function popcount(x: number): number {
  x -= (x >>> 1) & 0x5555;
  x = (x & 0x3333) + ((x >>> 2) & 0x3333);
  x = (x + (x >>> 4)) & 0x0f0f;
  return (x + (x >>> 8)) & 0x1f;
}

/** The distinct rotations of a tile, starting with the tile itself. */
export function rotations(t: Tile): Tile[] {
  const out: Tile[] = [];
  for (let i = 0; i < 4; i++) {
    const r = rotate(t, i);
    if (!out.includes(r)) out.push(r);
  }
  return out;
}

/** All tiles in the given classes, sorted ascending. */
export function tilesOfClasses(classes: readonly TileClass[]): Tile[] {
  const out: Tile[] = [];
  for (let t = 0; t < 16; t++) if (classes.includes(tileClass(t))) out.push(t);
  return out;
}
