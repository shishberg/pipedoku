import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import TileArt from './TileArt.vue';
import { OVERRUN } from './tileGeometry';

const mountArt = (tile: number, draft = false) =>
  mount({ components: { TileArt }, template: '<svg><TileArt :tile="tile" :draft="draft" /></svg>', data: () => ({ tile, draft }) });

const ALL_TILES = [0, 1, 2, 4, 8, 3, 6, 12, 9, 5, 10, 7, 11, 13, 14, 15];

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

  it('gives stub, straight, L and T each their own colour, and empty and cross the same one', () => {
    const colourOf = (tile: number) => mountArt(tile).find('[data-tile]').attributes('style');
    const colours = [1, 5, 3, 7].map(colourOf);
    expect(new Set(colours).size).toBe(4);
    expect(colourOf(0)).toBe(colourOf(15));
    expect(colours).not.toContain(colourOf(0));
  });

  it('draws no collars, hubs, flanges or rivets on any tile, finished or draft', () => {
    for (const tile of ALL_TILES) {
      for (const draft of [false, true]) {
        const w = mountArt(tile, draft);
        for (const sel of ['[data-collar]', '[data-hub]', '[data-centre-collar]', '[data-rivets]', '.collar', '.hub']) {
          expect(w.find(sel).exists(), `${sel} on tile ${tile} draft ${draft}`).toBe(false);
        }
      }
    }
  });

  it('closes a stub with one sleeve cap at the dead end and no round end', () => {
    for (const tile of [1, 2, 4, 8]) {
      const g = mountArt(tile).find('[data-tile]');
      expect(g.findAll('[data-cap]')).toHaveLength(1);
      expect(g.find('[data-cap] rect').exists()).toBe(true);
      expect(g.find('[data-dead-end]').exists()).toBe(false);
      expect(g.find('circle').exists()).toBe(false);
    }
    for (const tile of [0, 3, 5, 7, 15]) expect(mountArt(tile).find('[data-cap]').exists()).toBe(false);
    expect(mountArt(1, true).find('[data-cap]').exists()).toBe(false);
  });

  it('puts the cap highlight on the top edge of a north or south cap and the left edge of an east or west cap', () => {
    const line = (tile: number) => {
      const l = mountArt(tile).find('[data-cap] .shine.thin');
      return [l.attributes('x1'), l.attributes('y1'), l.attributes('x2'), l.attributes('y2')].map(Number);
    };
    expect(line(1)).toEqual([28, 40.5, 72, 40.5]);
    expect(line(4)).toEqual([28, 43.5, 72, 43.5]);
    expect(line(2)).toEqual([43.5, 28, 43.5, 72]);
    expect(line(8)).toEqual([40.5, 28, 40.5, 72]);
  });

  it('a lone draft arm stops flat at the cell centre and has no middle shape', () => {
    const g = mountArt(1, true).find('[data-tile]');
    expect(g.attributes('data-class')).toBe('draft');
    expect(g.find('[data-draft-middle]').exists()).toBe(false);
    expect(g.find('circle').exists()).toBe(false);
    expect(g.find('line.pipe-body').attributes('y1')).toBe('50');
  });

  it('two or more draft arms join in a square middle, with no circle', () => {
    for (const tile of [3, 5, 7, 15]) {
      const g = mountArt(tile, true).find('[data-tile]');
      const middles = g.findAll('[data-draft-middle]');
      expect(middles.length).toBeGreaterThan(0);
      for (const m of middles) expect(m.element.tagName).toBe('rect');
      expect(g.find('circle').exists()).toBe(false);
    }
  });

  it('lets opposite arms of a finished tile overlap past the centre so no seam shows', () => {
    const starts = mountArt(5).findAll('line.pipe-body').map((l) => l.attributes('y1'));
    expect(starts).toEqual(['50.6', '50.6']);
  });

  it('runs the arms past the cell edge so neighbouring pipes overlap, the outline least and the body further', () => {
    const outline = mountArt(5).findAll('line.pipe-outline').map((l) => Number(l.attributes('y2')));
    const body = mountArt(5).findAll('line.pipe-body').map((l) => Number(l.attributes('y2')));
    for (const [o, b] of outline.map((o, i) => [o, body[i]!] as const)) {
      expect(o).toBeLessThan(0);
      expect(b).toBeLessThan(o);
    }
  });

  it('paints every outline before any body, and every body before any highlight or cap', () => {
    for (const tile of [1, 3, 5, 7, 15]) {
      const els = [...mountArt(tile).find('[data-tile]').element.querySelectorAll('.pipe-outline, .pipe-body, .shine:not(.thin), [data-cap]')];
      const rank = (e: Element): number => (e.matches('.pipe-outline') ? 0 : e.matches('.pipe-body') ? 1 : e.matches('.shine') ? 2 : 3);
      const ranks = els.map(rank);
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    }
  });

  it('draws the empty tile\'s glint as translucent white over the hole, not as a pipe highlight', () => {
    const g = mountArt(0).find('[data-tile]');
    expect(g.find('.hole-shine').exists()).toBe(true);
    expect(g.find('.shine').exists()).toBe(false);
  });

  it('never rotates a highlight, so light stays top-left', () => {
    for (const tile of ALL_TILES) {
      for (const draft of [false, true]) {
        for (const s of mountArt(tile, draft).findAll('.shine')) {
          expect(s.attributes('transform')).toBeUndefined();
          expect(s.element.closest('[transform]')).toBeNull();
        }
      }
    }
  });

  it('runs each arm highlight out past the cell edge at x=42 (north, south) or y=42 (east, west)', () => {
    const t = mountArt(7)
      .findAll('line.shine:not(.thin)')
      .map((l) => ['x1', 'y1', 'x2', 'y2'].map((a) => Number(l.attributes(a))));
    expect(t).toHaveLength(3);
    const [n, e, s] = t as [number[], number[], number[]];
    expect([n[0], n[2]]).toEqual([42, 42]);
    expect(Math.min(n[1]!, n[3]!)).toBeLessThan(0);
    expect([e[1], e[3]]).toEqual([42, 42]);
    expect(Math.max(e[0]!, e[2]!)).toBeGreaterThan(100);
    expect([s[0], s[2]]).toEqual([42, 42]);
    expect(Math.max(s[1]!, s[3]!)).toBeGreaterThan(100);
  });

  it('overlaps the highlights of opposite arms at a junction', () => {
    const lines = mountArt(15).findAll('line.shine:not(.thin)');
    const span = (i: number, a: 'x' | 'y') => [Number(lines[i]!.attributes(`${a}1`)), Number(lines[i]!.attributes(`${a}2`))].sort((p, q) => p - q);
    expect(span(0, 'y')[1]!).toBeGreaterThan(span(2, 'y')[0]!);
    expect(span(3, 'x')[1]!).toBeGreaterThan(span(1, 'x')[0]!);
  });

  it('draws the elbow highlight edge to edge, unrotated, aligned with the neighbouring arm highlights', () => {
    const el = (tile: number) => mountArt(tile).find('[data-elbow-shine]');
    expect(el(3).attributes('d')).toMatch(new RegExp(`^M42 -${OVERRUN.shine} .* 100 42 H${100 + OVERRUN.shine}$`));
    expect(el(6).attributes('d')).toMatch(new RegExp(`^M${100 + OVERRUN.shine} 42 .* 42 100 V${100 + OVERRUN.shine}$`));
    expect(el(3).attributes('transform')).toBeUndefined();
  });
});
