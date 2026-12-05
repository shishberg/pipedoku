/** Edge length of a board cell in the board's SVG units. */
export const CELL = 100;

/** The top-left corner of a cell on a board `size` cells wide, in board units. */
export const cellOrigin = (cell: number, size: number): { x: number; y: number } => ({
  x: (cell % size) * CELL,
  y: Math.floor(cell / size) * CELL,
});

/** The SVG transform that moves a cell's own 100x100 box to its place on the board. */
export const cellTransform = (cell: number, size: number): string => {
  const o = cellOrigin(cell, size);
  return `translate(${o.x} ${o.y})`;
};

interface WrapCopy {
  key: string;
  cell: number;
  /** Offset of the copy from the cell's own place, in board units. */
  x: number;
  y: number;
}

/**
 * The board repeats across its edges, so a cell on one edge also shows beyond the opposite edge. Returns each such copy of
 * a cell on a board `size` cells wide: a cell in a corner has three, one on an edge has one, any other none.
 */
export function wrapCopies(size: number): WrapCopy[] {
  const span = size * CELL;
  const copies: WrapCopy[] = [];
  for (let cell = 0; cell < size * size; cell++) {
    const col = cell % size;
    const row = Math.floor(cell / size);
    const dxs = [0, ...(col === size - 1 ? [-1] : []), ...(col === 0 ? [1] : [])];
    const dys = [0, ...(row === size - 1 ? [-1] : []), ...(row === 0 ? [1] : [])];
    for (const dx of dxs) for (const dy of dys) if (dx !== 0 || dy !== 0) copies.push({ key: `${cell}:${dx}:${dy}`, cell, x: dx * span, y: dy * span });
  }
  return copies;
}
