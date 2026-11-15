import type { CDPSession, Locator, Page } from '@playwright/test';

export interface StoredPuzzle {
  givens: (number | null)[];
  solution: number[];
  tiles: number[];
}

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

export const openCells = (p: StoredPuzzle): number[] => p.givens.flatMap((g, i) => (g === null ? [i] : []));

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
