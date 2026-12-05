import { expect, type Page } from '@playwright/test';
import { armOf, DESKTOP, gridcell, hit, openGame, test } from './helpers';
import { fixedWall, softWall } from './puzzle';

test.use({ viewport: DESKTOP });

const ARROWS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
const wallHover = (page: Page) => page.locator('[data-wall-hover]');

test('a plain click on a wall changes the arm on both sides of it', async ({ page }) => {
  const wall = softWall(await openGame(page));
  await hit(page, wall.cell, wall.dir).click();
  await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
  await expect(armOf(page, wall.other, wall.otherDir)).toHaveAttribute('data-state', 'pipe');
  await hit(page, wall.other, wall.otherDir).click();
  // The next state is none, or ghost when the puzzle's tile set rules none out for this wall. Both sides agree either way.
  await expect(armOf(page, wall.cell, wall.dir)).not.toHaveAttribute('data-state', 'pipe');
  const state = await armOf(page, wall.cell, wall.dir).getAttribute('data-state');
  await expect(armOf(page, wall.other, wall.otherDir)).toHaveAttribute('data-state', state!);
});

test('Shift+arrow on the focused cell cycles the wall on both cells, and Ctrl+Z and Ctrl+Shift+Z undo and redo it', async ({ page }) => {
  const wall = softWall(await openGame(page));
  await gridcell(page, wall.cell).focus();
  await page.keyboard.press(`Shift+${ARROWS[wall.dir]}`);
  await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
  await expect(armOf(page, wall.other, wall.otherDir)).toHaveAttribute('data-state', 'pipe');
  await page.keyboard.press('Control+z');
  await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'ghost');
  await page.keyboard.press('Control+Shift+z');
  await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+y');
  await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
});

test('a wall beside a given is fixed: no hover, default cursor, and a click does nothing', async ({ page }) => {
  const wall = fixedWall(await openGame(page));
  const zone = hit(page, wall.cell, wall.dir);
  expect(await zone.evaluate((el) => getComputedStyle(el).cursor)).toBe('default');
  // The click may move keyboard focus (roving tabindex), so compare wall states, not the markup.
  const states = () => page.locator('[data-arm]').evaluateAll((els) => els.map((e) => e.getAttribute('data-state')));
  const before = await states();
  await zone.hover();
  await expect(wallHover(page)).toHaveCount(0);
  await zone.click();
  expect(await states()).toEqual(before);
});

test('hovering a free wall previews what a click draws next, one half in each cell', async ({ page }) => {
  const wall = softWall(await openGame(page));
  await hit(page, wall.cell, wall.dir).hover();
  for (const c of [wall.cell, wall.other]) await expect(wallHover(page).locator(`[data-wall-half="${c}"]`).first()).toBeAttached();
  await page.mouse.move(2, 2);
  await expect(wallHover(page)).toHaveCount(0);
});

test('pressing the mouse on a wall strengthens the preview and draws no triangle, and releasing clears it', async ({ page }) => {
  const wall = softWall(await openGame(page));
  const zone = hit(page, wall.cell, wall.dir);
  await zone.hover();
  await page.mouse.down();
  await expect(page.locator('[data-wall-hover][data-pressed]')).toHaveCount(1);
  expect(await zone.evaluate((el) => getComputedStyle(el).fill)).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await expect(wallHover(page)).toHaveCount(0);
  await zone.hover();
  await expect(wallHover(page)).toHaveCount(1);
  await expect(page.locator('[data-wall-hover][data-pressed]')).toHaveCount(0);
});
