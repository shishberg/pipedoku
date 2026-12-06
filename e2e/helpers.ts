import { expect, test as base, type Browser, type BrowserContext, type BrowserContextOptions, type CDPSession, type Locator, type Page } from '@playwright/test';
import type { DailyPuzzle, Puzzle } from '../src/engine/puzzle';
import type { TierId } from '../src/engine/tiers';
import { gameKey, NIGHTMARE_KEY, SHARED_KEY } from '../src/game/storage';
import { cellsFitting, must, openCells } from './puzzle';

/** The Vite mode the e2e server and the screenshot script run in; it is not `development`, so the dev date control stays off. */
export const E2E_MODE = 'e2e';

/** The day every e2e test plays. It is on or after the current generator version's first day. */
export const PINNED_DATE = '2026-12-10';
const PINNED_TIME = new Date(`${PINNED_DATE}T09:00:00`);

/** The window of the specs that do not set their own. */
export const DESKTOP = { width: 1280, height: 1000 };

const CLIPBOARD = { permissions: ['clipboard-read', 'clipboard-write'], viewport: DESKTOP };

/** A browser context whose clock is fixed to the pinned day. Timers still run. */
export async function pinnedContext(browser: Browser, options?: BrowserContextOptions): Promise<BrowserContext> {
  const context = await browser.newContext(options);
  await context.clock.setFixedTime(PINNED_TIME);
  return context;
}

/**
 * Playwright's `test`, with every test's browser context pinned to the pinned day, and two more pages for the share specs: a page that can use the
 * clipboard, and a page in a second context with its own storage. Both close when the test ends, whether it passed or not.
 */
export const test = base.extend<{ clipboardPage: Page; freshPage: Page }>({
  context: async ({ context }, use) => {
    await context.clock.setFixedTime(PINNED_TIME);
    await use(context);
  },
  clipboardPage: async ({ browser }, use) => {
    const context = await pinnedContext(browser, CLIPBOARD);
    await use(await context.newPage());
    await context.close();
  },
  freshPage: async ({ browser }, use) => {
    const context = await pinnedContext(browser, { viewport: DESKTOP });
    await use(await context.newPage());
    await context.close();
  },
});

/** Replaces the page's timers with Playwright's clock, which then runs from the pinned day and moves only when told to. Call before `goto`. */
export const installClock = (page: Page): Promise<void> => page.clock.install({ time: PINNED_TIME });

export const board = (page: Page): Locator => page.locator('[data-board]');
export const cell = (page: Page, i: number): Locator => page.locator(`[data-art] g[data-cell="${i}"][data-view]`);
export const gridcell = (page: Page, i: number): Locator => page.locator(`[data-gridcell="${i}"]`);
export const slot = (page: Page, i: number): Locator => page.locator(`[data-slot="${i}"]`);
export const hit = (page: Page, i: number, dir = 0): Locator => page.locator(`[data-hit][data-cell="${i}"][data-dir="${dir}"]`);
export const armOf = (page: Page, cell: number, dir: number): Locator => page.locator(`[data-art] g[data-cell="${cell}"] [data-arm][data-dir="${dir}"]`);
export const tierButton = (page: Page, tier: string): Locator => page.locator(`[data-value="${tier}"]`);
export const badge = (page: Page, tier: string): Locator => page.locator(`[data-value="${tier}"] [data-badge]`);
export const menu = (page: Page): Locator => page.locator('[role="menu"]');
/** The right-click menu's item for a tile. */
export const menuItem = (page: Page, tile: number): Locator => page.locator(`[role="menuitem"]:has([data-tile="${tile}"])`);
export const dropTarget = (page: Page): Locator => page.locator('[data-drop-target]');

/** The tile a slot shows. */
export const slotTile = async (page: Page, i: number): Promise<string> => must((await slot(page, i).locator('[data-tile]').getAttribute('data-tile')) ?? undefined, `tile in slot ${i}`);

export const expectTile = (page: Page, i: number, tile: number | string): Promise<void> => expect(cell(page, i).locator('[data-tile]')).toHaveAttribute('data-tile', String(tile));

/** The order of the hotbar's tiles, as drawn. */
export const hotbarOrder = (page: Page): Promise<number[]> =>
  page.locator('[data-slot] [data-tile]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-tile'))));


/** Waits for the board and returns the stored puzzle of a tier on a day, which is the pinned day unless given. */
export async function savedPuzzle(page: Page, tier: TierId = 'easy', date = PINNED_DATE): Promise<DailyPuzzle> {
  await board(page).waitFor();
  const handle = await page.waitForFunction((key) => localStorage.getItem(key), gameKey(date, tier));
  return JSON.parse((await handle.jsonValue()) as string).puzzle as DailyPuzzle;
}

/** The shared game's saved slot. */
export const sharedSlot = (page: Page): Promise<{ code: string; walls: string[]; solved: boolean }> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SHARED_KEY);

/** Unlocks Nightmare in this page's storage from its first load on, the way a player who solved Expert has it. Call before `goto`. */
export const unlockNightmare = async (page: Page): Promise<void> => void (await page.addInitScript((key) => localStorage.setItem(key, '1'), NIGHTMARE_KEY));

/** Opens the game, optionally on another tier (unlocking Nightmare first), and returns that tier's puzzle once it is stored. */
export async function openGame(page: Page, tier: TierId = 'easy'): Promise<DailyPuzzle> {
  if (tier === 'nightmare') await unlockNightmare(page);
  await page.goto('/');
  if (tier !== 'easy') await tierButton(page, tier).click();
  return savedPuzzle(page, tier);
}

/** Open cells of a hotbar slot's tile, at least two of them. */
export async function slotCells(page: Page, p: Puzzle, slotIndex: number): Promise<[number, number, ...number[]]> {
  const tile = must((await hotbarOrder(page))[slotIndex], `slot ${slotIndex}`);
  const [a, b, ...rest] = cellsFitting(p, tile);
  return [must(a, `open cell that slot ${slotIndex}'s tile ${tile} fits`), must(b, `second open cell that slot ${slotIndex}'s tile ${tile} fits`), ...rest];
}

/** Taps each of the cells with the tile that solves it, selecting its slot first. Stops when the board locks, which can happen before the last cell. */
export async function fill(page: Page, puzzle: DailyPuzzle, cells: number[]): Promise<void> {
  const order = await hotbarOrder(page);
  for (const i of cells) {
    const tile = must(puzzle.solution[i], `solution for cell ${i}`);
    const at = order.indexOf(tile);
    if (at < 0) throw new Error(`The hotbar has no tile ${tile} for cell ${i}.`);
    const wanted = slot(page, at);
    if ((await wanted.getAttribute('aria-pressed')) !== 'true') await wanted.click();
    if ((await page.locator('[data-hit]').count()) === 0) break;
    await hit(page, i).click();
  }
}

export const solve = (page: Page, puzzle: DailyPuzzle): Promise<void> => fill(page, puzzle, openCells(puzzle));

/** Waits until the locator stops moving: two reads of its box in a row agree. The stage sizes the board and hotbar after its first measurement. */
export async function settle(locator: Locator): Promise<void> {
  let last = '';
  await expect
    .poll(async () => {
      const now = JSON.stringify(await locator.boundingBox());
      const stable = now === last;
      last = now;
      return stable;
    })
    .toBe(true);
}

export interface Point {
  x: number;
  y: number;
}

/** A point inside a cell's north triangle: hit zones all lie there or in the other three, and the middle is ambiguous. */
export async function cellPoint(page: Page, i: number): Promise<Point> {
  const box = await gridcell(page, i).boundingBox();
  if (!box) throw new Error(`cell ${i} has no box`);
  return { x: box.x + box.width / 2, y: box.y + box.height * 0.25 };
}

export async function centre(locator: Locator): Promise<Point> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('no box');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Presses the mouse at `from` and moves to `to`, leaving the button down so the drag can be inspected. */
export async function hold(page: Page, from: Point, to: Point): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
}

export async function mouseDrag(page: Page, from: Point, to: Point): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 3, from.y + 3);
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

export async function touchDrag(cdp: CDPSession, from: Point, to: Point): Promise<void> {
  const send = (type: string, p?: Point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] } as never);
  await send('touchStart', from);
  for (let i = 1; i <= 8; i++) {
    await send('touchMove', { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 });
  }
  await send('touchEnd');
}
