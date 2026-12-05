// Plays part of a fixed day's puzzle and writes the README screenshot, screenshot.png: the whole window, at 3x.
// With --card <path>, it also writes a 1200x800 card image of the same board to that path. The card image is the game
// board only (no title bar, no hotbar): a 6x4 block of whole cells from the middle of the board, so the 3:2 image has
// no bars and no partly cut cells.
// Run: pnpm screenshot [easy|medium|hard|expert] [--date YYYY-MM-DD] [--card <path>]
import { chromium, type Browser } from '@playwright/test';
import { createServer } from 'vite';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { TIER_IDS } from '../src/engine/tiers';
import { cell, openCells, savedPuzzle, slot, hit, E2E_MODE } from '../e2e/helpers';

const { values: flags, positionals } = parseArgs({
  options: { card: { type: 'string' }, date: { type: 'string' } },
  allowPositionals: true,
});
// The default day's tile set has curves, a cross and an empty tile, so the images show a wide range of tiles.
const DEFAULT_TIER = 'medium';
const DEFAULT_DATE = '2026-06-10';
const TIER = positionals[0] ?? DEFAULT_TIER;
if (!(TIER_IDS as readonly string[]).includes(TIER)) {
  console.error(`Unknown tier "${TIER}". Valid tiers: ${TIER_IDS.join(', ')}.`);
  process.exit(1);
}
const DATE = flags.date ?? DEFAULT_DATE;
if (!/^\d{4}-\d{2}-\d{2}$/.test(DATE)) {
  console.error(`Bad date "${DATE}". Use YYYY-MM-DD.`);
  process.exit(1);
}
const FROZEN = new Date(`${DATE}T09:00:00`);
const FILLED = 0.65;
const IMAGE = { width: 1200, height: 800 };
// The block of cells in the image, 3:2 so square cells fill it exactly.
const BLOCK = { cols: 6, rows: 4 };
const VIEWPORT = { width: 800, height: 900 };
const README_VIEWPORT = { width: 600, height: 760 };
const APP_ROOT = fileURLToPath(new URL('..', import.meta.url));
// pnpm runs scripts from the package folder and sets INIT_CWD to the folder it was started in.
const CARD_OUT = flags.card === undefined ? undefined : resolve(process.env.INIT_CWD ?? process.cwd(), flags.card);
const README_OUT = fileURLToPath(new URL('../screenshot.png', import.meta.url));

/** Fills part of the board and returns a PNG of the block of cells at 3x, and one of the whole window at 3x. */
async function render(browser: Browser, url: string): Promise<{ block: Buffer; window: Buffer }> {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 3, colorScheme: 'light' });
  try {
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

    // Drop the armed hotbar tile, move the pointer away and drop focus, so no hover, drop or focus highlight is in the image.
    await page.keyboard.press('Escape');
    await page.mouse.move(0, 0);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await cell(page, cells[cells.length - 1]!).waitFor();
    await page.locator('[data-slot][aria-pressed="true"]').waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.getAnimations().length === 0);

    // The board picture is square and its viewBox starts at minus the wrap strip, so cell (0, 0) sits at -vb.x.
    const size = Math.sqrt(puzzle.givens.length);
    const col0 = Math.floor((size - BLOCK.cols) / 2);
    const row0 = Math.floor((size - BLOCK.rows) / 2);
    const art = await page.locator('[data-board] svg.art').evaluate((el) => {
      const svg = el as unknown as SVGSVGElement;
      const r = svg.getBoundingClientRect();
      return { x: r.x, y: r.y, unit: r.width / svg.viewBox.baseVal.width, vbx: svg.viewBox.baseVal.x };
    });
    const px = 100 * art.unit;
    const clip = {
      x: art.x - art.vbx * art.unit + col0 * px,
      y: art.y - art.vbx * art.unit + row0 * px,
      width: BLOCK.cols * px,
      height: BLOCK.rows * px,
    };
    console.log(`${TIER}: filled ${cells.length} of ${open.length} open cells`);
    const block = await page.screenshot({ clip });
    await page.setViewportSize(README_VIEWPORT);
    await page.waitForFunction(() => document.getAnimations().length === 0);
    const window = await page.screenshot();
    return { block, window };
  } finally {
    await context.close();
  }
}

const server = await createServer({ root: APP_ROOT, mode: E2E_MODE, server: { port: 0 }, logLevel: 'error' });
try {
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error('dev server has no URL');

  const browser = await chromium.launch();
  try {
    const { block: png, window } = await render(browser, url);
    await writeFile(README_OUT, window);
    console.log(`-> ${README_OUT}`);
    if (CARD_OUT !== undefined) {
      // The block is not exactly 1200x800 device pixels, so scale it to the card size in the browser.
      const resizer = await browser.newPage({ viewport: IMAGE, deviceScaleFactor: 1 });
      await resizer.setContent(
        `<body style="margin:0"><img style="display:block;width:${IMAGE.width}px;height:${IMAGE.height}px" src="data:image/png;base64,${png.toString('base64')}">`,
      );
      await resizer.locator('img').evaluate((img) => (img as HTMLImageElement).decode());
      await resizer.screenshot({ path: CARD_OUT });
      console.log(`-> ${CARD_OUT}`);
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
