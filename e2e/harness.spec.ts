import { expect } from '@playwright/test';
import { PINNED_DATE, test } from './helpers';

test('the dev date control is not on the page under the e2e server', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-board]').waitFor();
  await expect(page.locator('[data-dev-date]')).toHaveCount(0);
});

test('the app plays the pinned date\'s puzzle', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-board]').waitFor();
  const keys = await page.evaluate(() => Object.keys(localStorage));
  expect(keys).toContain(`pipedoku:v1:${PINNED_DATE}:easy`);
});
