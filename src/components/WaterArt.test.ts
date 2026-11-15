import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import WaterArt from './WaterArt.vue';

const water = (props: Record<string, unknown>) =>
  mount({ components: { WaterArt }, props: ['p'], template: '<svg><WaterArt v-bind="p" /></svg>' }, { props: { p: { entry: null, animate: true, step: 100, delay: 300, ripple: null, ...props } } });

describe('WaterArt', () => {
  it('fills an arm from the edge it arrives by, and the others from the middle', () => {
    const segs = water({ tile: 7, entry: 0 }).findAll('.seg'); // T: arms N, E, S
    expect(segs.map((s) => s.attributes('style')?.includes('--from: -1.08'))).toEqual([true, false, false]);
    expect(segs.map((s) => /--at: (\d+)ms/.exec(s.attributes('style')!)![1])).toEqual(['0', '50', '50']);
  });

  it('starts every arm at once where the water begins', () => {
    const segs = water({ tile: 15, entry: null }).findAll('.seg');
    expect(segs).toHaveLength(4);
    expect(segs.every((s) => s.attributes('style')!.includes('--from: 1.08') && s.attributes('style')!.includes('--at: 0ms'))).toBe(true);
  });

  it('runs an elbow along its arc from the arrival end', () => {
    const forward = water({ tile: 3, entry: 0 }).findAll('.seg');
    const backward = water({ tile: 3, entry: 1 }).findAll('.seg');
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
});
