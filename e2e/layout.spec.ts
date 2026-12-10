import { expect, type Page } from '@playwright/test';
import { encodeShare } from '../src/game/share';
import { TIER_IDS, TIERS } from '../src/engine/tiers';
import { tileColour } from '../src/engine/tiles';
import { board, hotbarOrder, openGame, PINNED_DATE, settle, slot, test, unlockNightmare } from './helpers';

interface Viewport {
  width: number;
  height: number;
  /** The layout the viewport gets: `row` puts the header beside the board. */
  layout: 'row' | 'column';
  /** The smallest board width, in px. */
  leastBoard?: number;
  /** How many columns the Expert hotbar has. */
  expertColumns?: 1 | 2;
  /** The header's top lines up with the board and the hotbar. */
  alignedTops?: true;
  /** Nightmare is also checked here: its 16 slots only fit at 40 px or more at the viewports with room for them. */
  nightmare?: true;
  /** Whether the top bar is checked on the daily puzzle, the shared puzzle, or both. */
  topBar?: ('daily' | 'shared')[];
}

/** Every viewport the layout is checked at. Each runs the same assertions on every tier, plus the ones its fields ask for. */
const VIEWPORTS: Viewport[] = [
  { width: 568, height: 320, layout: 'row', leastBoard: 140, expertColumns: 2 },
  { width: 667, height: 375, layout: 'row', leastBoard: 230 },
  { width: 740, height: 360, layout: 'row', expertColumns: 2, topBar: ['shared'] },
  { width: 844, height: 390, layout: 'row', leastBoard: 330 },
  { width: 900, height: 500, layout: 'row', leastBoard: 400 },
  { width: 915, height: 412, layout: 'row', expertColumns: 2 },
  { width: 1024, height: 600, layout: 'row', leastBoard: 480 },
  { width: 1280, height: 680, layout: 'row', leastBoard: 560, alignedTops: true, nightmare: true },
  { width: 1280, height: 720, layout: 'row', expertColumns: 1, nightmare: true },
  { width: 1280, height: 800, layout: 'row', nightmare: true, topBar: ['daily'] },
  { width: 1440, height: 800, layout: 'row', leastBoard: 560, expertColumns: 1, alignedTops: true, topBar: ['shared'] },
  { width: 1440, height: 900, layout: 'row', expertColumns: 1, nightmare: true },
  { width: 1920, height: 900, layout: 'row', expertColumns: 1, nightmare: true },
  { width: 320, height: 640, layout: 'column', topBar: ['shared'] },
  { width: 320, height: 740, layout: 'column', topBar: ['daily'], nightmare: true },
  { width: 360, height: 740, layout: 'column', topBar: ['shared'] },
  { width: 375, height: 667, layout: 'column', topBar: ['shared'], nightmare: true },
  { width: 375, height: 740, layout: 'column', topBar: ['daily'], nightmare: true },
  { width: 390, height: 844, layout: 'column' },
  { width: 430, height: 932, layout: 'column' },
  { width: 1024, height: 768, layout: 'column' },
  { width: 1728, height: 1000, layout: 'column' },
  { width: 1920, height: 1080, layout: 'column', nightmare: true },
  { width: 2560, height: 1440, layout: 'column', nightmare: true },
];

const narrow = VIEWPORTS.filter((v) => v.layout === 'column' && v.width <= 375);
const named = (v: Viewport): string => `${v.width}x${v.height}`;

const measure = (page: Page) =>
  page.evaluate(() => {
    const box = (e: Element) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    const one = (selector: string) => box(document.querySelector(selector)!);
    const header = document.querySelector('header')!;
    const bar = box(header);
    const outside = [...header.querySelectorAll('h1, button')].filter((e) => {
      const r = box(e);
      return r.left < bar.left || r.right > bar.right || r.top < bar.top || r.bottom > bar.bottom;
    }).length;
    return {
      layout: document.querySelector('[data-layout]')!.getAttribute('data-layout'),
      bar,
      outside,
      board: one('[data-board]'),
      hotbar: one('[role="toolbar"]'),
      title: one('h1'),
      slots: [...document.querySelectorAll('[data-slot]')].map(box),
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      w: window.innerWidth,
      h: window.innerHeight,
    };
  });

/** Opens a tier and measures the page once the board and the hotbar have settled. */
async function measured(page: Page, tier: (typeof TIER_IDS)[number]) {
  await openGame(page, tier);
  await expect(page.locator('[data-slot]')).toHaveCount(TIERS[tier].size);
  await settle(slot(page, TIERS[tier].size - 1));
  await settle(board(page));
  return measure(page);
}

const columnsOf = (slots: { left: number }[]): number => new Set(slots.map((s) => Math.round(s.left))).size;
const rowsOf = (slots: { top: number }[]): number => new Set(slots.map((s) => Math.round(s.top))).size;

for (const v of VIEWPORTS) {
  test.describe(named(v), () => {
    test.use({ viewport: { width: v.width, height: v.height } });

    for (const tier of TIER_IDS.filter((t) => t !== 'nightmare' || v.nightmare)) {
      test(`${tier}: ${v.layout} layout, and the title, board and hotbar fit without scrolling`, async ({ page }) => {
        const m = await measured(page, tier);
        expect(m.layout).toBe(v.layout);
        expect(m.slots).toHaveLength(TIERS[tier].size);
        expect(m.hotbar.bottom).toBeLessThanOrEqual(m.h);
        expect(m.hotbar.right).toBeLessThanOrEqual(m.w);
        expect(m.board.bottom).toBeLessThanOrEqual(m.h);
        expect(m.title.top).toBeGreaterThanOrEqual(0);
        expect(m.scrollW).toBeLessThanOrEqual(m.w);
        expect(m.scrollH).toBeLessThanOrEqual(m.h);
        expect(m.outside).toBe(0);
        if (v.leastBoard !== undefined) expect(m.board.width).toBeGreaterThanOrEqual(v.leastBoard);
        if (v.layout === 'row') {
          const columns = columnsOf(m.slots);
          expect(columns).toBeLessThanOrEqual(2);
          expect(rowsOf(m.slots)).toBe(Math.ceil(m.slots.length / columns));
          for (const s of m.slots) {
            expect(s.width).toBeGreaterThanOrEqual(40);
            expect(Math.abs(s.width - s.height)).toBeLessThan(1);
          }
          expect(m.bar.right).toBeLessThanOrEqual(m.board.left);
          expect(m.bar.left).toBeGreaterThanOrEqual(0);
          expect(m.bar.bottom).toBeLessThanOrEqual(m.h);
          expect(m.board.right).toBeLessThan(m.hotbar.left);
        }
        if (v.alignedTops) {
          expect(Math.abs(m.bar.top - m.board.top)).toBeLessThanOrEqual(3);
          expect(Math.abs(m.bar.top - m.hotbar.top)).toBeLessThanOrEqual(3);
        }
      });
    }

    if (v.expertColumns !== undefined) {
      const columns = v.expertColumns;
      test(`expert: the hotbar is ${columns} column${columns === 1 ? '' : 's'}, in reading order${columns === 2 ? ', and each colour forms one connected group' : ''}`, async ({ page }) => {
        const { slots } = await measured(page, 'expert');
        expect(columnsOf(slots)).toBe(columns);
        const order = await hotbarOrder(page);
        for (let i = 0; i < slots.length; i++) {
          const next = slots[i + columns];
          if (next !== undefined) {
            expect(Math.round(next.left)).toBe(Math.round(slots[i]!.left));
            expect(next.top).toBeGreaterThan(slots[i]!.top);
          }
          if (columns === 2 && i % 2 === 0) {
            expect(Math.round(slots[i + 1]!.top)).toBe(Math.round(slots[i]!.top));
            expect(slots[i + 1]!.left).toBeGreaterThan(slots[i]!.left);
          }
        }
        if (columns === 2) {
          // Slots i and i + 1 share a row when i is even; slots i and i + 2 share a column.
          for (const c of new Set(order.map(tileColour))) {
            const inClass = order.flatMap((t, i) => (tileColour(t) === c ? [i] : []));
            const reached = new Set([inClass[0]!]);
            for (const i of reached) {
              for (const j of [i % 2 === 0 ? i + 1 : i - 1, i - 2, i + 2]) if (inClass.includes(j)) reached.add(j);
            }
            expect(reached.size, `colour ${c} is one connected group`).toBe(inClass.length);
          }
        }
      });
    }

    if (v.layout === 'row' && v.nightmare) {
      // Nightmare's 16 slots could fit one column in a tall window, but more than ten always split in two.
      test('Nightmare has two columns of 8 however tall the window is', async ({ page }) => {
        const { slots } = await measured(page, 'nightmare');
        expect(columnsOf(slots)).toBe(2);
        expect(rowsOf(slots)).toBe(8);
        for (const s of slots) expect(s.width).toBeLessThanOrEqual(76.5);
      });
    }

    if (v.layout === 'row' && v.expertColumns === 1) {
      for (const tier of TIER_IDS.filter((t) => t !== 'nightmare')) {
        test(`${tier} keeps one column of slots no bigger than 76 px`, async ({ page }) => {
          const { slots } = await measured(page, tier);
          expect(columnsOf(slots)).toBe(1);
          for (const s of slots) expect(s.width).toBeLessThanOrEqual(76.5);
        });
      }
    }

    for (const mode of v.topBar ?? []) {
      test(`the title and the five icon buttons fit the top bar, ${mode === 'shared' ? 'with the shared label' : 'with the tier buttons'}`, async ({ page }) => {
        if (v.nightmare) await unlockNightmare(page);
        const puzzle = await openGame(page);
        if (mode === 'shared') {
          await page.goto(`/#${encodeShare({ puzzle, origin: { tier: 'easy', date: PINNED_DATE } })}`);
          await expect(page.locator('[data-shared-label]')).toBeVisible();
        }
        await expectTopBarFits(page, v.nightmare ? TIER_IDS : TIER_IDS.filter((t) => t !== 'nightmare'));
      });
    }
  });
}

const ICONS = ['[data-undo]', '[data-redo]', '[data-reset]', '[data-share]', '[data-theme-toggle]'];

/** Every control in the top bar is inside the bar and the viewport, none overlap, the icon buttons share one row and the title is on one line. */
async function expectTopBarFits(page: Page, tiers: readonly (typeof TIER_IDS)[number][]): Promise<void> {
  await expect(page.locator('[data-value]')).toHaveText(tiers.map((t) => t[0]!.toUpperCase() + t.slice(1)));
  const m = await page.evaluate(
    ({ selectors }) => {
      const rect = (e: Element) => {
        const r = e.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      };
      const title = document.querySelector('h1')!;
      return {
        bar: rect(document.querySelector('header')!),
        rects: selectors.map((s) => rect(document.querySelector(s)!)),
        title: { height: title.getBoundingClientRect().height, fontSize: parseFloat(getComputedStyle(title).fontSize) },
        scroll: document.documentElement.scrollWidth,
        inner: window.innerWidth,
      };
    },
    { selectors: ['h1', ...tiers.map((t) => `[data-value="${t}"]`), ...ICONS] },
  );
  expect(m.scroll).toBeLessThanOrEqual(m.inner);
  expect(m.title.height).toBeLessThan(m.title.fontSize * 1.5);
  for (const r of m.rects) {
    expect(r.left).toBeGreaterThanOrEqual(Math.max(0, m.bar.left));
    expect(r.right).toBeLessThanOrEqual(Math.min(m.inner, m.bar.right));
    expect(r.bottom).toBeLessThanOrEqual(m.bar.bottom);
  }
  const icons = m.rects.slice(-ICONS.length);
  for (const r of icons) expect(r.top).toBe(icons[0]!.top);
  const overlaps = (a: (typeof m.rects)[0], b: (typeof m.rects)[0]) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  for (let i = 0; i < m.rects.length; i++) {
    for (let j = i + 1; j < m.rects.length; j++) expect(overlaps(m.rects[i]!, m.rects[j]!)).toBe(false);
  }
}

for (const v of narrow) {
  test.describe(`${named(v)} phone`, () => {
    test.use({ viewport: { width: v.width, height: v.height } });

    test('the four tier buttons share one row and none clips its label', async ({ page }) => {
      await openGame(page);
      const m = await page.locator('[data-value]').evaluateAll((els) =>
        els.map((e) => ({ top: Math.round(e.getBoundingClientRect().top), clipped: e.scrollWidth > e.clientWidth })),
      );
      expect(m).toHaveLength(4);
      // The selected button sits a few pixels lower, so compare with a tolerance.
      expect(Math.max(...m.map((b) => b.top)) - Math.min(...m.map((b) => b.top))).toBeLessThan(6);
      expect(m.some((b) => b.clipped)).toBe(false);
    });

    test('with Nightmare unlocked the five tier buttons wrap and none clips its label', async ({ page }) => {
      await unlockNightmare(page);
      await openGame(page);
      const m = await page.locator('[data-value]').evaluateAll((els) =>
        els.map((e) => ({ clipped: e.scrollWidth > e.clientWidth, right: e.getBoundingClientRect().right })),
      );
      expect(m).toHaveLength(5);
      expect(m.some((b) => b.clipped)).toBe(false);
      expect(Math.max(...m.map((b) => b.right))).toBeLessThanOrEqual(v.width);
    });

    test('Nightmare puts its 16 slots in two rows of 8 that are easy to tap', async ({ page }) => {
      const m = await measured(page, 'nightmare');
      const { slots } = m;
      expect(rowsOf(slots)).toBe(2);
      expect(slots.slice(0, 8).every((s) => Math.round(s.top) === Math.round(slots[0]!.top))).toBe(true);
      expect(slots.slice(8).every((s) => Math.round(s.top) === Math.round(slots[8]!.top))).toBe(true);
      expect(slots[8]!.top).toBeGreaterThan(slots[0]!.bottom);
      for (const s of slots) expect(s.width).toBeGreaterThanOrEqual(v.width === 320 ? 28 : 32);
      expect(m.scrollW).toBeLessThanOrEqual(m.w);
      expect(m.scrollH).toBeLessThanOrEqual(m.h);
      for (const box of [m.board, m.hotbar]) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(m.w);
        expect(box.bottom).toBeLessThanOrEqual(m.h);
      }
      expect(m.board.bottom).toBeLessThanOrEqual(m.hotbar.top);
    });

    test('Nightmare advertises digit keys 1 to 9 and 0 for the first ten slots', async ({ page }) => {
      await measured(page, 'nightmare');
      await expect(page.locator('svg[role="grid"]')).toHaveAttribute('aria-keyshortcuts', /1 2 3 4 5 6 7 8 9 0$/);
    });

    test('Expert puts all its slots in one row', async ({ page }) => {
      const { slots } = await measured(page, 'expert');
      expect(rowsOf(slots)).toBe(1);
      // Ten slots in one row are 28 px at 375 px wide and 23 px at 320 px wide.
      for (const s of slots) expect(s.width).toBeGreaterThan(v.width === 320 ? 20 : 24);
    });
  });
}

test.describe('portrait phone', () => {
  test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });

  test('the board sits close under the banner', async ({ page }) => {
    await openGame(page);
    await settle(board(page));
    const m = await measure(page);
    const gap = m.board.top - m.bar.bottom;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(24);
  });
});

test.describe('the hotbar follows the window height', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('it is one column when tall enough and two when shortened, keeping the selected tile', async ({ page }) => {
    const { slots } = await measured(page, 'expert');
    expect(columnsOf(slots)).toBe(1);
    await slot(page, 3).click();
    const tile = (await hotbarOrder(page))[3];
    await page.setViewportSize({ width: 915, height: 412 });
    await expect.poll(async () => columnsOf((await measure(page)).slots)).toBe(2);
    const selected = await page.locator('[data-slot][aria-pressed="true"]').getAttribute('data-slot');
    expect((await hotbarOrder(page))[Number(selected)]).toBe(tile);
  });
});

test('resizing from a wide viewport to a small one and back gives the sizes of a fresh load', async ({ page }) => {
  const sizes = async () => {
    const m = await measure(page);
    return { board: Math.round(m.board.width), slot: Math.round(m.slots[0]!.width), layout: m.layout };
  };
  await page.setViewportSize({ width: 900, height: 500 });
  await openGame(page);
  await expect(slot(page, 0)).toBeVisible();
  const direct = await sizes();
  await page.setViewportSize({ width: 1440, height: 800 });
  await expect.poll(async () => (await sizes()).board).toBeGreaterThan(direct.board);
  await page.setViewportSize({ width: 900, height: 500 });
  await expect.poll(sizes).toEqual(direct);
  await page.setViewportSize({ width: 1280, height: 680 });
  await page.setViewportSize({ width: 900, height: 500 });
  await expect.poll(sizes).toEqual(direct);
});
