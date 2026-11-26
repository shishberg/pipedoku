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
