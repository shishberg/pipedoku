import type { Game } from '../game/game';
import type { Dir, Tile } from '../engine/tiles';

const ARROW_DIR: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
const SHORTCUTS = 'ArrowUp ArrowRight ArrowDown ArrowLeft Shift+ArrowUp Shift+ArrowRight Shift+ArrowDown Shift+ArrowLeft Backspace Delete';

/** The grid's `aria-keyshortcuts`: the arrow and delete keys, and the digit keys that place a tile (1 to 9, then 0 for the tenth). */
export const keyShortcuts = (tileCount: number): string =>
  [SHORTCUTS, ...Array.from({ length: Math.min(tileCount, 10) }, (_, i) => String((i + 1) % 10))].join(' ');

/**
 * The keyboard on a focused cell: arrows move focus, Shift+arrow cycles that wall, Backspace and Delete clear the cell, and a digit
 * places the hotbar's tile of that number (`tiles` is in hotbar order).
 */
export function onCellKeydown(e: KeyboardEvent, cell: number, game: Game, tiles: readonly Tile[], moveFocus: (from: number, dir: Dir) => void): void {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const dir = ARROW_DIR[e.key];
  if (dir !== undefined) {
    e.preventDefault();
    if (e.shiftKey) game.cycleWall(cell, dir);
    else moveFocus(cell, dir);
  } else if (e.key === 'Backspace' || e.key === 'Delete') {
    e.preventDefault();
    game.clearCell(cell);
  } else if (/^[0-9]$/.test(e.key)) {
    const tile = tiles[(Number(e.key) + 9) % 10];
    if (tile !== undefined) {
      e.preventDefault();
      game.placeTile(cell, tile);
    }
  }
}
