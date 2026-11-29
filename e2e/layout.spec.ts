import { expect, test } from '@playwright/test';
import { board } from './helpers';

/** The gap between the banner's bottom edge and the board's top edge, in CSS px. */
async function gapUnderBanner(page: import('@playwright/test').Page): Promise<number> {
  await board(page).waitFor();
  const measure = async (): Promise<number> => {
    const bar = (await page.locator('header.bar').boundingBox())!;
    const frame = (await board(page).boundingBox())!;
    return frame.y - (bar.y + bar.height);
  };
  // The stage sizes the board after its first measurement, so wait until two reads in a row agree.
  let last = NaN;
  await expect
    .poll(async () => {
      const now = await measure();
      const stable = now === last;
      last = now;
      return stable;
    })
    .toBe(true);
  return measure();
}

test.describe('portrait phone', () => {
  test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });

  test('the board sits close under the banner', async ({ page }) => {
    await page.goto('/');
    const gap = await gapUnderBanner(page);
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(24);
  });
});

const SIDE_VIEWPORTS: [number, number][] = [
  [1440, 800],
  [1280, 720],
  [915, 412],
];

for (const [width, height] of SIDE_VIEWPORTS) {
  test.describe(`side layout ${width}x${height}`, () => {
    test.use({ viewport: { width, height } });

    test('the expert hotbar is one column that fits the viewport height', async ({ page }) => {
      await page.goto('/');
      await page.locator('[data-value="expert"]').click();
      await expect(page.locator('[data-slot]')).toHaveCount(10);
      await board(page).waitFor();
      // The stage sizes the slots and board after its first measurement, so wait for the layout to settle.
      let last = '';
      await expect
        .poll(async () => {
          const now = JSON.stringify(await page.locator('[data-slot]').last().boundingBox());
          const stable = now === last;
          last = now;
          return stable;
        })
        .toBe(true);
      const slots = await page.locator('[data-slot]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
      const hotbar = (await page.locator('[role="toolbar"]').boundingBox())!;
      const frame = (await board(page).boundingBox())!;
      expect(new Set(slots.map((r) => Math.round(r.x))).size).toBe(1);
      expect(slots.map((r) => r.y)).toEqual([...slots.map((r) => r.y)].sort((a, b) => a - b));
      expect(hotbar.y + hotbar.height).toBeLessThanOrEqual(height);
      expect(frame.x + frame.width).toBeLessThan(hotbar.x);
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(height);
    });
  });
}
