import { expect, test } from '@playwright/test';
import { board, hotbarOrder } from './helpers';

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
];
/** Short landscape windows, where one column of ten slots would be under 40px. */
const SHORT_VIEWPORTS: [number, number][] = [
  [915, 412],
  [740, 360],
  [568, 320],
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

/** Waits for the hotbar to stop moving, and returns every slot's box. */
async function settledSlots(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.locator('[data-value="expert"]').click();
  await expect(page.locator('[data-slot]')).toHaveCount(10);
  await board(page).waitFor();
  let last = '';
  await expect
    .poll(async () => {
      const now = JSON.stringify(await page.locator('[data-slot]').last().boundingBox());
      const stable = now === last;
      last = now;
      return stable;
    })
    .toBe(true);
  return page.locator('[data-slot]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
}

for (const [width, height] of SHORT_VIEWPORTS) {
  test.describe(`side layout ${width}x${height}`, () => {
    test.use({ viewport: { width, height } });

    test('the expert hotbar is two columns of slots at least 40px square, whose neighbours connect', async ({ page }) => {
      const slots = await settledSlots(page);
      const order = await hotbarOrder(page);
      const hotbar = (await page.locator('[role="toolbar"]').boundingBox())!;
      const frame = (await board(page).boundingBox())!;
      expect(new Set(slots.map((r) => Math.round(r.x))).size).toBe(2);
      for (const r of slots) {
        expect(r.width).toBeGreaterThanOrEqual(40);
        expect(r.height).toBeGreaterThanOrEqual(40);
      }
      // Reading order: left, right, next row.
      const arm = (tile: number, dir: number): boolean => (tile & (1 << dir)) !== 0;
      for (let i = 0; i < slots.length; i++) {
        if (i % 2 === 0) {
          expect(Math.round(slots[i + 1]!.y)).toBe(Math.round(slots[i]!.y));
          expect(slots[i + 1]!.x).toBeGreaterThan(slots[i]!.x);
          expect(arm(order[i]!, 1)).toBe(arm(order[i + 1]!, 3));
        }
        if (i + 2 < slots.length) {
          expect(Math.round(slots[i + 2]!.x)).toBe(Math.round(slots[i]!.x));
          expect(slots[i + 2]!.y).toBeGreaterThan(slots[i]!.y);
          expect(arm(order[i]!, 2)).toBe(arm(order[i + 2]!, 0));
        }
      }
      expect(hotbar.y + hotbar.height).toBeLessThanOrEqual(height);
      expect(frame.x + frame.width).toBeLessThan(hotbar.x);
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  });
}

test.describe('the hotbar follows the window height', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('it is one column when tall enough and two when shortened, keeping the selected tile', async ({ page }) => {
    const slots = await settledSlots(page);
    expect(new Set(slots.map((r) => Math.round(r.x))).size).toBe(1);
    await page.locator('[data-slot]').nth(3).click();
    const tile = (await hotbarOrder(page))[3];
    await page.setViewportSize({ width: 915, height: 412 });
    await expect.poll(async () => new Set(await page.locator('[data-slot]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().x)))).size).toBe(2);
    const selected = await page.locator('[data-slot][aria-pressed="true"]').getAttribute('data-slot');
    expect((await hotbarOrder(page))[Number(selected)]).toBe(tile);
  });
});
