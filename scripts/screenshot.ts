// Renders the Pipedoku card image for the home page: ../../www/content/links/pipedoku/feature.png.
// Run: pnpm --filter pipedoku screenshot [easy|medium|hard|expert]
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { TIER_IDS } from '../src/engine/tiers';
import { cell, openCells, savedPuzzle, slot, hit } from '../e2e/helpers';

const TIER = process.argv[2] ?? 'medium';
if (!(TIER_IDS as readonly string[]).includes(TIER)) {
  console.error(`Unknown tier "${TIER}". Valid tiers: ${TIER_IDS.join(', ')}.`);
  process.exit(1);
}
const FROZEN = new Date('2026-06-15T09:00:00');
const FILLED = 0.65;
// 3:2, at 1.5x so the 800x533 layout renders as a 1200x800 image.
const VIEWPORT = { width: 800, height: 533 };
const APP_ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = fileURLToPath(new URL('../../../www/content/links/pipedoku/feature.png', import.meta.url));

const server = await createServer({ root: APP_ROOT, server: { port: 0 }, logLevel: 'error' });
try {
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error('dev server has no URL');

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1.5, colorScheme: 'light' });
    const page = await context.newPage();
    await page.clock.setFixedTime(FROZEN);
    await page.addInitScript(() => localStorage.setItem('shishberg:theme', 'light'));
    await page.goto(url);
    await page.locator(`[data-value="${TIER}"]`).click();
    const puzzle = await savedPuzzle(page, TIER);
    const order = await page.locator('[data-slot] [data-tile]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-tile'))));

    const open = openCells(puzzle);
    const hash = (i: number): number => (Math.imul(i + 1, 2654435761) >>> 0) / 2 ** 32;
    const cells = open.filter((i) => hash(i) < FILLED);
    if (cells.length === 0) throw new Error(`${TIER}: no open cells to fill`);

    const byTile = new Map<number, number[]>();
    for (const i of cells) {
      const tile = puzzle.solution[i]!;
      const targets = byTile.get(tile) ?? [];
      targets.push(i);
      byTile.set(tile, targets);
    }
    for (const [tile, targets] of byTile) {
      await slot(page, order.indexOf(tile)).click();
      for (const i of targets) await hit(page, i).click();
    }

    const first = slot(page, order.indexOf([...byTile.keys()][0]!));
    if ((await first.getAttribute('aria-pressed')) !== 'true') await first.click();
    await page.mouse.move(0, 0);
    await cell(page, cells[cells.length - 1]!).waitFor();
    await page.locator(`[data-slot="${order.indexOf([...byTile.keys()][0]!)}"][aria-pressed="true"]`).waitFor();
    await page.waitForFunction(() => document.getAnimations().length === 0);
    await page.screenshot({ path: OUT });
    console.log(`${TIER}: filled ${cells.length} of ${open.length} open cells -> ${OUT}`);
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
