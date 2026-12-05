import { expect, type Page } from '@playwright/test';
import { armOf, badge, board, cell, DESKTOP, hit, hotbarOrder, installClock, openGame, slot, slotCells, solve, test } from './helpers';
import { must, openCells, softWall, twoSoftWalls } from './puzzle';

test.use({ viewport: DESKTOP });

const reset = (page: Page) => page.locator('[data-reset]');

test('progress survives a reload without generating the puzzle again', async ({ page }) => {
  const [a] = await slotCells(page, await openGame(page), 3);
  await slot(page, 3).click();
  await hit(page, a).click();
  const placed = await cell(page, a).innerHTML();
  let workers = 0;
  page.on('worker', () => workers++);
  await page.reload();
  await board(page).waitFor();
  expect(await cell(page, a).innerHTML()).toBe(placed);
  expect(workers).toBe(0);
});

test('reset needs a second tap within three seconds and returns the board to the givens', async ({ page }) => {
  await installClock(page);
  const [first, second] = twoSoftWalls(await openGame(page));
  await hit(page, first.cell, first.dir).click();
  await expect(armOf(page, first.cell, first.dir)).toHaveAttribute('data-state', 'pipe');
  await reset(page).click();
  await expect(reset(page)).toHaveAttribute('data-armed', 'true');
  await expect(armOf(page, first.cell, first.dir)).toHaveAttribute('data-state', 'pipe');
  await reset(page).click();
  await expect(reset(page)).toHaveAttribute('data-armed', 'false');
  await expect(armOf(page, first.cell, first.dir)).toHaveAttribute('data-state', 'ghost');
  await hit(page, second.cell, second.dir).click();
  await expect(armOf(page, second.cell, second.dir)).toHaveAttribute('data-state', 'pipe');
  await reset(page).click();
  await page.clock.runFor(3200);
  await expect(reset(page)).toHaveAttribute('data-armed', 'false');
  await expect(armOf(page, second.cell, second.dir)).toHaveAttribute('data-state', 'pipe');
});

test('solving marks the tier, survives a reload, and locks the board until reset', async ({ page }) => {
  const puzzle = await openGame(page);
  const order = await hotbarOrder(page);
  await solve(page, puzzle);
  await expect(badge(page, 'easy')).toBeVisible();
  const probe = must(openCells(puzzle)[0], 'open cell');
  const solved = await cell(page, probe).innerHTML();
  await slot(page, (order.indexOf(must(puzzle.solution[probe], `solution for cell ${probe}`)) + 1) % order.length).click();
  await expect(hit(page, probe)).toHaveCount(0);
  expect(await cell(page, probe).innerHTML()).toBe(solved);
  await page.reload();
  await expect(badge(page, 'easy')).toBeVisible();
  await reset(page).click();
  await reset(page).click();
  const wall = softWall(puzzle);
  await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'ghost');
  await expect(badge(page, 'easy')).toBeVisible();
});

test.describe('win', () => {
  test('water flows, tiles bounce, then the check and confetti arrive', async ({ page }) => {
    await solve(page, await openGame(page));
    await expect(page.locator('[data-water][data-mode="animate"]').first()).toBeAttached();
    await expect(badge(page, 'easy')).toHaveCount(0);
    await expect(page.locator('[data-piece]').first()).toBeAttached({ timeout: 4000 });
    await expect(badge(page, 'easy')).toBeVisible();
  });

  test('a solved board shown after a reload is finished water with no animation', async ({ page }) => {
    await solve(page, await openGame(page));
    await expect(badge(page, 'easy')).toBeVisible({ timeout: 4000 });
    await page.reload();
    await board(page).waitFor();
    await expect(page.locator('[data-water]').first()).toBeAttached();
    await expect(page.locator('[data-water][data-mode="animate"]')).toHaveCount(0);
    await expect(page.locator('[data-piece]')).toHaveCount(0);
  });

  test('undoing a reset of a solved board shows it finished, with no replay of the win', async ({ page }) => {
    await installClock(page);
    await solve(page, await openGame(page));
    await page.clock.runFor(3500);
    await expect(badge(page, 'easy')).toBeVisible();
    // Confetti pieces from the first win stay in the DOM, so tag them: a replay would replace them.
    await page.locator('[data-piece]').evaluateAll((els) => els.forEach((e) => e.setAttribute('data-old', '')));
    await reset(page).click();
    await reset(page).click();
    await expect(page.locator('[data-water]')).toHaveCount(0);
    await page.locator('[data-undo]').click();
    await expect(page.locator('[data-water]').first()).toBeAttached();
    await expect(page.locator('[data-water][data-mode="animate"]')).toHaveCount(0);
    await expect(badge(page, 'easy')).toBeVisible();
    await page.clock.runFor(3500);
    await expect(page.locator('[data-water][data-mode="animate"]')).toHaveCount(0);
    await expect(page.locator('[data-piece]:not([data-old])')).toHaveCount(0);
  });

  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('shows the water-filled board and the check without bounce or confetti', async ({ page }) => {
      await solve(page, await openGame(page));
      await expect(badge(page, 'easy')).toBeVisible({ timeout: 2000 });
      await expect(page.locator('[data-bounce]')).toHaveCount(0);
      expect(await page.locator('[data-piece]').first().evaluate((el) => getComputedStyle(el).display)).toBe('none');
    });
  });
});
