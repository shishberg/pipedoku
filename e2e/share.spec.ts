import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { initialBoard } from '../src/engine/board';
import { codeFromHash, decodeShare } from '../src/game/share';
import { board, hit, pinnedContext, savedPuzzle, softWalls, test } from './helpers';

test.use({ viewport: { width: 1280, height: 1000 } });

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

const sharedSlot = (page: Page): Promise<{ code: string; walls: string[]; solved: boolean }> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('pipedoku:v1:shared')!));

const clipboardContext = (browser: Browser): Promise<BrowserContext> => pinnedContext(browser, { permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 1280, height: 1000 } });

/** Opens the share menu, chooses an item and returns the link that reached the clipboard. */
async function copyLink(page: Page, kind: 'start' | 'current'): Promise<string> {
  await page.getByRole('button', { name: 'Share link' }).click();
  await page.locator(`[data-share-item="${kind}"]`).click();
  await expect(page.locator('[data-copied]')).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

/** Changes a few walls on open cells. */
async function play(page: Page): Promise<void> {
  const puzzle = await savedPuzzle(page);
  const walls = softWalls(puzzle).slice(0, 12);
  for (const w of walls.filter((_, i) => i % 3 === 0)) await hit(page, w.cell, w.dir).click();
  for (const w of walls.filter((_, i) => i % 3 === 1)) {
    await hit(page, w.cell, w.dir).click();
    await hit(page, w.cell, w.dir).click();
  }
}

test.describe('share links', () => {
  test('a current-board link opens the same board in a fresh browser context, and the address shows the start link', async ({ browser }) => {
    const first = await clipboardContext(browser);
    const page = await first.newPage();
    await page.goto('/');
    await play(page);
    const before = await snapshot(page);
    expect(before.some((c) => c.includes('pipe'))).toBe(true);
    const link = await copyLink(page, 'current');
    expect(link.startsWith('http://localhost:4791/#')).toBe(true);

    const second = await pinnedContext(browser, { viewport: { width: 1280, height: 1000 } });
    const other = await second.newPage();
    await other.goto(link);
    await board(other).waitFor();
    expect(await snapshot(other)).toEqual(before);
    await expect(other.locator('[data-shared-label]')).toContainText('Shared · Easy');
    await expect(other.locator('[data-value][aria-pressed="true"]')).toHaveCount(0);

    // The address shows the start link, so a reload does not reapply the walls.
    const slot = await sharedSlot(other);
    expect(new URL(other.url()).hash).toBe(`#${slot.code}`);
    expect(decodeShare(slot.code)?.walls).toBeNull();
    await first.close();
    await second.close();
  });

  test('a start link opens with only the givens set', async ({ browser }) => {
    const first = await clipboardContext(browser);
    const page = await first.newPage();
    await page.goto('/');
    await play(page);
    const link = await copyLink(page, 'start');

    const second = await pinnedContext(browser, { viewport: { width: 1280, height: 1000 } });
    const other = await second.newPage();
    await other.goto(link);
    await board(other).waitFor();
    const slot = await sharedSlot(other);
    const shared = decodeShare(slot.code)!;
    expect(slot.walls).toEqual([...initialBoard(shared.puzzle)]);
    const givens = shared.puzzle.givens.filter((g) => g !== null).length;
    await expect(other.locator('[data-art] [data-view="given"]')).toHaveCount(givens);
    await first.close();
    await second.close();
  });

  test('reloading a shared puzzle keeps the progress made on it', async ({ browser }) => {
    const first = await clipboardContext(browser);
    const page = await first.newPage();
    await page.goto('/');
    await play(page);
    const link = await copyLink(page, 'current');

    const second = await pinnedContext(browser, { viewport: { width: 1280, height: 1000 } });
    const other = await second.newPage();
    await other.goto(link);
    await board(other).waitFor();
    const puzzle = decodeShare(codeFromHash(new URL(other.url()).hash))!.puzzle;
    const extra = softWalls(puzzle)[0]!;
    const beforeEdit = await snapshot(other);
    await hit(other, extra.cell, extra.dir).click();
    const afterEdit = await snapshot(other);
    expect(afterEdit).not.toEqual(beforeEdit);
    await other.reload();
    await board(other).waitFor();
    expect(await snapshot(other)).toEqual(afterEdit);
    await expect(other.locator('[data-shared-label]')).toBeVisible();
    await first.close();
    await second.close();
  });

  test('clicking a tier returns to that tier\'s daily puzzle and clears the address', async ({ browser }) => {
    const first = await clipboardContext(browser);
    const page = await first.newPage();
    await page.goto('/');
    await board(page).waitFor();
    const daily = await snapshot(page);
    const link = await copyLink(page, 'start');
    await page.goto('/');
    await page.evaluate(() => (location.hash = ''));

    await page.goto(link);
    await board(page).waitFor();
    await expect(page.locator('[data-shared-label]')).toBeVisible();
    await page.locator('[data-value="easy"]').click();
    await expect(page.locator('[data-shared-label]')).toHaveCount(0);
    await expect(page.locator('[data-value="easy"]')).toHaveAttribute('aria-pressed', 'true');
    expect(new URL(page.url()).hash).toBe('');
    expect(await snapshot(page)).toEqual(daily);
    await first.close();
  });

  test('pasting a link into the same tab opens it, and an invalid one is ignored', async ({ browser }) => {
    const context = await clipboardContext(browser);
    const page = await context.newPage();
    await page.goto('/');
    await board(page).waitFor();
    const link = await copyLink(page, 'start');
    await page.evaluate(() => (location.hash = 'not-a-link'));
    await expect.poll(() => new URL(page.url()).hash).toBe('');
    await expect(page.locator('[data-shared-label]')).toHaveCount(0);
    await page.evaluate((code) => (location.hash = code), codeFromHash(new URL(link).hash));
    await expect(page.locator('[data-shared-label]')).toBeVisible();
    await expect(page.locator('[data-value][aria-pressed="true"]')).toHaveCount(0);
    await context.close();
  });

  test('the menu closes on Escape and on a press outside, which does not reach the board', async ({ page }) => {
    await page.goto('/');
    const puzzle = await savedPuzzle(page);
    const wall = softWalls(puzzle)[0]!;
    const before = await snapshot(page);
    const share = page.getByRole('button', { name: 'Share link' });
    await share.click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expect(page.locator('[data-share-item="start"]')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('[data-share-item="current"]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(share).toBeFocused();

    await share.click();
    await expect(page.getByRole('menu')).toBeVisible();
    await hit(page, wall.cell, wall.dir).click();
    await expect(page.getByRole('menu')).toHaveCount(0);
    expect(await snapshot(page)).toEqual(before);
  });

  const VIEWPORTS = [
    { name: '320 px portrait', width: 320, height: 640 },
    { name: '360 px portrait', width: 360, height: 740 },
    { name: '375 px portrait', width: 375, height: 667 },
    { name: 'landscape phone', width: 740, height: 360 },
    { name: 'laptop side layout', width: 1440, height: 800 },
  ];
  for (const v of VIEWPORTS) {
    test(`the title and five icon buttons fit the top bar at ${v.name}, shared label included`, async ({ browser }) => {
      const context = await clipboardContext(browser);
      const page = await context.newPage();
      await page.goto('/');
      await board(page).waitFor();
      const link = await copyLink(page, 'start');
      await page.setViewportSize({ width: v.width, height: v.height });
      await page.goto(link);
      await expect(page.locator('[data-shared-label]')).toBeVisible();
      const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
      const bar = await box('.bar');
      const buttons = await page.locator('.actions .icon-button').evaluateAll((els) =>
        els.map((e) => {
          const b = e.getBoundingClientRect();
          return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
        }),
      );
      expect(buttons).toHaveLength(5);
      for (const b of buttons) {
        expect(b.left).toBeGreaterThanOrEqual(bar.x);
        expect(b.right).toBeLessThanOrEqual(bar.x + bar.width);
        expect(b.top).toBe(buttons[0]!.top);
      }
      for (let i = 1; i < buttons.length; i++) expect(buttons[i]!.left).toBeGreaterThanOrEqual(buttons[i - 1]!.right);
      const title = await page.locator('.title').evaluate((e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        const text = range.getBoundingClientRect();
        const box = e.getBoundingClientRect();
        return { right: text.right, top: box.top, height: box.height, fontSize: parseFloat(getComputedStyle(e).fontSize) };
      });
      expect(title.height).toBeLessThan(title.fontSize * 1.5);
      if (title.top < buttons[0]!.bottom && title.top + title.height > buttons[0]!.top) expect(title.right).toBeLessThanOrEqual(buttons[0]!.left);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await context.close();
    });
  }
});
