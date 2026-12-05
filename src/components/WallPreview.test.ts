import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { Dir } from '../engine/tiles';
import { createGame } from '../game/game';
import { smallPuzzle } from '../game/testing';
import { CELL, cellOrigin } from './boardGeometry';
import { draftBody, draftOutline } from './sketch';
import { GHOST_ARM } from './tileGeometry';
import WallPreview from './WallPreview.vue';

const setup = (wall: { cell: number; dir: Dir } = { cell: 5, dir: 1 }) => {
  const game = createGame(smallPuzzle());
  const wrapper = mount(WallPreview, { props: { game, wall, pressed: false, clip: 'clip' } });
  return { game, wrapper };
};
type Wrapper = ReturnType<typeof setup>['wrapper'];
/** The preview as drawn at the board's own place, not at a wrapped offset. */
const centre = (w: Wrapper) => w.find('[data-offset="0:0"]');
const halves = (w: Wrapper) => centre(w).findAll('[data-wall-half]');
const nexts = (w: Wrapper) => halves(w).map((h) => h.attributes('data-next'));

describe('WallPreview', () => {
  it('previews what a click will draw next in both cells, not the triangles', () => {
    const { wrapper } = setup();
    expect(wrapper.find('polygon').exists()).toBe(false);
    expect(halves(wrapper).map((h) => h.attributes('data-wall-half'))).toEqual(['5', '6']);
    expect(halves(wrapper)[0]!.attributes('data-dir')).toBe('1');
    expect(halves(wrapper)[1]!.attributes('data-dir')).toBe('3');
    for (const h of halves(wrapper)) {
      expect(h.attributes('data-next')).toBe('pipe');
      expect(h.findAll('path')).toHaveLength(1);
    }
    expect(centre(wrapper).findAll('[data-preview-fills] path')).toHaveLength(2);
  });

  it('draws the preview at every wrapped offset, so the part in the strip shows too', () => {
    const { wrapper } = setup();
    const offsets = wrapper.findAll('[data-offset]');
    expect(offsets.map((o) => o.attributes('data-offset')).sort()).toEqual(['-1:-1', '-1:0', '-1:1', '0:-1', '0:0', '0:1', '1:-1', '1:0', '1:1']);
    expect(offsets.find((o) => o.attributes('data-offset') === '1:0')!.attributes('transform')).toBe(`translate(${4 * CELL} 0)`);
    for (const o of offsets) expect(o.findAll('[data-wall-half]')).toHaveLength(2);
  });

  it('draws both halves of a wall across the wrap, in the cells on opposite sides of the board', () => {
    const { wrapper } = setup({ cell: 7, dir: 1 });
    expect(halves(wrapper).map((h) => h.attributes('data-wall-half'))).toEqual(['7', '4']);
  });

  it('previews a pipe next to another pipe as the lone arm only, without redrawing the other arm', async () => {
    const { wrapper, game } = setup();
    game.cycleWall(5, 0);
    await wrapper.vm.$nextTick();
    const at = cellOrigin(5, 4);
    const span = 4 * CELL;
    const outline = centre(wrapper).find('[data-wall-half="5"] [data-preview-outline]').attributes('d');
    expect(outline).toBe(draftOutline(1 << 1, at, span));
    expect(centre(wrapper).find('[data-preview-fills] path').attributes('d')).toBe(draftBody(1 << 1, at, span));
    expect(outline).not.toBe(draftOutline((1 << 1) | (1 << 0), at, span));
  });

  it('previews the state after the current one: pipe, then a wall, then the dashed undecided arm', async () => {
    const { wrapper, game } = setup();
    expect(nexts(wrapper)).toEqual(['pipe', 'pipe']);
    game.cycleWall(5, 1);
    await wrapper.vm.$nextTick();
    expect(nexts(wrapper)).toEqual(['none', 'none']);
    expect(wrapper.find('[data-preview-fills]').exists()).toBe(false);
    expect(halves(wrapper)[0]!.find('[data-preview-mark]').exists()).toBe(true);
    game.cycleWall(5, 1);
    await wrapper.vm.$nextTick();
    expect(nexts(wrapper)).toEqual(['ghost', 'ghost']);
    expect(halves(wrapper)[0]!.find('[data-preview-dash]').attributes('d')).toBe(GHOST_ARM);
    expect(wrapper.find('[data-preview-fills]').exists()).toBe(false);
  });

  it('previews the state a click gives, skipping one the puzzle rules out', async () => {
    const { wrapper, game } = setup();
    // An L at cell 5 (north and east pipes). Clearing its east wall would leave a stub, which the L-only set rules out.
    game.placeTile(5, 3);
    await wrapper.vm.$nextTick();
    expect(nexts(wrapper)).toEqual(['ghost', 'ghost']);
  });

  it('answers a press: it is marked pressed only while the button is down', async () => {
    const { wrapper } = setup();
    expect(wrapper.find('[data-wall-hover]').attributes('data-pressed')).toBeUndefined();
    await wrapper.setProps({ pressed: true });
    expect(wrapper.find('[data-wall-hover]').attributes('data-pressed')).toBe('true');
  });
});
