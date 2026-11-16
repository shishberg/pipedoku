import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import TileArt from './TileArt.vue';

const mountArt = (tile: number, draft = false) =>
  mount({ components: { TileArt }, template: '<svg><TileArt :tile="tile" :draft="draft" /></svg>', data: () => ({ tile, draft }) });

describe('TileArt', () => {
  it('labels the drawing with its tile class and value', () => {
    const cases: [number, string][] = [
      [0, 'empty'],
      [15, 'cross'],
      [5, 'straight'],
      [10, 'straight'],
      [1, 'stub'],
      [3, 'L'],
      [7, 'T'],
    ];
    for (const [tile, cls] of cases) {
      const g = mountArt(tile).find('[data-tile]');
      expect(g.attributes('data-tile')).toBe(String(tile));
      expect(g.attributes('data-class')).toBe(cls);
    }
  });

  it('a fixed tile keeps its class colour', () => {
    for (const tile of [0, 1, 3, 5, 7, 15]) {
      const fixed = mount({ components: { TileArt }, template: '<svg><TileArt :tile="tile" fixed /></svg>', data: () => ({ tile }) });
      expect(fixed.find('[data-tile]').attributes('style')).toBe(mountArt(tile).find('[data-tile]').attributes('style'));
    }
  });

  it('draws a collar on each arm edge of a finished tile', () => {
    expect(mountArt(7).findAll('[data-collar]').map((c) => c.attributes('data-collar'))).toEqual(['0', '1', '2']);
    expect(mountArt(0).findAll('[data-collar]')).toHaveLength(0);
  });

  it('draft mode draws plain arms and a hub whatever the arm shape', () => {
    const g = mountArt(3, true).find('[data-tile]');
    expect(g.attributes('data-class')).toBe('draft');
    expect(g.find('[data-hub]').exists()).toBe(true);
  });

  it('turns the straight centre collar to lie across the pipe, east-west as well as north-south', () => {
    const turnOf = (tile: number) => mountArt(tile).find('[data-centre-collar]').attributes('transform');
    expect(turnOf(5)).toBe('rotate(0 50 50)');
    expect(turnOf(10)).toBe('rotate(90 50 50)');
    expect(mountArt(3).find('[data-centre-collar]').exists()).toBe(false);
  });

  it('ends a stub flush with the cell edge and rounds only its dead end', () => {
    const g = mountArt(1).find('[data-tile]');
    expect(g.findAll('line.round')).toHaveLength(0);
    expect(g.findAll('circle[data-dead-end]')).toHaveLength(2);
  });

  it('never rotates a highlight, so light stays top-left', () => {
    for (const tile of [1, 2, 4, 8, 3, 6, 12, 9, 5, 10, 7, 11, 13, 14, 15]) {
      for (const fixed of [false, true]) {
        const w = mount({ components: { TileArt }, template: '<svg><TileArt :tile="tile" :fixed="fixed" /></svg>', data: () => ({ tile, fixed }) });
        for (const s of w.findAll('.shine')) {
          expect(s.attributes('transform')).toBeUndefined();
          expect(s.element.closest('[transform*="rotate"]:not([data-elbow-shine])')).toBeNull();
        }
      }
    }
  });

  it('draws the elbow highlight in a translated group that follows the elbow turn', () => {
    const g = mountArt(6).find('[data-elbow-shine]');
    expect(g.attributes('transform')).toBe('translate(-8 -8) rotate(90 50 50)');
    expect(g.find('.shine').exists()).toBe(true);
  });
});
