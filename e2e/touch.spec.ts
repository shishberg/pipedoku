import { expect } from '@playwright/test';
import { TOUCH_LIFT } from '../src/components/placement';
import { armOf, cell, cellPoint, centre, expectTile, hit, hotbarOrder, openGame, slot, slotCells, slotTile, test, touchDrag } from './helpers';
import { apartPlacement, must, softWall, topRowCellAndOther } from './puzzle';

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

test('dragging a slot places a tile, aimed from above the finger', async ({ page, context }) => {
  const puzzle = await openGame(page);
  const [target] = await slotCells(page, puzzle, 1);
  const cdp = await context.newCDPSession(page);
  const to = await cellPoint(page, target);
  await touchDrag(cdp, await centre(slot(page, 1)), { x: to.x, y: to.y + TOUCH_LIFT });
  await expectTile(page, target, await slotTile(page, 1));
});

test('dragging a placed cell far off the board clears it', async ({ page, context }) => {
  const [a] = await slotCells(page, await openGame(page), 0);
  await slot(page, 0).tap();
  await hit(page, a).tap();
  await slot(page, 0).tap();
  await expect(cell(page, a)).toHaveAttribute('data-view', 'tile');
  const cdp = await context.newCDPSession(page);
  await touchDrag(cdp, await cellPoint(page, a), { x: 30, y: 20 });
  await expect(cell(page, a)).toHaveAttribute('data-view', 'arms');
});

test('releasing a placed cell dragged across the board keeps it, even in the top row', async ({ page, context }) => {
  const puzzle = await openGame(page);
  const { top, other } = topRowCellAndOther(puzzle, must((await hotbarOrder(page))[0], 'slot 0'));
  await slot(page, 0).tap();
  await hit(page, top).tap();
  await slot(page, 0).tap();
  await expect(cell(page, top)).toHaveAttribute('data-view', 'tile');
  const cdp = await context.newCDPSession(page);
  await touchDrag(cdp, await cellPoint(page, top), await cellPoint(page, other));
  await expect(cell(page, top)).toHaveAttribute('data-view', 'tile');
});

test('a finger wobble during a tap is still a tap', async ({ page, context }) => {
  const wall = softWall(await openGame(page));
  const cdp = await context.newCDPSession(page);
  const from = await centre(hit(page, wall.cell, wall.dir));
  await touchDrag(cdp, from, { x: from.x + 8, y: from.y });
  await expect(page.locator('[data-drag-preview]')).toHaveCount(0);
  await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
  await expect(armOf(page, wall.other, wall.otherDir)).toHaveAttribute('data-state', 'pipe');
});

test('tap-to-place works with a finger', async ({ page }) => {
  const puzzle = await openGame(page);
  const { slot: index, a, b } = apartPlacement(puzzle, await hotbarOrder(page));
  await slot(page, index).tap();
  await hit(page, a).tap();
  await hit(page, b).tap();
  await expect(cell(page, a)).toHaveAttribute('data-view', 'tile');
  await expect(cell(page, b)).toHaveAttribute('data-view', 'tile');
});

test('only draggable things opt out of browser panning, so a swipe on the board strip still scrolls the page', async ({ page }) => {
  await openGame(page);
  const touchAction = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).touchAction);
  expect(await touchAction('[data-slot]')).toBe('none');
  expect(await touchAction('[data-board]')).toBe('manipulation');
  expect(await touchAction('[data-board] svg:has([data-art])')).toBe('manipulation');
  expect(await touchAction('[data-board] svg[role="grid"]')).toBe('none');
});
