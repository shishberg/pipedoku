import { expect, test } from '@playwright/test';
import { board } from './helpers';

/** The gap between the banner's bottom edge and the board's top edge, in CSS px. */
async function gapUnderBanner(page: import('@playwright/test').Page): Promise<number> {
  await board(page).waitFor();
  await page.waitForTimeout(300);
  const bar = (await page.locator('header.bar').boundingBox())!;
  const frame = (await board(page).boundingBox())!;
  return frame.y - (bar.y + bar.height);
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
