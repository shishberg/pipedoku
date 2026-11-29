import { expect, test } from '@playwright/test';
import { TOUCH_LIFT } from '../src/components/placement';
import { TIERS } from '../src/engine/tiers';
import { armOf, board, cell, cellPoint, cellsFor, centre, fixedCount, fixedWallsOf, hit, fitsAtStart, hotbarOrder, menuItem, mouseDrag, neighbourOf, openCells, placeable, savedPuzzle, slot, softWalls, touchDrag } from './helpers';

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 1000 } });

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('dragging a hotbar slot onto a cell places the tile and highlights the target', async ({ page }) => {
    const puzzle = await savedPuzzle(page);
    const target = (await cellsFor(page, puzzle, 1))[0]!;
    const wanted = await slot(page, 1).locator('[data-tile]').getAttribute('data-tile');
    const from = await centre(slot(page, 1));
    const to = await cellPoint(page, target);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await expect(page.locator('[data-drag-preview]')).toBeVisible();
    await expect(page.locator('[data-drop-target]')).toBeVisible();
    await expect(page.locator('[data-drop-target]')).not.toHaveAttribute('data-blocked', 'true');
    await page.mouse.up();
    await expect(page.locator('[data-drag-preview]')).toHaveCount(0);
    await expect(cell(page, target).locator('[data-tile]')).toHaveAttribute('data-tile', wanted!);
  });

  test('dropping on a given does nothing, and releasing a slot drag off the board selects the slot', async ({ page }) => {
    const puzzle = await savedPuzzle(page);
    const given = puzzle.givens.findIndex((g) => g !== null);
    const before = await cell(page, given).innerHTML();
    // Some days' puzzles already have an open cell that the givens finish, so count rather than expect none.
    const finished = await page.locator('[data-art] g[data-view="tile"]').count();
    await mouseDrag(page, await centre(slot(page, 0)), await cellPoint(page, given));
    expect(await cell(page, given).innerHTML()).toBe(before);
    await mouseDrag(page, await centre(slot(page, 0)), { x: 5, y: 5 });
    await expect(page.locator('[data-art] g[data-view="tile"]')).toHaveCount(finished);
    await expect(slot(page, 0)).toHaveAttribute('aria-pressed', 'true');
  });

  test('dropping a tile that conflicts with a given shows a blocked target and leaves the board unchanged', async ({ page }) => {
    const puzzle = await savedPuzzle(page);
    const order = await hotbarOrder(page);
    const blocked = openCells(puzzle)
      .flatMap((c) => order.map((t, i) => ({ c, i, t })))
      .find(({ c, t }) => !placeable(puzzle, c, t))!;
    const cells = () => page.locator('[data-art] g[data-view]').evaluateAll((els) => els.map((e) => e.innerHTML));
    const before = await cells();
    const from = await centre(slot(page, blocked.i));
    const to = await cellPoint(page, blocked.c);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await expect(page.locator('[data-drop-target]')).toHaveAttribute('data-blocked', 'true');
    await page.mouse.up();
    await expect(page.locator('[data-drop-target]')).toHaveCount(0);
    expect(await cells()).toEqual(before);
  });

  test('a tile that would change a finished neighbour shows a blocked target, and a drop or tap leaves that neighbour alone', async ({ page }) => {
    const puzzle = await savedPuzzle(page);
    const order = await hotbarOrder(page);
    const found = openCells(puzzle)
      .flatMap((a) => ([1, 2] as const).map((dir) => ({ a, dir, b: neighbourOf(puzzle, a, dir) })))
      .flatMap(({ a, dir, b }) =>
        order.flatMap((tA, iA) =>
          order.map((tB, iB) => ({ a, b, tA, iA, tB, iB, dir })).filter((x) => (tA & (1 << dir)) !== 0 && (x.tB & (1 << ((dir + 2) & 3))) === 0),
        ),
      )
      .find((x) => openCells(puzzle).includes(x.b) && fitsAtStart(puzzle, x.a, x.tA) && fitsAtStart(puzzle, x.b, x.tB));
    if (found === undefined) throw new Error('no pair of neighbouring cells with conflicting tiles');
    await mouseDrag(page, await centre(slot(page, found.iA)), await cellPoint(page, found.a));
    await expect(cell(page, found.a).locator('[data-tile]')).toHaveAttribute('data-tile', String(found.tA));
    const from = await centre(slot(page, found.iB));
    const to = await cellPoint(page, found.b);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await expect(page.locator('[data-drop-target]')).toHaveAttribute('data-blocked', 'true');
    await page.mouse.up();
    await expect(cell(page, found.a).locator('[data-tile]')).toHaveAttribute('data-tile', String(found.tA));
    await slot(page, found.iB).click();
    await hit(page, found.b).click();
    await expect(cell(page, found.a).locator('[data-tile]')).toHaveAttribute('data-tile', String(found.tA));
  });

  test('a slot drag released off the board selects the slot, and stays selected when dragged again', async ({ page }) => {
    await savedPuzzle(page);
    await mouseDrag(page, await centre(slot(page, 1)), { x: 5, y: 5 });
    await expect(slot(page, 1)).toHaveAttribute('aria-pressed', 'true');
    const from = await centre(slot(page, 2));
    await mouseDrag(page, from, { x: from.x + 4, y: from.y - 12 });
    await expect(slot(page, 2)).toHaveAttribute('aria-pressed', 'true');
    await mouseDrag(page, await centre(slot(page, 2)), { x: 5, y: 5 });
    await expect(slot(page, 2)).toHaveAttribute('aria-pressed', 'true');
  });

  test('tapping a slot then cells stamps tiles, and tapping the slot again goes back to cycling walls', async ({ page }) => {
    const puzzle = await savedPuzzle(page);
    const fits = await cellsFor(page, puzzle, 2);
    const a = fits[0]!;
    const apart = (c: number) => ![0, 1, 2, 3].some((d) => neighbourOf(puzzle, a, d) === c);
    const b = fits.find((c) => c !== a && apart(c));
    if (b === undefined) throw new Error('slot 2 fits no two cells that are not neighbours');
    await slot(page, 2).click();
    await hit(page, a).click();
    await hit(page, b).click();
    const wanted = await slot(page, 2).locator('[data-tile]').getAttribute('data-tile');
    await expect(cell(page, a).locator('[data-tile]')).toHaveAttribute('data-tile', wanted!);
    await expect(cell(page, b).locator('[data-tile]')).toHaveAttribute('data-tile', wanted!);
    const near = new Set([a, b, ...[a, b].flatMap((c) => [0, 1, 2, 3].map((d) => neighbourOf(puzzle, c, d)))]);
    const wall = softWalls(puzzle).find((w) => !near.has(w.cell) && !near.has(w.other))!;
    await slot(page, 2).click();
    await hit(page, wall.cell, wall.dir).click();
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
  });

  test('a plain click on a wall changes the arm on both sides of it', async ({ page }) => {
    const wall = softWalls(await savedPuzzle(page))[0]!;
    await hit(page, wall.cell, wall.dir).click();
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
    await expect(armOf(page, wall.other, wall.otherDir)).toHaveAttribute('data-state', 'pipe');
    await hit(page, wall.other, wall.otherDir).click();
    // The next state is none, or ghost when the puzzle's tile set rules none out for this wall. Both sides agree either way.
    await expect(armOf(page, wall.cell, wall.dir)).not.toHaveAttribute('data-state', 'pipe');
    const state = await armOf(page, wall.cell, wall.dir).getAttribute('data-state');
    await expect(armOf(page, wall.other, wall.otherDir)).toHaveAttribute('data-state', state!);
  });

  test('undo and redo buttons step a wall back and forward', async ({ page }) => {
    const wall = softWalls(await savedPuzzle(page))[0]!;
    const undo = page.locator('[data-undo]');
    const redo = page.locator('[data-redo]');
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
    await hit(page, wall.cell, wall.dir).click();
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
    await undo.click();
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'ghost');
    await expect(armOf(page, wall.other, wall.otherDir)).toHaveAttribute('data-state', 'ghost');
    await expect(undo).toBeDisabled();
    await redo.click();
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
    await expect(armOf(page, wall.other, wall.otherDir)).toHaveAttribute('data-state', 'pipe');
    await expect(redo).toBeDisabled();
  });

  test('Ctrl+Z undoes and Ctrl+Shift+Z redoes, without disturbing Shift+arrow', async ({ page }) => {
    const wall = softWalls(await savedPuzzle(page))[0]!;
    await page.locator(`[data-gridcell="${wall.cell}"]`).focus();
    await page.keyboard.press(`Shift+${['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'][wall.dir]}`);
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
    await page.keyboard.press('Control+z');
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'ghost');
    await page.keyboard.press('Control+Shift+z');
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+y');
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
  });

  test('a wall beside a given is fixed: no hover, default cursor, and a click does nothing', async ({ page }) => {
    const wall = fixedWallsOf(await savedPuzzle(page))[0]!;
    const zone = hit(page, wall.cell, wall.dir);
    await expect(zone).toHaveClass(/fixed/);
    expect(await zone.evaluate((el) => getComputedStyle(el).cursor)).toBe('default');
    // The click may move keyboard focus (roving tabindex), so compare wall states, not the markup.
    const states = () => page.locator('[data-arm]').evaluateAll((els) => els.map((e) => e.getAttribute('data-state')));
    const before = await states();
    await zone.hover();
    await expect(page.locator('[data-wall-hover]')).toHaveCount(0);
    await zone.click();
    expect(await states()).toEqual(before);
  });

  test('hovering a free wall previews what a click draws next, one half in each cell', async ({ page }) => {
    const wall = softWalls(await savedPuzzle(page))[0]!;
    await hit(page, wall.cell, wall.dir).hover();
    await expect(page.locator('[data-wall-hover] > g').nth(4).locator('[data-wall-half]')).toHaveCount(2);
    await page.mouse.move(2, 2);
    await expect(page.locator('[data-wall-hover]')).toHaveCount(0);
  });

  test('pressing the mouse on a wall strengthens the preview and draws no triangle, and releasing clears it', async ({ page }) => {
    const wall = softWalls(await savedPuzzle(page))[0]!;
    const zone = hit(page, wall.cell, wall.dir);
    await zone.hover();
    await page.mouse.down();
    await expect(page.locator('[data-wall-hover][data-pressed]')).toHaveCount(1);
    expect(await zone.evaluate((el) => getComputedStyle(el).fill)).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
    await page.mouse.move(2, 2);
    await page.mouse.up();
    await expect(page.locator('[data-wall-hover]')).toHaveCount(0);
    await zone.hover();
    await expect(page.locator('[data-wall-hover]')).toHaveCount(1);
    await expect(page.locator('[data-wall-hover][data-pressed]')).toHaveCount(0);
  });

  test('dragging a placed cell off the board clears it; dragging within the board changes nothing', async ({ page }) => {
    const puzzle = await savedPuzzle(page);
    const [a, b] = await cellsFor(page, puzzle, 0);
    await slot(page, 0).click();
    await hit(page, a!).click();
    await slot(page, 0).click();
    await expect(cell(page, a!)).toHaveAttribute('data-view', 'tile');
    const bBefore = await cell(page, b!).innerHTML();
    await mouseDrag(page, await cellPoint(page, a!), await cellPoint(page, b!));
    await expect(cell(page, a!)).toHaveAttribute('data-view', 'tile');
    expect(await cell(page, b!).innerHTML()).toBe(bBefore);
    await mouseDrag(page, await cellPoint(page, a!), { x: 4, y: 4 });
    await expect(cell(page, a!)).toHaveAttribute('data-view', 'arms');
    await expect(cell(page, a!).locator('[data-arm][data-state="ghost"]')).toHaveCount(4 - fixedCount(puzzle, a!));
  });

  test('digit keys place the numbered tile on the focused cell', async ({ page }) => {
    const [a] = await cellsFor(page, await savedPuzzle(page), 1);
    await page.locator(`[data-gridcell="${a}"]`).focus();
    await page.keyboard.press('2');
    const wanted = await slot(page, 1).locator('[data-tile]').getAttribute('data-tile');
    await expect(cell(page, a!).locator('[data-tile]')).toHaveAttribute('data-tile', wanted!);
  });

  test('key 0 places the tenth tile of an Expert board', async ({ page }) => {
    await page.locator('[data-value="expert"]').click();
    const puzzle = await savedPuzzle(page, 'expert');
    await expect(page.locator('[data-slot]')).toHaveCount(10);
    const [a] = await cellsFor(page, puzzle, 9);
    await page.locator(`[data-gridcell="${a}"]`).focus();
    await page.keyboard.press('0');
    const wanted = await slot(page, 9).locator('[data-tile]').getAttribute('data-tile');
    await expect(cell(page, a!).locator('[data-tile]')).toHaveAttribute('data-tile', wanted!);
  });

  test('Shift+arrow cycles the wall in that direction on both cells', async ({ page }) => {
    const wall = softWalls(await savedPuzzle(page))[0]!;
    await page.locator(`[data-gridcell="${wall.cell}"]`).focus();
    await page.keyboard.press(`Shift+${['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'][wall.dir]}`);
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
    await expect(armOf(page, wall.other, wall.otherDir)).toHaveAttribute('data-state', 'pipe');
  });

  /** An open cell where some tiles fit and some do not, with the tiles that fit and the ones that do not. */
  const mixedCell = async (page: import('@playwright/test').Page) => {
    const puzzle = await savedPuzzle(page);
    const order = await hotbarOrder(page);
    for (const c of openCells(puzzle)) {
      const fits = order.filter((t) => fitsAtStart(puzzle, c, t));
      if (fits.length > 0 && fits.length < order.length) return { puzzle, cell: c, fits, out: order.filter((t) => !fits.includes(t)), order };
    }
    throw new Error('no open cell where only some tiles fit');
  };

  test('right-clicking a cell opens a menu of the tiles; those that do not fit are faded and choosing one places it', async ({ page }) => {
    const { cell: target, fits, out, order } = await mixedCell(page);
    await page.locator(`[data-gridcell="${target}"]`).click({ button: 'right', position: { x: 4, y: 4 }, force: true });
    const menu = page.locator('[role="menu"]');
    await expect(menu).toBeVisible();
    await expect(menu.locator('[role="menuitem"]')).toHaveCount(order.length);
    expect(await menu.locator('[role="menuitem"] [data-tile]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-tile'))))).toEqual(order);
    for (const t of fits) await expect(menuItem(page, t)).not.toHaveAttribute('aria-disabled', 'true');
    for (const t of out) {
      await expect(menuItem(page, t)).toHaveAttribute('aria-disabled', 'true');
      await expect(menuItem(page, t).locator('svg')).toHaveCSS('opacity', '0.35');
    }
    await menuItem(page, out[0]!).click({ force: true });
    await expect(menu).toBeVisible();
    await menuItem(page, fits[0]!).click();
    await expect(menu).toHaveCount(0);
    await expect(cell(page, target).locator('[data-tile]')).toHaveAttribute('data-tile', String(fits[0]));
  });

  test('a right-click does not cycle a wall, and Escape closes the menu and returns focus to the cell', async ({ page }) => {
    const wall = softWalls(await savedPuzzle(page))[0]!;
    const zone = hit(page, wall.cell, wall.dir);
    await zone.click({ button: 'right' });
    await expect(page.locator('[role="menu"]')).toBeVisible();
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'ghost');
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="menu"]')).toHaveCount(0);
    await expect(page.locator(`[data-gridcell="${wall.cell}"]`)).toBeFocused();
  });

  test('the keyboard opens the menu on a focused cell, moves through it and places a tile with Enter', async ({ page }) => {
    const { cell: target, fits } = await mixedCell(page);
    await page.locator(`[data-gridcell="${target}"]`).focus();
    await page.keyboard.press('ContextMenu');
    await expect(page.locator('[role="menu"]')).toBeVisible();
    await expect(menuItem(page, fits[0]!)).toBeFocused();
    const next = fits[1];
    if (next !== undefined) {
      while (!(await menuItem(page, next).evaluate((e) => e === document.activeElement))) await page.keyboard.press('ArrowRight');
    }
    await page.keyboard.press('Enter');
    await expect(page.locator('[role="menu"]')).toHaveCount(0);
    await expect(cell(page, target).locator('[data-tile]')).toHaveAttribute('data-tile', String(next ?? fits[0]));
    await expect(page.locator(`[data-gridcell="${target}"]`)).toBeFocused();
  });

  test('right-clicking a finished cell marks its tile and offers the tiles that fit as swaps', async ({ page }) => {
    const { cell: target, fits } = await mixedCell(page);
    const open = () => page.locator(`[data-gridcell="${target}"]`).click({ button: 'right', position: { x: 4, y: 4 }, force: true });
    const menu = page.locator('[role="menu"]');
    await open();
    await menuItem(page, fits[0]!).click();
    await expect(menu).toHaveCount(0);
    await open();
    await expect(menu).toBeVisible();
    await expect(menuItem(page, fits[0]!)).toHaveAttribute('aria-current', 'true');
    await expect(menuItem(page, fits[0]!)).toBeFocused();
    await expect(menu.locator('[aria-current="true"]')).toHaveCount(1);
    await menuItem(page, fits[0]!).click();
    await expect(menu).toHaveCount(0);
    await expect(cell(page, target).locator('[data-tile]')).toHaveAttribute('data-tile', String(fits[0]));
    await open();
    const swap = (await menu.locator('[role="menuitem"]:not([aria-disabled="true"]):not([aria-current])').first().locator('[data-tile]').getAttribute('data-tile'))!;
    await menuItem(page, Number(swap)).click();
    await expect(cell(page, target).locator('[data-tile]')).toHaveAttribute('data-tile', swap);
  });

  test('a pointerdown outside the menu closes it', async ({ page }) => {
    const { cell: target } = await mixedCell(page);
    await page.locator(`[data-gridcell="${target}"]`).click({ button: 'right', position: { x: 4, y: 4 }, force: true });
    await expect(page.locator('[role="menu"]')).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(page.locator('[role="menu"]')).toHaveCount(0);
  });

  test('progress survives a reload without generating the puzzle again', async ({ page }) => {
    const [a] = await cellsFor(page, await savedPuzzle(page), 3);
    await slot(page, 3).click();
    await hit(page, a!).click();
    const placed = await cell(page, a!).innerHTML();
    let workers = 0;
    page.on('worker', () => workers++);
    await page.reload();
    await board(page).waitFor();
    expect(await cell(page, a!).innerHTML()).toBe(placed);
    expect(workers).toBe(0);
  });

  test('remembers the last tier across a reload', async ({ page }) => {
    await page.locator('[data-value="medium"]').click();
    await board(page).waitFor();
    await page.reload();
    await expect(page.locator('[data-value="medium"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('reset needs a second tap and returns the board to the givens', async ({ page }) => {
    const walls = softWalls(await savedPuzzle(page));
    const first = walls[0]!;
    const second = walls.find((w) => w.index !== first.index)!;
    // A click sets pipe, or none when the puzzle's tile set rules pipe out, so each test reads the state the click gave.
    await hit(page, first.cell, first.dir).click();
    const firstState = await armOf(page, first.cell, first.dir).getAttribute('data-state');
    expect(firstState).not.toBe('ghost');
    const reset = page.locator('[data-reset]');
    await reset.click();
    await expect(reset).toHaveAttribute('data-armed', 'true');
    await expect(armOf(page, first.cell, first.dir)).toHaveAttribute('data-state', firstState!);
    await reset.click();
    await expect(reset).toHaveAttribute('data-armed', 'false');
    await expect(armOf(page, first.cell, first.dir)).toHaveAttribute('data-state', 'ghost');
    await hit(page, second.cell, second.dir).click();
    const secondState = await armOf(page, second.cell, second.dir).getAttribute('data-state');
    expect(secondState).not.toBe('ghost');
    await reset.click();
    await page.waitForTimeout(3200);
    await expect(reset).toHaveAttribute('data-armed', 'false');
    await expect(armOf(page, second.cell, second.dir)).toHaveAttribute('data-state', secondState!);
  });

  test('solving marks the tier, survives a reload, and locks the board until reset', async ({ page }) => {
    const puzzle = await savedPuzzle(page);
    const open = openCells(puzzle);
    const order = await hotbarOrder(page);
    for (const i of open) {
      const wanted = slot(page, order.indexOf(puzzle.solution[i]!));
      if ((await wanted.getAttribute('aria-pressed')) !== 'true') await wanted.click();
      if ((await hit(page, i).count()) === 0) break;
      await hit(page, i).click();
    }
    await expect(page.locator('[data-value="easy"] [data-badge]')).toBeVisible();
    const probe = open[0]!;
    const solved = await cell(page, probe).innerHTML();
    await slot(page, (order.indexOf(puzzle.solution[probe]!) + 1) % order.length).click();
    await expect(hit(page, probe)).toHaveCount(0);
    expect(await cell(page, probe).innerHTML()).toBe(solved);
    await page.reload();
    await expect(page.locator('[data-value="easy"] [data-badge]')).toBeVisible();
    await page.locator('[data-reset]').click();
    await page.locator('[data-reset]').click();
    const wall = softWalls(puzzle)[0]!;
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'ghost');
    await expect(page.locator('[data-value="easy"] [data-badge]')).toBeVisible();
  });
});

const VIEWPORTS: [string, number, number][] = [
  ['small landscape phone 568x320', 568, 320],
  ['landscape phone 667x375', 667, 375],
  ['small laptop 900x500', 900, 500],
  ['small laptop 1024x600', 1024, 600],
  ['laptop 1280x680', 1280, 680],
  ['laptop 1280x800', 1280, 800],
  ['laptop 1440x900', 1440, 900],
  ['iPhone SE 375x667', 375, 667],
  ['phone 390x844', 390, 844],
  ['phone 430x932', 430, 932],
  ['landscape phone 844x390', 844, 390],
];

for (const [name, width, height] of VIEWPORTS) {
  test.describe(name, () => {
    test.use({ viewport: { width, height } });

    for (const tier of ['easy', 'hard', 'expert']) {
      test(`${tier}: title, board and hotbar fit without scrolling`, async ({ page }) => {
        await page.goto('/');
        await page.locator(`[data-value="${tier}"]`).click();
        await expect(page.locator('[data-slot]').first()).toBeVisible();
        const m = await page.evaluate(() => {
          const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
          const hotbar = rect('[role="toolbar"]');
          const board = rect('[data-board]');
          return {
            hotbarBottom: hotbar.bottom,
            hotbarRight: hotbar.right,
            boardBottom: board.bottom,
            titleTop: rect('h1').top,
            scrollW: document.documentElement.scrollWidth,
            scrollH: document.documentElement.scrollHeight,
            w: window.innerWidth,
            h: window.innerHeight,
          };
        });
        expect(m.hotbarBottom).toBeLessThanOrEqual(m.h);
        expect(m.boardBottom).toBeLessThanOrEqual(m.h);
        expect(m.hotbarRight).toBeLessThanOrEqual(m.w);
        expect(m.titleTop).toBeGreaterThanOrEqual(0);
        expect(m.scrollW).toBeLessThanOrEqual(m.w);
        expect(m.scrollH).toBeLessThanOrEqual(m.h);
      });
    }
  });
}

/** Viewport and the smallest board that fits it. */
const ROW_VIEWPORTS: [number, number, number][] = [
  [568, 320, 140],
  [667, 375, 230],
  [844, 390, 330],
  [900, 500, 400],
  [1024, 600, 480],
  [1280, 680, 560],
  [1440, 800, 560],
];

const measureLayout = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const rect = (s: string) => {
      const r = document.querySelector(s)!.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    const slots = [...document.querySelectorAll('[data-slot]')].map((e) => e.getBoundingClientRect());
    return {
      layout: document.querySelector('.shell')!.getAttribute('data-layout'),
      bar: rect('header'),
      board: rect('[data-board]'),
      hotbar: rect('[role="toolbar"]'),
      slots: slots.map((r) => ({ left: Math.round(r.left), top: Math.round(r.top), width: r.width, height: r.height })),
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      w: window.innerWidth,
      h: window.innerHeight,
    };
  });

for (const [width, height, leastBoard] of ROW_VIEWPORTS) {
  test.describe(`side header ${width}x${height}`, () => {
    test.use({ viewport: { width, height } });

    for (const tier of ['easy', 'medium', 'hard', 'expert']) {
      test(`${tier}: slots stay tappable and nothing overflows`, async ({ page }) => {
        await page.goto('/');
        await page.locator(`[data-value="${tier}"]`).click();
        await expect(page.locator('[data-slot]').first()).toBeVisible();
        const m = await measureLayout(page);
        expect(m.layout).toBe('row');
        expect(m.slots).toHaveLength(TIERS[tier as keyof typeof TIERS].size);
        expect(new Set(m.slots.map((s) => s.left)).size).toBe(1);
        expect(new Set(m.slots.map((s) => s.top)).size).toBe(m.slots.length);
        // One column of up to ten slots: 40px where the height allows, and as large as it can be where it does not.
        const least = Math.min(40, (m.h - 40 - 6 - 11 * 8) / 10 - 1);
        for (const s of m.slots) {
          expect(s.width).toBeGreaterThanOrEqual(least);
          expect(Math.abs(s.width - s.height)).toBeLessThan(1);
        }
        expect(m.board.width).toBeGreaterThanOrEqual(leastBoard);
        expect(m.bar.right).toBeLessThanOrEqual(m.board.left);
        expect(m.bar.left).toBeGreaterThanOrEqual(0);
        expect(m.bar.bottom).toBeLessThanOrEqual(m.h);
        expect(m.hotbar.bottom).toBeLessThanOrEqual(m.h);
        expect(m.hotbar.right).toBeLessThanOrEqual(m.w);
        expect(m.board.bottom).toBeLessThanOrEqual(m.h);
        expect(m.board.right).toBeLessThan(m.hotbar.left);
        expect(m.scrollW).toBeLessThanOrEqual(m.w);
        expect(m.scrollH).toBeLessThanOrEqual(m.h);
        // Nothing in the header pokes out of it.
        const escaped = await page.evaluate(() => {
          const bar = document.querySelector('header')!.getBoundingClientRect();
          return [...document.querySelectorAll('header h1, header button')].filter((e) => {
            const r = e.getBoundingClientRect();
            return r.left < bar.left || r.right > bar.right || r.top < bar.top || r.bottom > bar.bottom;
          }).length;
        });
        expect(escaped).toBe(0);
      });
    }
  });
}

for (const [width, height] of [
  [1280, 680],
  [1440, 800],
]) {
  test.describe(`laptop ${width}x${height}`, () => {
    test.use({ viewport: { width: width!, height: height! } });

    test('the header sits left of a large board and the tops line up', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('[data-slot]').first()).toBeVisible();
      const m = await measureLayout(page);
      expect(m.layout).toBe('row');
      expect(m.board.width).toBeGreaterThanOrEqual(560);
      expect(m.bar.right).toBeLessThanOrEqual(m.board.left);
      expect(Math.abs(m.bar.top - m.board.top)).toBeLessThanOrEqual(3);
      expect(Math.abs(m.bar.top - m.hotbar.top)).toBeLessThanOrEqual(3);
    });
  });
}

for (const [width, height] of [
  [1728, 1000],
  [1024, 768],
  [390, 844],
]) {
  test(`${width}x${height} keeps the header above the board`, async ({ page }) => {
    await page.setViewportSize({ width: width!, height: height! });
    await page.goto('/');
    await expect(page.locator('.shell')).toHaveAttribute('data-layout', 'column');
  });
}

test('resizing from a wide viewport to a small one and back gives the sizes of a fresh load', async ({ page }) => {
  const sizes = async () => {
    const m = await measureLayout(page);
    return { board: Math.round(m.board.width), slot: Math.round(m.slots[0]!.width), layout: m.layout };
  };
  await page.setViewportSize({ width: 900, height: 500 });
  await page.goto('/');
  await expect(page.locator('[data-slot]').first()).toBeVisible();
  const direct = await sizes();
  await page.setViewportSize({ width: 1440, height: 800 });
  await expect.poll(async () => (await sizes()).board).toBeGreaterThan(direct.board);
  await page.setViewportSize({ width: 900, height: 500 });
  await expect.poll(sizes).toEqual(direct);
  await page.setViewportSize({ width: 1280, height: 680 });
  await page.setViewportSize({ width: 900, height: 500 });
  await expect.poll(sizes).toEqual(direct);
});

for (const width of [320, 375]) {
  test.describe(`${width}px wide`, () => {
    test.use({ viewport: { width, height: 740 } });

    test('the top bar fits: every control is inside the viewport and none overlap', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('[data-undo]')).toBeVisible();
      await expect(page.locator('[data-value]')).toHaveText(['Easy', 'Medium', 'Hard', 'Expert']);
      const m = await page.evaluate(() => {
        const bar = document.querySelector('header')!.getBoundingClientRect();
        const rects = ['h1', ...['easy', 'medium', 'hard', 'expert'].map((t) => `[data-value="${t}"]`), '[data-undo]', '[data-redo]', '[data-reset]', '[data-theme-toggle]'].map((s) => {
          const r = document.querySelector(s)!.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        });
        return { bar: { left: bar.left, right: bar.right, top: bar.top, bottom: bar.bottom }, rects, scroll: document.documentElement.scrollWidth, inner: window.innerWidth };
      });
      expect(m.scroll).toBeLessThanOrEqual(m.inner);
      for (const r of m.rects) {
        expect(r.left).toBeGreaterThanOrEqual(0);
        expect(r.right).toBeLessThanOrEqual(m.inner);
        expect(r.left).toBeGreaterThanOrEqual(m.bar.left);
        expect(r.right).toBeLessThanOrEqual(m.bar.right);
        expect(r.bottom).toBeLessThanOrEqual(m.bar.bottom);
      }
      const overlaps = (a: (typeof m.rects)[0], b: (typeof m.rects)[0]) =>
        a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      for (let i = 0; i < m.rects.length; i++) {
        for (let j = i + 1; j < m.rects.length; j++) expect(overlaps(m.rects[i]!, m.rects[j]!)).toBe(false);
      }
    });

    test('the four tier buttons share one row and none clips its label', async ({ page }) => {
      await page.goto('/');
      const m = await page.locator('[data-value]').evaluateAll((els) =>
        els.map((e) => ({ top: Math.round(e.getBoundingClientRect().top), clipped: e.scrollWidth > e.clientWidth })),
      );
      expect(m).toHaveLength(4);
      // The selected button sits a few pixels lower, so compare with a tolerance.
      expect(Math.max(...m.map((b) => b.top)) - Math.min(...m.map((b) => b.top))).toBeLessThan(6);
      expect(m.some((b) => b.clipped)).toBe(false);
    });

    test('Expert fits without horizontal scroll and all its slots are visible in one row', async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await page.goto('/');
      await page.locator('[data-value="expert"]').click();
      await expect(page.locator('[data-slot]')).toHaveCount(TIERS.expert.size);
      const metrics = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        inner: window.innerWidth,
        lefts: [...document.querySelectorAll('[data-slot]')].map((s) => s.getBoundingClientRect().left),
        rights: [...document.querySelectorAll('[data-slot]')].map((s) => s.getBoundingClientRect().right),
        tops: [...document.querySelectorAll('[data-slot]')].map((s) => Math.round(s.getBoundingClientRect().top)),
        widths: [...document.querySelectorAll('[data-slot]')].map((s) => s.getBoundingClientRect().width),
      }));
      expect(metrics.scroll).toBeLessThanOrEqual(metrics.inner);
      expect(Math.min(...metrics.lefts)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...metrics.rights)).toBeLessThanOrEqual(metrics.inner);
      for (const s of await page.locator('[data-slot]').all()) await expect(s).toBeVisible();
      expect(new Set(metrics.tops).size).toBe(1);
      // Ten slots in one row are 28 px at 375 px wide and 23 px at 320 px wide.
      expect(Math.min(...metrics.widths)).toBeGreaterThan(width === 375 ? 24 : 20);
    });
  });
}

test.describe('win', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  async function solve(page: import('@playwright/test').Page): Promise<number[]> {
    const puzzle = await savedPuzzle(page);
    const open = openCells(puzzle);
    const order = await page.locator('[data-slot] [data-tile]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-tile'))));
    for (const i of open) {
      const wanted = slot(page, order.indexOf(puzzle.solution[i]!));
      if ((await wanted.getAttribute('aria-pressed')) !== 'true') await wanted.click();
      if ((await hit(page, i).count()) === 0) break;
      await hit(page, i).click();
    }
    return open;
  }

  test('water flows, tiles bounce, then the check and confetti arrive', async ({ page }) => {
    await page.goto('/');
    await solve(page);
    await expect(page.locator('[data-water][data-mode="animate"]').first()).toBeAttached();
    await expect(page.locator('[data-value="easy"] [data-badge]')).toHaveCount(0);
    await expect(page.locator('[data-piece]').first()).toBeAttached({ timeout: 4000 });
    await expect(page.locator('[data-value="easy"] [data-badge]')).toBeVisible();
  });

  test('a solved board shown after a reload is finished water with no animation', async ({ page }) => {
    await page.goto('/');
    await solve(page);
    await expect(page.locator('[data-value="easy"] [data-badge]')).toBeVisible({ timeout: 4000 });
    await page.reload();
    await board(page).waitFor();
    await expect(page.locator('[data-water]').first()).toBeAttached();
    await expect(page.locator('[data-water][data-mode="animate"]')).toHaveCount(0);
    await expect(page.locator('[data-piece]')).toHaveCount(0);
  });

  test('undoing a reset of a solved board shows it finished, with no replay of the win', async ({ page }) => {
    await page.goto('/');
    await solve(page);
    await expect(page.locator('[data-value="easy"] [data-badge]')).toBeVisible({ timeout: 4000 });
    // Confetti pieces from the first win stay in the DOM, so tag them: a replay would replace them.
    await page.locator('[data-piece]').evaluateAll((els) => els.forEach((e) => e.setAttribute('data-old', '')));
    await page.locator('[data-reset]').click();
    await page.locator('[data-reset]').click();
    await expect(page.locator('[data-water]')).toHaveCount(0);
    await page.locator('[data-undo]').click();
    await expect(page.locator('[data-water]').first()).toBeAttached();
    await expect(page.locator('[data-water][data-mode="animate"]')).toHaveCount(0);
    await expect(page.locator('[data-value="easy"] [data-badge]')).toBeVisible();
    await page.waitForTimeout(3500);
    await expect(page.locator('[data-water][data-mode="animate"]')).toHaveCount(0);
    await expect(page.locator('[data-piece]:not([data-old])')).toHaveCount(0);
  });

  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('shows the water-filled board and the check without bounce or confetti', async ({ page }) => {
      await page.goto('/');
      await solve(page);
      await expect(page.locator('[data-value="easy"] [data-badge]')).toBeVisible({ timeout: 2000 });
      await expect(page.locator('.bounce')).toHaveCount(0);
      expect(await page.locator('[data-piece]').first().evaluate((el) => getComputedStyle(el).display)).toBe('none');
    });
  });
});

test.describe('touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('dragging a slot places a tile, aimed from above the finger', async ({ page, context }) => {
    await page.goto('/');
    const puzzle = await savedPuzzle(page);
    const target = (await cellsFor(page, puzzle, 1))[0]!;
    const cdp = await context.newCDPSession(page);
    const from = await centre(slot(page, 1));
    const to = await cellPoint(page, target);
    await touchDrag(cdp, from, { x: to.x, y: to.y + TOUCH_LIFT });
    const wanted = await slot(page, 1).locator('[data-tile]').getAttribute('data-tile');
    await expect(cell(page, target).locator('[data-tile]')).toHaveAttribute('data-tile', wanted!);
  });

  test('dragging a placed cell far off the board clears it', async ({ page, context }) => {
    await page.goto('/');
    const [a] = await cellsFor(page, await savedPuzzle(page), 0);
    await slot(page, 0).tap();
    await hit(page, a!).tap();
    await slot(page, 0).tap();
    await expect(cell(page, a!)).toHaveAttribute('data-view', 'tile');
    const cdp = await context.newCDPSession(page);
    await touchDrag(cdp, await cellPoint(page, a!), { x: 30, y: 20 });
    await expect(cell(page, a!)).toHaveAttribute('data-view', 'arms');
  });

  test('releasing a placed cell dragged across the board keeps it, even in the top row', async ({ page, context }) => {
    await page.goto('/');
    const puzzle = await savedPuzzle(page);
    const open = openCells(puzzle);
    const order = await hotbarOrder(page);
    const top = open.find((i) => i < puzzle.givens.length ** 0.5 && placeable(puzzle, i, order[0]!))!;
    const other = open.find((i) => i !== top)!;
    await slot(page, 0).tap();
    await hit(page, top).tap();
    await slot(page, 0).tap();
    await expect(cell(page, top)).toHaveAttribute('data-view', 'tile');
    const cdp = await context.newCDPSession(page);
    await touchDrag(cdp, await cellPoint(page, top), await cellPoint(page, other));
    await expect(cell(page, top)).toHaveAttribute('data-view', 'tile');
  });

  test('a finger wobble during a tap is still a tap', async ({ page, context }) => {
    await page.goto('/');
    const wall = softWalls(await savedPuzzle(page))[0]!;
    const cdp = await context.newCDPSession(page);
    const from = await centre(hit(page, wall.cell, wall.dir));
    await touchDrag(cdp, from, { x: from.x + 8, y: from.y });
    await expect(page.locator('[data-drag-preview]')).toHaveCount(0);
    await expect(armOf(page, wall.cell, wall.dir)).toHaveAttribute('data-state', 'pipe');
    await expect(armOf(page, wall.other, wall.otherDir)).toHaveAttribute('data-state', 'pipe');
  });

  test('tap-to-place works with a finger', async ({ page }) => {
    await page.goto('/');
    const puzzle = await savedPuzzle(page);
    const fits = await cellsFor(page, puzzle, 4);
    const a = fits[0]!;
    // Neighbours would be blocked if either is finished, so the second cell must not touch the first.
    const b = fits.find((c) => c !== a && ![0, 1, 2, 3].some((d) => neighbourOf(puzzle, a, d) === c));
    if (b === undefined) throw new Error('slot 4 fits no two cells that are not neighbours');
    await slot(page, 4).tap();
    await hit(page, a).tap();
    await hit(page, b).tap();
    await expect(cell(page, a)).toHaveAttribute('data-view', 'tile');
    await expect(cell(page, b)).toHaveAttribute('data-view', 'tile');
  });

  test('only draggable things opt out of browser panning, so a swipe on the board strip still scrolls the page', async ({ page }) => {
    await page.goto('/');
    await savedPuzzle(page);
    const touchAction = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).touchAction);
    expect(await touchAction('[data-slot]')).toBe('none');
    expect(await touchAction('[data-board]')).toBe('manipulation');
    expect(await touchAction('[data-board] svg[aria-hidden]')).toBe('manipulation');
    expect(await touchAction('[data-board] svg[role="grid"]')).toBe('none');
  });
});
