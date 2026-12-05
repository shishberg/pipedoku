import { describe, expect, it } from 'vitest';
import { hotbarGeometry } from './hotbarGeometry';

const view = { side: true, slots: 10, width: 1280, height: 720, rem: 16, border: 3 };

describe('hotbarGeometry columns', () => {
  it('is one column when a column of slots reaches the minimum', () => {
    expect(hotbarGeometry(view).columns).toBe(1);
    expect(hotbarGeometry({ ...view, width: 1440, height: 800 }).columns).toBe(1);
  });

  it('is two columns in the side layout when one column would be under the minimum', () => {
    expect(hotbarGeometry({ ...view, width: 915, height: 412 }).columns).toBe(2);
    expect(hotbarGeometry({ ...view, width: 568, height: 320 }).columns).toBe(2);
  });

  it('is one column for fewer slots that still fit', () => {
    expect(hotbarGeometry({ ...view, width: 915, height: 412, slots: 6 }).columns).toBe(1);
  });

  it('is one column under the board, where the hotbar is a row', () => {
    expect(hotbarGeometry({ ...view, side: false, width: 600, height: 300 }).columns).toBe(1);
  });

  it('splits at the height where one column of ten slots is 40px', () => {
    // 40 + 6 + 11 gaps of 8 = 134px of fixed size, plus ten 40px slots.
    expect(hotbarGeometry({ ...view, width: 1000, height: 534 }).columns).toBe(1);
    expect(hotbarGeometry({ ...view, width: 1000, height: 533 }).columns).toBe(2);
  });

  it('follows the root font size and the border width', () => {
    expect(hotbarGeometry({ ...view, width: 1000, height: 534, rem: 20 }).columns).toBe(2);
    expect(hotbarGeometry({ ...view, width: 1000, height: 534, border: 4 }).columns).toBe(2);
  });
});

describe('hotbarGeometry custom properties', () => {
  it('sets the gap to 1.2vw between 2px and 8px', () => {
    expect(hotbarGeometry({ ...view, width: 100 }).vars['--hotbar-gap']).toBe('2px');
    expect(hotbarGeometry({ ...view, width: 500 }).vars['--hotbar-gap']).toBe('6px');
    expect(hotbarGeometry({ ...view, width: 1440 }).vars['--hotbar-gap']).toBe('8px');
  });

  it('sets the gap under the board and nothing else', () => {
    expect(hotbarGeometry({ ...view, side: false }).vars).toEqual({ '--hotbar-gap': '8px' });
  });

  it('shares the window height less 2.5rem, two borders and the gaps between the slots of a column', () => {
    const { vars } = hotbarGeometry({ ...view, width: 1440, height: 800 });
    expect(vars['--slot-max']).toBe(`${(800 - 40 - 6 - 11 * 8) / 10}px`);
    expect(vars['--hotbar-columns']).toBe(1);
    expect(vars['--slot-min']).toBe('40px');
  });

  it('caps a slot at 76px', () => {
    expect(hotbarGeometry({ ...view, width: 1440, height: 2000 }).vars['--slot-max']).toBe('76px');
  });

  it('shares the height between the rows of two columns', () => {
    const { vars } = hotbarGeometry({ ...view, width: 915, height: 412 });
    expect(vars['--hotbar-columns']).toBe(2);
    expect(vars['--slot-max']).toBe(`${(412 - 40 - 6 - 6 * 8) / 5}px`);
  });

  it('lets the minimum slot shrink with a smaller maximum', () => {
    const { vars } = hotbarGeometry({ ...view, slots: 1, width: 568, height: 80 });
    expect(vars['--slot-min']).toBe(vars['--slot-max']);
  });
});
