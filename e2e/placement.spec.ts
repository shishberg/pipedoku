import { expect } from '@playwright/test';
import { cell, cellPoint, centre, dropTarget, DESKTOP, expectTile, hit, hold, mouseDrag, openGame, slot, slotCells, slotTile, test } from './helpers';
import { fixedCount, givenCell } from './puzzle';

test.use({ viewport: DESKTOP });

test('dragging a hotbar slot onto a cell places the tile and highlights the target', async ({ page }) => {
  const puzzle = await openGame(page);
  const [target] = await slotCells(page, puzzle, 1);
  const wanted = await slotTile(page, 1);
  await hold(page, await centre(slot(page, 1)), await cellPoint(page, target));
  await expect(page.locator('[data-drag-preview]')).toBeVisible();
  await expect(dropTarget(page)).toBeVisible();
  await expect(dropTarget(page)).not.toHaveAttribute('data-blocked', 'true');
  await page.mouse.up();
  await expect(page.locator('[data-drag-preview]')).toHaveCount(0);
  await expectTile(page, target, wanted);
});

test('dropping a slot drag on a given changes nothing', async ({ page }) => {
  const puzzle = await openGame(page);
  const given = givenCell(puzzle);
  const before = await cell(page, given).innerHTML();
  await mouseDrag(page, await centre(slot(page, 0)), await cellPoint(page, given));
  expect(await cell(page, given).innerHTML()).toBe(before);
});

test('a slot drag released off the board selects the slot, and stays selected when dragged again', async ({ page }) => {
  await openGame(page);
  await mouseDrag(page, await centre(slot(page, 1)), { x: 5, y: 5 });
  await expect(slot(page, 1)).toHaveAttribute('aria-pressed', 'true');
  const from = await centre(slot(page, 2));
  await mouseDrag(page, from, { x: from.x + 4, y: from.y - 12 });
  await expect(slot(page, 2)).toHaveAttribute('aria-pressed', 'true');
  await mouseDrag(page, await centre(slot(page, 2)), { x: 5, y: 5 });
  await expect(slot(page, 2)).toHaveAttribute('aria-pressed', 'true');
});

test('dragging a placed cell off the board clears it; dragging within the board changes nothing', async ({ page }) => {
  const puzzle = await openGame(page);
  const [a, b] = await slotCells(page, puzzle, 0);
  await slot(page, 0).click();
  await hit(page, a).click();
  await slot(page, 0).click();
  await expect(cell(page, a)).toHaveAttribute('data-view', 'tile');
  const bBefore = await cell(page, b).innerHTML();
  await mouseDrag(page, await cellPoint(page, a), await cellPoint(page, b));
  await expect(cell(page, a)).toHaveAttribute('data-view', 'tile');
  expect(await cell(page, b).innerHTML()).toBe(bBefore);
  await mouseDrag(page, await cellPoint(page, a), { x: 4, y: 4 });
  await expect(cell(page, a)).toHaveAttribute('data-view', 'arms');
  await expect(cell(page, a).locator('[data-arm][data-state="ghost"]')).toHaveCount(4 - fixedCount(puzzle, a));
});
