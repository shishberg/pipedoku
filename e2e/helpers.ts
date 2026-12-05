import { canPlace, fixedWalls, initialBoard, modelOf, nextWall, wallIndex } from '../src/engine/board';
import { tileFits } from '../src/engine/fit';
import type { Puzzle } from '../src/engine/generator';
import type { Dir } from '../src/engine/tiles';
import { test as base, type Browser, type BrowserContext, type BrowserContextOptions, type CDPSession, type Locator, type Page } from '@playwright/test';

/** The Vite mode the e2e server and the screenshot script run in; it is not `development`, so the dev date control stays off. */
export const E2E_MODE = 'e2e';

/** The day every e2e test plays. It is on or after the current generator version's first day. */
export const PINNED_DATE = '2026-12-10';
const PINNED_TIME = new Date(`${PINNED_DATE}T09:00:00`);

/** A browser context whose clock is fixed to the pinned day. Timers still run. */
export async function pinnedContext(browser: Browser, options?: BrowserContextOptions): Promise<BrowserContext> {
  const context = await browser.newContext(options);
  await context.clock.setFixedTime(PINNED_TIME);
  return context;
}

/** Playwright's `test`, with every test's browser context pinned to the pinned day. */
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.clock.setFixedTime(PINNED_TIME);
    await use(context);
  },
});

export interface StoredPuzzle {
  givens: (number | null)[];
  solution: number[];
  tiles: number[];
}

/** What the helpers need of a puzzle; a puzzle opened from a share link has no solution. */
export type PuzzleShape = Omit<StoredPuzzle, 'solution'>;

export const board = (page: Page): Locator => page.locator('[data-board]');
export const cell = (page: Page, i: number): Locator => page.locator(`[data-art] g[data-cell="${i}"][data-view]`);
export const slot = (page: Page, i: number): Locator => page.locator(`[data-slot="${i}"]`);
export const hit = (page: Page, i: number, dir = 0): Locator => page.locator(`[data-hit][data-cell="${i}"][data-dir="${dir}"]`);

/** Waits for the board and returns the stored puzzle of a tier. */
export async function savedPuzzle(page: Page, tier = 'easy'): Promise<StoredPuzzle> {
  await board(page).waitFor();
  const handle = await page.waitForFunction((t) => {
    const key = Object.keys(localStorage).find((k) => k.endsWith(`:${t}`) && k !== 'pipedoku:v1:tier');
    return key ? localStorage.getItem(key) : null;
  }, tier);
  const raw = (await handle.jsonValue()) as string;
  return JSON.parse(raw).puzzle as StoredPuzzle;
}

export const openCells = (p: PuzzleShape): number[] => p.givens.flatMap((g, i) => (g === null ? [i] : []));

const asPuzzle = (p: PuzzleShape): Puzzle => ({ ...p, tier: 'easy', size: Math.sqrt(p.givens.length) });

/** The neighbour of a cell across the wrapped edge in a direction. */
export const neighbourOf = (p: PuzzleShape, cell: number, dir: number): number => modelOf(asPuzzle(p)).neighbour[cell * 4 + dir]!;

export const placeable = (p: PuzzleShape, cell: number, tile: number): boolean => canPlace(asPuzzle(p), cell, tile);

/** True when the tile fits the cell on the board as it starts, with only the givens set. */
export const fitsAtStart = (p: PuzzleShape, cell: number, tile: number): boolean => tileFits(asPuzzle(p), initialBoard(asPuzzle(p)), cell, tile);

/** The right-click menu's item for a tile. */
export const menuItem = (page: Page, tile: number): Locator => page.locator(`[role="menuitem"]:has([data-tile="${tile}"])`);

export interface WallRef {
  cell: number;
  dir: number;
  /** The neighbour sharing the wall, and the side of it the wall is on. */
  other: number;
  otherDir: number;
  /** Index in the board's walls. */
  index: number;
}

const wallsOf = (p: PuzzleShape, fixed: boolean): WallRef[] => {
  const puzzle = asPuzzle(p);
  const m = modelOf(puzzle);
  const isFixed = fixedWalls(puzzle);
  return openCells(p).flatMap((cell) =>
    ([0, 1, 2, 3] as const)
      .map((dir) => ({ cell, dir, other: m.neighbour[cell * 4 + dir]!, otherDir: (dir + 2) & 3, index: wallIndex(m, cell, dir) }))
      .filter((w) => (isFixed[w.index] !== null) === fixed),
  );
};

/** True when a first click on a wall makes it a pipe. The puzzle's tile set can rule pipe out for a wall beside fixed walls, and then the click gives none. */
const firstClickIsPipe = (p: PuzzleShape, w: WallRef): boolean => nextWall(asPuzzle(p), initialBoard(asPuzzle(p)), w.cell, w.dir as Dir) === 'pipe';

/** Walls of open cells that no given touches, so clicking one changes both cells, and whose first click makes a pipe. */
export const softWalls = (p: PuzzleShape): WallRef[] => wallsOf(p, false).filter((w) => firstClickIsPipe(p, w));
/** Walls of open cells that a given fixes. */
export const fixedWallsOf = (p: PuzzleShape): WallRef[] => wallsOf(p, true);
export const fixedCount = (p: PuzzleShape, cell: number): number => fixedWallsOf(p).filter((w) => w.cell === cell).length;

/** The order of the hotbar's tiles, as drawn. */
export const hotbarOrder = (page: Page): Promise<number[]> =>
  page.locator('[data-slot] [data-tile]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-tile'))));

/** Open cells a given hotbar slot's tile can be dropped on. */
export async function cellsFor(page: Page, p: PuzzleShape, slotIndex: number): Promise<number[]> {
  const tile = (await hotbarOrder(page))[slotIndex]!;
  const cells = openCells(p).filter((c) => placeable(p, c, tile));
  if (cells.length < 2) throw new Error(`slot ${slotIndex} fits fewer than two cells`);
  return cells;
}

export const armOf = (page: Page, cell: number, dir: number): Locator => page.locator(`[data-art] g[data-cell="${cell}"] [data-arm][data-dir="${dir}"]`);

/** A point inside a cell's north triangle: hit zones all lie there or in the other three, and the middle is ambiguous. */
export async function cellPoint(page: Page, i: number): Promise<{ x: number; y: number }> {
  const box = await page.locator(`[data-gridcell="${i}"]`).boundingBox();
  if (!box) throw new Error(`cell ${i} has no box`);
  return { x: box.x + box.width / 2, y: box.y + box.height * 0.25 };
}

export async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('no box');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export async function mouseDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 3, from.y + 3);
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

export async function touchDrag(cdp: CDPSession, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  const send = (type: string, p?: { x: number; y: number }) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] } as never);
  await send('touchStart', from);
  for (let i = 1; i <= 8; i++) {
    await send('touchMove', { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 });
  }
  await send('touchEnd');
}
