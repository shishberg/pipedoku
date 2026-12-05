import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { hotbarOrder } from '../engine/hotbarOrder';
import { fixturePuzzle, smallPuzzle, solve } from '../game/testing';
import { createGame, type Game } from '../game/game';
import BoardView from './BoardView.vue';

const setup = (order?: (tiles: number[]) => number[]) => {
  const game = createGame(smallPuzzle());
  const tiles = hotbarOrder(game.puzzle.tiles, 'row');
  const wrapper = mount(BoardView, { props: { game, tiles: order ? order(tiles) : tiles }, attachTo: document.body });
  return { game, wrapper };
};
const hit = (w: ReturnType<typeof setup>['wrapper'], cell: number, dir: number) =>
  w.find(`[data-hit][data-cell="${cell}"][data-dir="${dir}"]`);
const arm = (w: ReturnType<typeof setup>['wrapper'], cell: number, dir: number) =>
  w.find(`[data-art] [data-cell="${cell}"] [data-arm][data-dir="${dir}"]`);
const cellEl = (w: ReturnType<typeof setup>['wrapper'], cell: number) =>
  w.find(`[data-art] [data-cell="${cell}"]`);
const place = async (w: ReturnType<typeof setup>['wrapper'], cell: number, tile: number) => {
  (w.props('game') as Game).placeTile(cell, tile);
  await w.vm.$nextTick();
};
/** The wall preview as drawn at the board's own place, not at a wrapped offset. */
const previewCentre = (w: ReturnType<typeof setup>['wrapper']) => w.find('[data-wall-hover] [data-offset="0:0"]');
const mouse = { pointerType: 'mouse' };

describe('BoardView', () => {
  it('is a labelled grid of rows and cells, with no visible text', () => {
    const { wrapper } = setup();
    expect(wrapper.find('svg[role="grid"]').attributes('role')).toBe('grid');
    expect(wrapper.findAll('[role="row"]')).toHaveLength(4);
    expect(wrapper.findAll('[role="gridcell"]')).toHaveLength(16);
    expect(wrapper.find('[data-gridcell="6"]').attributes('aria-label')).toMatch(/^row 2 column 3/);
    expect(wrapper.find('[data-gridcell="0"]').attributes('aria-label')).toBe('row 1 column 1, given');
    expect(wrapper.find('svg[role="grid"]').text()).toBe('');
  });

  it('describes the arm states of an open cell in its label', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 5, 1).trigger('click');
    expect(wrapper.find('[data-gridcell="5"]').attributes('aria-label')).toBe(
      'row 2 column 2, north undecided, east pipe, south undecided, west undecided',
    );
  });

  it('gives each open cell four pointer-only arm zones hidden from assistive tech', () => {
    const { wrapper } = setup();
    const zones = wrapper.findAll('[data-hit][data-cell="5"]');
    expect(zones).toHaveLength(4);
    for (const z of zones) expect(z.attributes('aria-hidden')).toBe('true');
    expect(wrapper.findAll('[role="button"]')).toHaveLength(0);
  });

  it('cycles a wall ghost, pipe, none, ghost when clicked, on both sides of it', async () => {
    const { wrapper } = setup();
    const states: (string | undefined)[] = [arm(wrapper, 5, 1).attributes('data-state')];
    for (let i = 0; i < 3; i++) {
      await hit(wrapper, 5, 1).trigger('click');
      states.push(arm(wrapper, 5, 1).attributes('data-state'));
      expect(arm(wrapper, 6, 3).attributes('data-state')).toBe(states.at(-1));
    }
    expect(states).toEqual(['ghost', 'pipe', 'none', 'ghost']);
  });

  it('changes the facing arm of the neighbour across the wrap with one click', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 7, 1).trigger('click');
    expect(arm(wrapper, 7, 1).attributes('data-state')).toBe('pipe');
    expect(arm(wrapper, 4, 3).attributes('data-state')).toBe('pipe');
    await hit(wrapper, 13, 2).trigger('click');
    expect(arm(wrapper, 13, 2).attributes('data-state')).toBe('pipe');
    expect(arm(wrapper, 1, 0).attributes('data-state')).toBe('pipe');
  });

  it('marks a wall beside a given as fixed and ignores clicks on it', async () => {
    const { wrapper, game } = setup();
    expect(hit(wrapper, 1, 3).classes()).toContain('fixed');
    expect(hit(wrapper, 3, 1).classes()).toContain('fixed');
    expect(hit(wrapper, 5, 1).classes()).not.toContain('fixed');
    const before = game.board;
    await hit(wrapper, 1, 3).trigger('click');
    await hit(wrapper, 3, 1).trigger('click');
    expect(game.board).toBe(before);
    expect(arm(wrapper, 1, 3).attributes('data-state')).toBe('pipe');
    expect(arm(wrapper, 3, 1).attributes('data-state')).toBe('none');
  });

  it('highlights the whole wall while the mouse is over it, but not a fixed wall', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 5, 1).trigger('pointerenter', { pointerType: 'mouse' });
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(true);
    await hit(wrapper, 5, 1).trigger('pointerleave');
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(false);
    await hit(wrapper, 1, 3).trigger('pointerenter', { pointerType: 'mouse' });
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(false);
  });
  it('previews a pipe with the same hand-drawn shape the placed pipe gets', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 5, 1).trigger('pointerenter', { pointerType: 'mouse' });
    const centre = () => previewCentre(wrapper);
    const previewOutline = (cell: number) => centre().find(`[data-wall-half="${cell}"] [data-preview-outline]`).attributes('d');
    const previewBody = centre().findAll('[data-preview-fills] path').map((p) => p.attributes('d'));
    expect(previewBody).toHaveLength(2);
    for (const d of previewBody) expect(d).toMatch(/^M.+Z$/);
    const outlines = [previewOutline(5), previewOutline(6)];
    expect(outlines[0]).not.toMatch(/^M[\d.]+ -?[\d.]+V/);
    await hit(wrapper, 5, 1).trigger('click');
    for (const [i, cell] of [5, 6].entries()) {
      expect(cellEl(wrapper, cell).find('[data-draft-outline]').attributes('d')).toBe(outlines[i]);
      expect(cellEl(wrapper, cell).find('[data-draft-body]').attributes('d')).toBe(previewBody[i]);
    }
  });

  it('previews a pipe on a cell with no other arms as the lone arm the click will draw', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 5, 1).trigger('pointerenter', { pointerType: 'mouse' });
    const centre = previewCentre(wrapper);
    const outline = centre.find('[data-wall-half="5"] [data-preview-outline]');
    const body = centre.findAll('[data-preview-fills] path')[0]!;
    expect(outline.attributes('clip-path')).toBeUndefined();
    expect(body.attributes('clip-path')).toBeUndefined();
    const [outlineD, bodyD] = [outline.attributes('d'), body.attributes('d')];
    await hit(wrapper, 5, 1).trigger('click');
    expect(cellEl(wrapper, 5).find('[data-draft-outline]').attributes('d')).toBe(outlineD);
    expect(cellEl(wrapper, 5).find('[data-draft-body]').attributes('d')).toBe(bodyD);
  });

  it('previews the state a click gives, skipping one the puzzle rules out', async () => {
    const { wrapper } = setup();
    // An L at cell 5 (north and east pipes). Clearing its east wall would leave a stub, which the L-only set rules out.
    await place(wrapper, 5, 3);
    await hit(wrapper, 5, 1).trigger('pointerenter', { pointerType: 'mouse' });
    const halves = () => previewCentre(wrapper).findAll('[data-wall-half]');
    expect(halves().map((h) => h.attributes('data-next'))).toEqual(['ghost', 'ghost']);
    await hit(wrapper, 5, 1).trigger('click');
    expect(arm(wrapper, 5, 1).attributes('data-state')).toBe('ghost');
    expect(arm(wrapper, 6, 3).attributes('data-state')).toBe('ghost');
  });

  it('shows the hover preview pressed while the mouse is down on the wall, and clears it on release, cancel and leave', async () => {
    const { wrapper } = setup();
    const pressed = () => wrapper.find('[data-wall-hover]').attributes('data-pressed');
    const mouse = { pointerType: 'mouse' };
    await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
    expect(pressed()).toBeUndefined();
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) {
      await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
      await hit(wrapper, 5, 1).trigger('pointerdown', mouse);
      expect(pressed(), end).toBe('true');
      await hit(wrapper, 5, 1).trigger(end, mouse);
      expect(wrapper.find('[data-wall-hover][data-pressed]').exists(), end).toBe(false);
    }
  });

  it('clears the pressed preview when the button is released anywhere, not only over the wall', async () => {
    const { wrapper } = setup();
    const mouse = { pointerType: 'mouse' };
    await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
    await hit(wrapper, 5, 1).trigger('pointerdown', mouse);
    expect(wrapper.find('[data-wall-hover][data-pressed]').exists()).toBe(true);
    window.dispatchEvent(new Event('pointerup'));
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(true);
    expect(wrapper.find('[data-wall-hover][data-pressed]').exists()).toBe(false);
  });

  it('never shows a pressed preview for touch', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 5, 1).trigger('pointerdown', { pointerType: 'touch' });
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(false);
  });

  it('draws the pressed preview again from scratch after a press that ended outside the board', async () => {
    const { wrapper } = setup();
    const mouse = { pointerType: 'mouse' };
    await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
    await hit(wrapper, 5, 1).trigger('pointerdown', mouse);
    await hit(wrapper, 5, 1).trigger('pointerleave', mouse);
    await hit(wrapper, 5, 2).trigger('pointerenter', mouse);
    expect(wrapper.find('[data-wall-hover]').attributes('data-pressed')).toBeUndefined();
  });

  it('shows no band for a wall fixed by a given', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 1, 3).trigger('pointerenter', { pointerType: 'mouse' });
    expect(wrapper.find('[data-wall-half]').exists()).toBe(false);
  });

  it('shows a blocked drop target differently from a normal one', async () => {
    const { wrapper } = setup();
    await wrapper.setProps({ placing: { tile: 12, drag: { cell: 1 } } });
    expect(wrapper.find('[data-drop-target]').attributes('data-blocked')).toBeUndefined();
    await wrapper.setProps({ placing: { tile: 3, drag: { cell: 1 } } });
    expect(wrapper.find('[data-drop-target]').attributes('data-blocked')).toBe('true');
  });

  it('shows an untouched cell as four faint dashed ghost arms, and a pencil sketch once a pipe is drawn', async () => {
    const { wrapper } = setup();
    expect(cellEl(wrapper, 5).findAll('[data-ghost-edge]')).toHaveLength(4);
    expect(cellEl(wrapper, 5).findAll('[data-arm] rect')).toHaveLength(0);
    expect(cellEl(wrapper, 5).find('[data-class="draft"]').exists()).toBe(false);
    await hit(wrapper, 5, 1).trigger('click');
    expect(cellEl(wrapper, 5).findAll('[data-ghost-edge]')).toHaveLength(3);
    expect(cellEl(wrapper, 5).find('[data-class="draft"]').attributes('data-mask')).toBe('2');
  });

  it('draws a pencil line across an arm set to no pipe, in place of its ghost arm', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 5, 1).trigger('click');
    await hit(wrapper, 5, 1).trigger('click');
    expect(arm(wrapper, 5, 1).attributes('data-state')).toBe('none');
    expect(arm(wrapper, 5, 1).findAll('[data-wall-mark]')).toHaveLength(1);
    expect(arm(wrapper, 5, 1).find('[data-ghost-edge]').exists()).toBe(false);
    expect(cellEl(wrapper, 5).findAll('[data-ghost-edge]')).toHaveLength(3);
    expect(cellEl(wrapper, 5).find('[data-cap]').exists()).toBe(false);
  });

  it('draws each cell grid line above its ghost arms, and no under-pipe line on an unfinished cell', () => {
    const { wrapper } = setup();
    const kids = [...cellEl(wrapper, 5).element.querySelectorAll('[data-cell-body] > *')];
    const grid = kids.findIndex((e) => e.hasAttribute('data-grid-line'));
    const lastGhost = kids.map((e, i) => (e.querySelector('[data-ghost-edge]') ? i : -1)).reduce((m, i) => Math.max(m, i), -1);
    expect(grid).toBeGreaterThan(lastGhost);
    expect(kids.filter((e) => e.hasAttribute('data-grid-line'))).toHaveLength(1);
  });

  it('gives a finished, non-given cell a paper background and an unfinished one the board colour', async () => {
    const { wrapper } = setup();
    expect(cellEl(wrapper, 5).find('[data-bg]').attributes('data-bg')).not.toBe('done');
    await place(wrapper, 5, 6);
    expect(cellEl(wrapper, 5).find('[data-bg]').attributes('data-bg')).toBe('done');
    expect(cellEl(wrapper, 0).find('[data-bg]').attributes('data-bg')).not.toBe('done');
  });

  it('defines one hatch pattern for the board, unrotated and a tile that divides a cell, and fills every draft body with it', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 5, 1).trigger('click');
    const patterns = wrapper.findAll('pattern');
    expect(patterns).toHaveLength(1);
    const p = patterns[0]!;
    expect(p.attributes('patternUnits')).toBe('userSpaceOnUse');
    expect(p.attributes('patternTransform')).toBeUndefined();
    expect(100 % Number(p.attributes('width'))).toBe(0);
    expect(100 % Number(p.attributes('height'))).toBe(0);
    const bodies = wrapper.findAll('[data-art] [data-class="draft"] [data-draft-body]');
    // The given's pipes already put an unfinished pipe in the cells beside it (1 and 12).
    expect(bodies).toHaveLength(4);
    for (const b of bodies) {
      expect(b.attributes('fill')).toBe(`url(#${p.attributes('id')})`);
      for (let el: Element | null = b.element; el && el.tagName !== 'svg'; el = el.parentElement) {
        expect(el.getAttribute('transform') ?? '').not.toMatch(/rotate|skew|scale/);
      }
    }
  });

  it('sketches two cells with the same arms differently, and the same cell the same way every time', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 5, 1).trigger('click');
    await hit(wrapper, 9, 1).trigger('click');
    const outline = (i: number) => cellEl(wrapper, i).find('[data-draft-outline]').attributes('d');
    expect(outline(5)).not.toBe(outline(9));
    const before = outline(5);
    await hit(wrapper, 6, 0).trigger('click');
    expect(outline(5)).toBe(before);
  });

  it('renders a finished tile once all four arms are set', async () => {
    const { wrapper } = setup();
    expect(cellEl(wrapper, 5).attributes('data-view')).toBe('arms');
    await place(wrapper, 5, 6);
    const cell = cellEl(wrapper, 5);
    expect(cell.attributes('data-view')).toBe('tile');
    expect(cell.find('[data-tile]').attributes('data-tile')).toBe('6');
  });

  it('turns a finished tile back to arms when an arm is cycled, skipping a state that would not be in the set', async () => {
    const { wrapper } = setup();
    await place(wrapper, 5, 6);
    await hit(wrapper, 5, 1).trigger('click'); // none would leave the stub S, so the pipe goes straight to undecided
    expect(cellEl(wrapper, 5).attributes('data-view')).toBe('arms');
    expect(arm(wrapper, 5, 1).attributes('data-state')).toBe('ghost');
    await hit(wrapper, 5, 1).trigger('click'); // pipe gives the elbow again
    expect(cellEl(wrapper, 5).find('[data-tile]').attributes('data-tile')).toBe('6');
    await hit(wrapper, 5, 3).trigger('click');
    expect(cellEl(wrapper, 5).attributes('data-view')).toBe('arms');
    expect(arm(wrapper, 5, 3).attributes('data-state')).toBe('ghost');
    expect(arm(wrapper, 5, 2).attributes('data-state')).toBe('pipe');
    expect(arm(wrapper, 5, 1).attributes('data-state')).toBe('pipe');
  });

  it('shows a given as a locked tile with no hit zones', async () => {
    const { wrapper, game } = setup();
    const cell = cellEl(wrapper, 0);
    expect(cell.attributes('data-view')).toBe('given');
    expect(cell.find('[data-tile]').attributes('data-tile')).toBe('3');
    expect(wrapper.findAll('[data-hit][data-cell="0"]')).toHaveLength(0);
    const before = game.board;
    game.cycleWall(0, 0);
    expect(game.board).toBe(before);
  });

  it('has no hit zones on a solved, locked board, and brings them back on reset', async () => {
    const game = createGame(fixturePuzzle('easy', 'play-seed'));
    const wrapper = mount(BoardView, { props: { game, tiles: hotbarOrder(game.puzzle.tiles, 'row') }, attachTo: document.body });
    solve(game);
    await wrapper.vm.$nextTick();
    expect(game.locked).toBe(true);
    expect(wrapper.findAll('[data-hit]')).toHaveLength(0);
    game.reset();
    await wrapper.vm.$nextTick();
    expect(wrapper.findAll('[data-hit]').length).toBeGreaterThan(0);
  });

  it('does not bring a stale wall hover back after the board locks and resets', async () => {
    const game = createGame(fixturePuzzle('easy', 'play-seed'));
    const wrapper = mount(BoardView, { props: { game, tiles: hotbarOrder(game.puzzle.tiles, 'row') }, attachTo: document.body });
    const zone = wrapper.find('[data-hit]:not(.fixed)');
    await zone.trigger('pointerenter', { pointerType: 'mouse' });
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(true);
    solve(game);
    await wrapper.vm.$nextTick();
    game.reset();
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(false);
  });

  it('previews the drop under the mouse while a tile is armed, blocked when a given forbids it', async () => {
    const { wrapper } = setup();
    await wrapper.setProps({ placing: { tile: 3, drag: null } });
    await hit(wrapper, 1, 0).trigger('pointerenter', { pointerType: 'mouse' });
    expect(wrapper.find('[data-wall-hover]').exists()).toBe(false);
    expect(wrapper.find('[data-drop-target]').attributes('data-blocked')).toBe('true');
    await hit(wrapper, 1, 0).trigger('pointerleave');
    expect(wrapper.find('[data-drop-target]').exists()).toBe(false);
    await wrapper.setProps({ placing: { tile: 12, drag: null } });
    await hit(wrapper, 1, 0).trigger('pointerenter', { pointerType: 'mouse' });
    expect(wrapper.find('[data-drop-target]').attributes('data-blocked')).toBeUndefined();
    await wrapper.setProps({ placing: null });
    expect(wrapper.find('[data-drop-target]').exists()).toBe(false);
  });

  it('marks no drop target under a resting mouse while a drag is over no cell', async () => {
    const { wrapper } = setup();
    await hit(wrapper, 1, 0).trigger('pointerenter', { pointerType: 'mouse' });
    await wrapper.setProps({ placing: { tile: 12, drag: { cell: null } } });
    expect(wrapper.find('[data-drop-target]').exists()).toBe(false);
  });

  describe('beside a finished tile', () => {
    // Cell 5 is E+S, so cell 6 must keep its west arm. Tile 3 (N+E) has none and would change cell 5.
    it('marks the drop under the mouse as blocked when it would change the finished neighbour, and taps do nothing', async () => {
      const { game, wrapper } = setup();
      await place(wrapper, 5, 6);
      await wrapper.setProps({ placing: { tile: 3, drag: null } });
      await hit(wrapper, 6, 0).trigger('pointerenter', { pointerType: 'mouse' });
      expect(wrapper.find('[data-drop-target]').attributes('data-blocked')).toBe('true');
      const before = game.board;
      await hit(wrapper, 6, 0).trigger('click');
      expect(game.board).toBe(before);
      await wrapper.setProps({ placing: { tile: 12, drag: null } });
      expect(wrapper.find('[data-drop-target]').attributes('data-blocked')).toBeUndefined();
      await hit(wrapper, 6, 0).trigger('click');
      expect(cellEl(wrapper, 6).attributes('data-view')).toBe('tile');
    });

    it('ignores a digit key that would change the finished neighbour', async () => {
      const { game, wrapper } = setup();
      await place(wrapper, 5, 6);
      const tiles = wrapper.props('tiles') as number[];
      const before = game.board;
      await wrapper.find('[data-gridcell="6"]').trigger('keydown', { key: String((tiles.indexOf(3) + 1) % 10) });
      expect(game.board).toBe(before);
      await wrapper.find('[data-gridcell="6"]').trigger('keydown', { key: String((tiles.indexOf(12) + 1) % 10) });
      expect(game.board).not.toBe(before);
    });
  });

  it('redraws only the cells an edit touches', async () => {
    const { wrapper } = setup();
    const html = (i: number) => cellEl(wrapper, i).html();
    const before = [10, 5, 6].map(html);
    await hit(wrapper, 5, 1).trigger('click');
    expect(html(10)).toBe(before[0]);
    expect(html(5)).not.toBe(before[1]);
    expect(html(6)).not.toBe(before[2]);
  });

  it('marks both copies of a tile repeated in a row', async () => {
    const { wrapper } = setup();
    await place(wrapper, 4, 6);
    await place(wrapper, 6, 6);
    const flagged = wrapper.findAll('[data-art] [data-violation="duplicate"]').map((e) => e.attributes('data-cell'));
    expect(flagged.sort()).toEqual(['4', '6']);
  });

  it('marks a finished tile outside the allowed set', async () => {
    const { wrapper } = setup();
    await place(wrapper, 5, 5);
    expect(cellEl(wrapper, 5).attributes('data-violation')).toBe('not-allowed');
    await place(wrapper, 10, 6);
    expect(cellEl(wrapper, 10).attributes('data-violation')).toBeUndefined();
  });

  it('shows the wrap strip as non-interactive copies of the board', () => {
    const { wrapper } = setup();
    expect(wrapper.findAll('[data-wrap] use')).toHaveLength(20);
    expect(wrapper.find('[data-wrap]').attributes('pointer-events')).toBe('none');
  });

  it('keeps every flag on a cell that is both not-allowed and a duplicate', async () => {
    const { wrapper } = setup();
    await place(wrapper, 9, 5);
    await place(wrapper, 11, 5);
    const cell = cellEl(wrapper, 9);
    expect(cell.attributes('data-violation')?.split(' ').sort()).toEqual(['duplicate', 'not-allowed']);
    const frames = wrapper.findAll('[data-flags] [data-flag-cell="9"] [data-flag]');
    expect(frames.map((f) => f.attributes('data-flag')).sort()).toEqual(['duplicate', 'not-allowed']);
  });

  it('draws the flag frames in a layer above every cell, so a neighbour never paints over one', async () => {
    const { wrapper } = setup();
    await place(wrapper, 4, 6);
    await place(wrapper, 6, 6);
    expect(wrapper.find('[data-art] [data-flag]').exists()).toBe(false);
    const art = wrapper.find('[data-art]').element;
    const flags = wrapper.find('[data-flags]').element;
    expect(art.compareDocumentPosition(flags) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(wrapper.findAll('[data-flags] [data-flag-cell]').map((f) => f.attributes('data-flag-cell')).sort()).toEqual(['4', '6']);
  });

  it('shows a flagged cell on the wrap strip too, at its wrapped position', async () => {
    const { wrapper } = setup();
    await place(wrapper, 4, 6); // first column: also shown past the right edge
    await place(wrapper, 6, 6);
    const copies = wrapper.findAll('[data-wrap] [data-flag-cell]');
    expect(copies.map((f) => f.attributes('data-flag-cell'))).toEqual(['4']);
    expect(copies[0]!.attributes('transform')).toBe('translate(400 100)');
  });

  describe('the mouse buttons and the tile menu', () => {
    const openMenu = async (w: ReturnType<typeof setup>['wrapper'], cell: number) => {
      await w.find(`[data-gridcell="${cell}"]`).trigger('contextmenu');
      await w.vm.$nextTick();
    };

    it('does not cycle a wall, or show the pressed preview, for the right mouse button', async () => {
      const { wrapper, game } = setup();
      const before = game.board;
      await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
      await hit(wrapper, 5, 1).trigger('pointerdown', { ...mouse, button: 2 });
      expect(wrapper.find('[data-wall-hover][data-pressed]').exists()).toBe(false);
      await hit(wrapper, 5, 1).trigger('click', { button: 2 });
      expect(game.board).toBe(before);
    });

    it('treats Ctrl+click with the mouse as a right click: no press, no pressed preview, no wall cycle', async () => {
      const { wrapper, game } = setup();
      const before = game.board;
      await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
      await hit(wrapper, 5, 1).trigger('pointerdown', { ...mouse, button: 0, ctrlKey: true });
      expect(wrapper.emitted('press')).toBeUndefined();
      expect(wrapper.find('[data-wall-hover][data-pressed]').exists()).toBe(false);
      await hit(wrapper, 5, 1).trigger('click', { button: 0, ctrlKey: true });
      expect(game.board).toBe(before);
    });

    it('hides the wall preview while the tile menu is open, and brings it back when the menu closes', async () => {
      const { wrapper } = setup();
      await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
      expect(wrapper.find('[data-wall-hover]').exists()).toBe(true);
      await openMenu(wrapper, 5);
      expect(wrapper.find('[data-wall-hover]').exists()).toBe(false);
      await wrapper.find('[role="menuitem"]').trigger('keydown', { key: 'Escape' });
      expect(wrapper.find('[data-wall-hover]').exists()).toBe(true);
    });

    it('previews and applies the same next state, skipping one the puzzle rules out', async () => {
      const { wrapper, game } = setup();
      // Cell 5: north pipe, south none, west none. East none would make a stub.
      game.cycleWall(5, 0);
      for (const d of [2, 3] as const) {
        game.cycleWall(5, d);
        game.cycleWall(5, d);
      }
      const nexts = () => previewCentre(wrapper).findAll('[data-wall-half]').map((h) => h.attributes('data-next'));
      await hit(wrapper, 5, 1).trigger('pointerenter', mouse);
      expect(nexts()).toEqual(['pipe', 'pipe']);
      await hit(wrapper, 5, 1).trigger('click');
      expect(game.arms(5)[1]).toBe('pipe');
      expect(nexts()).toEqual(['ghost', 'ghost']);
      await hit(wrapper, 5, 1).trigger('click');
      expect(game.arms(5)[1]).toBe('ghost');
    });
  });

  describe('keyboard', () => {
    const cellKey = (w: ReturnType<typeof setup>['wrapper'], cell: number) => w.find(`[data-gridcell="${cell}"]`);
    const tabStops = (w: ReturnType<typeof setup>['wrapper']) =>
      w.findAll('[tabindex="0"]').map((e) => e.attributes('data-gridcell'));

    it('is a single tab stop, and the focused cell carries it', async () => {
      const { wrapper } = setup();
      expect(tabStops(wrapper)).toEqual(['0']);
      expect(wrapper.findAll('[data-hit][tabindex]')).toHaveLength(0);
      await cellKey(wrapper, 5).trigger('focus');
      expect(tabStops(wrapper)).toEqual(['5']);
    });

    it('moves focus with the arrow keys and wraps around the torus', async () => {
      const { wrapper } = setup();
      await cellKey(wrapper, 0).trigger('keydown', { key: 'ArrowRight' });
      expect(tabStops(wrapper)).toEqual(['1']);
      expect(document.activeElement).toBe(cellKey(wrapper, 1).element);
      await cellKey(wrapper, 1).trigger('keydown', { key: 'ArrowLeft' });
      await cellKey(wrapper, 0).trigger('keydown', { key: 'ArrowLeft' });
      expect(tabStops(wrapper)).toEqual(['3']);
      await cellKey(wrapper, 3).trigger('keydown', { key: 'ArrowUp' });
      expect(tabStops(wrapper)).toEqual(['15']);
      await cellKey(wrapper, 15).trigger('keydown', { key: 'ArrowDown' });
      expect(tabStops(wrapper)).toEqual(['3']);
    });
    it('runs the cell keys on the game, in the tile order it was given', async () => {
      const { wrapper, game } = setup((t) => [...t].reverse());
      await cellKey(wrapper, 5).trigger('keydown', { key: 'ArrowRight', shiftKey: true });
      expect(arm(wrapper, 5, 1).attributes('data-state')).toBe('pipe');
      await cellKey(wrapper, 6).trigger('keydown', { key: '1' });
      const reversedFirst = hotbarOrder(game.puzzle.tiles, 'row').at(-1)!;
      expect(wrapper.find('[data-art] [data-cell="6"] [data-tile]').attributes('data-tile')).toBe(String(reversedFirst));
      await cellKey(wrapper, 6).trigger('keydown', { key: 'Backspace' });
      expect(cellEl(wrapper, 6).attributes('data-view')).toBe('arms');
    });

    it('advertises its shortcuts and draws a focus ring in every cell', () => {
      const { wrapper } = setup();
      expect(wrapper.find('svg[role="grid"]').attributes('aria-keyshortcuts')).toContain('Shift+ArrowRight');
      expect(wrapper.findAll('[data-focus-ring]')).toHaveLength(16);
    });
  });
});
