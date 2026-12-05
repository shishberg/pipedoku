import { expect, type Page } from '@playwright/test';
import { initialBoard } from '../src/engine/board';
import { codeFromHash, decodeShare } from '../src/game/share';
import { board, hit, openGame, sharedSlot, test } from './helpers';
import { softWall, softWalls } from './puzzle';

/** Every cell's view, finished tile and arm states: what the player sees of the board. */
const snapshot = (page: Page): Promise<string[]> =>
  page.locator('[data-art] g[data-cell][data-view]').evaluateAll((els) =>
    els.map((e) =>
      [
        e.getAttribute('data-cell'),
        e.getAttribute('data-view'),
        e.querySelector('[data-tile]')?.getAttribute('data-tile') ?? '-',
        [...e.querySelectorAll('[data-arm]')].map((a) => `${a.getAttribute('data-dir')}${a.getAttribute('data-state')}`).join(','),
      ].join('|'),
    ),
  );

/** Opens the share menu, chooses an item and returns the link that reached the clipboard. */
async function copyLink(page: Page, kind: 'start' | 'current'): Promise<string> {
  await page.getByRole('button', { name: 'Share link' }).click();
  await page.locator(`[data-share-item="${kind}"]`).click();
  await expect(page.locator('[data-copied]')).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

/** Opens the game and changes a few walls on open cells. */
async function play(page: Page): Promise<void> {
  const walls = softWalls(await openGame(page)).slice(0, 12);
  for (const w of walls.filter((_, i) => i % 3 === 0)) await hit(page, w.cell, w.dir).click();
  for (const w of walls.filter((_, i) => i % 3 === 1)) {
    await hit(page, w.cell, w.dir).click();
    await hit(page, w.cell, w.dir).click();
  }
}

test('a current-board link opens the same board in a fresh browser context, and the address shows the start link', async ({ clipboardPage, freshPage, baseURL }) => {
  await play(clipboardPage);
  const before = await snapshot(clipboardPage);
  expect(before.some((c) => c.includes('pipe'))).toBe(true);
  const link = await copyLink(clipboardPage, 'current');
  expect(link.startsWith(`${baseURL}/#`)).toBe(true);

  await freshPage.goto(link);
  await board(freshPage).waitFor();
  expect(await snapshot(freshPage)).toEqual(before);
  await expect(freshPage.locator('[data-shared-label]')).toContainText('Shared · Easy');
  await expect(freshPage.locator('[data-value][aria-pressed="true"]')).toHaveCount(0);

  // The address shows the start link, so a reload does not reapply the walls.
  const saved = await sharedSlot(freshPage);
  expect(new URL(freshPage.url()).hash).toBe(`#${saved.code}`);
  expect(decodeShare(saved.code)?.walls).toBeNull();
});

test('a start link opens with only the givens set', async ({ clipboardPage, freshPage }) => {
  await play(clipboardPage);
  await freshPage.goto(await copyLink(clipboardPage, 'start'));
  await board(freshPage).waitFor();
  const saved = await sharedSlot(freshPage);
  const shared = decodeShare(saved.code)!;
  expect(saved.walls).toEqual([...initialBoard(shared.puzzle)]);
  const givens = shared.puzzle.givens.filter((g) => g !== null).length;
  await expect(freshPage.locator('[data-art] [data-view="given"]')).toHaveCount(givens);
});

test('reloading a shared puzzle keeps the progress made on it', async ({ clipboardPage, freshPage }) => {
  await play(clipboardPage);
  await freshPage.goto(await copyLink(clipboardPage, 'current'));
  await board(freshPage).waitFor();
  const puzzle = decodeShare(codeFromHash(new URL(freshPage.url()).hash))!.puzzle;
  const extra = softWall(puzzle);
  const beforeEdit = await snapshot(freshPage);
  await hit(freshPage, extra.cell, extra.dir).click();
  const afterEdit = await snapshot(freshPage);
  expect(afterEdit).not.toEqual(beforeEdit);
  await freshPage.reload();
  await board(freshPage).waitFor();
  expect(await snapshot(freshPage)).toEqual(afterEdit);
  await expect(freshPage.locator('[data-shared-label]')).toBeVisible();
});

test('pasting a link into the address of the same tab opens it', async ({ clipboardPage: page }) => {
  await openGame(page);
  const link = await copyLink(page, 'start');
  await page.evaluate((code) => (location.hash = code), codeFromHash(new URL(link).hash));
  await expect(page.locator('[data-shared-label]')).toBeVisible();
  await expect(page.locator('[data-value][aria-pressed="true"]')).toHaveCount(0);
});
