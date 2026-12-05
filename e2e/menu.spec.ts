import { expect, type Page } from '@playwright/test';
import { armOf, DESKTOP, expectTile, gridcell, hit, hotbarOrder, menu, menuItem, openGame, test } from './helpers';
import { mixedCell, softWall } from './puzzle';

test.use({ viewport: DESKTOP });

const openedAt = async (page: Page) => {
  const puzzle = await openGame(page);
  return { puzzle, ...mixedCell(puzzle, await hotbarOrder(page)) };
};

test('right-clicking a cell opens the tile menu; tiles that do not fit are faded and choosing one places it', async ({ page }) => {
  const { cell, fits, out } = await openedAt(page);
  await gridcell(page, cell).click({ button: 'right', position: { x: 4, y: 4 }, force: true });
  await expect(menu(page)).toBeVisible();
  for (const t of out) {
    await expect(menuItem(page, t)).toHaveAttribute('aria-disabled', 'true');
    await expect(menuItem(page, t).locator('svg')).toHaveCSS('opacity', '0.35');
  }
  await menuItem(page, out[0]).click({ force: true });
  await expect(menu(page)).toBeVisible();
  await menuItem(page, fits[0]).click();
  await expect(menu(page)).toHaveCount(0);
  await expectTile(page, cell, fits[0]);
});

test('a right-click does not cycle a wall, and Escape closes the menu and returns focus to the cell', async ({ page }) => {
  const wall = softWall(await openGame(page));
  await hit(page, wall.cell, wall.dir).click({ button: 'right' });
  await expect(menu(page)).toBeVisible();
  await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'ghost');
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(gridcell(page, wall.cell)).toBeFocused();
});

test('the keyboard opens the menu on a focused cell, moves through it and places a tile with Enter', async ({ page }) => {
  const { cell, fits } = await openedAt(page);
  await gridcell(page, cell).focus();
  await page.keyboard.press('ContextMenu');
  await expect(menu(page)).toBeVisible();
  await expect(menuItem(page, fits[0])).toBeFocused();
  const next = fits[1];
  if (next !== undefined) {
    while (!(await menuItem(page, next).evaluate((e) => e === document.activeElement))) await page.keyboard.press('ArrowRight');
  }
  await page.keyboard.press('Enter');
  await expect(menu(page)).toHaveCount(0);
  await expectTile(page, cell, next ?? fits[0]);
  await expect(gridcell(page, cell)).toBeFocused();
});
