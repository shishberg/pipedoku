import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { CellWin } from '../game/water';
import WaterArt from './WaterArt.vue';
import { OVERRUN } from './tileGeometry';

const water = ({ tile, ...win }: { tile: number } & Partial<CellWin>) =>
  mount(
    { components: { WaterArt }, props: ['p'], template: '<svg><WaterArt :tile="p.tile" :win="p.win" /></svg>' },
    { props: { p: { tile, win: { entry: null, animate: true, step: 100, delay: 300, ripple: null, bounce: null, ...win } } } },
  );

describe('WaterArt', () => {
  it('fills an arm from the edge it arrives by, and the others from the middle', () => {
    const segs = water({ tile: 7, entry: 0 }).findAll('.wets .seg'); // T: arms N, E, S
    expect(segs.map((s) => s.attributes('style')?.includes('--from: -1.08'))).toEqual([true, false, false]);
    expect(segs.map((s) => /--at: (\d+)ms/.exec(s.attributes('style')!)![1])).toEqual(['0', '50', '50']);
  });

  it('starts every arm at once where the water begins', () => {
    const segs = water({ tile: 15, entry: null }).findAll('.wets .seg');
    expect(segs).toHaveLength(4);
    expect(segs.every((s) => s.attributes('style')!.includes('--from: 1.08') && s.attributes('style')!.includes('--at: 0ms'))).toBe(true);
  });

  it('runs an elbow along its arc from the arrival end', () => {
    const forward = water({ tile: 3, entry: 0 }).findAll('.wets .seg');
    const backward = water({ tile: 3, entry: 1 }).findAll('.wets .seg');
    expect(forward[0]!.attributes('style')).toContain('--from: 1.08');
    expect(backward[0]!.attributes('style')).toContain('--from: -1.08');
  });

  it('splashes an empty tile instead of filling pipes', () => {
    const w = water({ tile: 0, ripple: 4 });
    expect(w.findAll('.seg')).toHaveLength(0);
    expect(w.findAll('.ripple')).toHaveLength(2);
    expect(w.find('[data-water]').attributes('style')).toContain('--ripple: 400ms');
  });

  it('is only the finished water when not animating', () => {
    const w = water({ tile: 0, animate: false });
    expect(w.find('[data-water]').attributes('data-mode')).toBe('static');
    expect(w.findAll('.ripple')).toHaveLength(0);
  });

  it('draws every wet stroke of a tile before any core, so a core is never painted over', () => {
    for (const tile of [1, 3, 5, 7, 15]) {
      for (const animate of [true, false]) {
        const el = water({ tile, entry: 0, animate }).find('[data-water]').element;
        const order = [...el.querySelectorAll('.wet, .core')].map((e) => (e.classList.contains('wet') ? 'wet' : 'core'));
        expect(order.length).toBeGreaterThan(0);
        expect(order.lastIndexOf('wet')).toBeLessThan(order.indexOf('core'));
      }
    }
  });

  it('gives each arm a wet stroke and a core with the same fill animation', () => {
    const w = water({ tile: 7, entry: 0 });
    const wets = w.findAll('.wets .seg');
    const cores = w.findAll('.cores .seg');
    expect(cores).toHaveLength(wets.length);
    wets.forEach((s, i) => {
      expect(cores[i]!.attributes('style')).toBe(s.attributes('style'));
      expect(cores[i]!.attributes('transform')).toBe(s.attributes('transform'));
    });
  });

  it('draws no hub disc on a T or a cross', () => {
    for (const tile of [7, 15]) expect(water({ tile }).find('.disc, circle').exists()).toBe(false);
  });

  it('runs the water out past the cell edge and overlapping at the centre', () => {
    const paths = water({ tile: 5 }).findAll('.wets path').map((p) => p.attributes('d'));
    expect(paths).toEqual([`M50 50.6 L50 -${OVERRUN.wet}`, `M50 50.6 L50 -${OVERRUN.wet}`]);
  });

  it('runs each core further past the cell edge than its wet stroke, so no wet edge shows over a neighbour core', () => {
    const w = water({ tile: 5 });
    const end = (sel: string) => Number(/L50 (\S+)$/.exec(w.find(`${sel} path`).attributes('d')!)![1]);
    expect(end('.cores')).toBeLessThan(end('.wets'));
  });

  it('stops a stub flat, short of its sleeve cap', () => {
    const d = water({ tile: 1 }).find('.wets path').attributes('d')!;
    const [, from, to] = /^M50 (\S+) L50 (\S+)$/.exec(d)!;
    expect(Number(from)).toBeLessThan(37);
    expect(Number(to)).toBeLessThan(0);
    expect(water({ tile: 1 }).find('[data-water]').classes()).not.toContain('stub');
  });

  it('draws the elbow as overlapping halves that reach both cell edges', () => {
    const paths = water({ tile: 3 }).findAll('.wets path').map((p) => p.attributes('d')!);
    expect(paths).toHaveLength(2);
    expect(paths[0]).toMatch(new RegExp(`^M50 -${OVERRUN.wet} `));
    expect(paths[1]).toMatch(new RegExp(`H${100 + OVERRUN.wet}$`));
  });
});
