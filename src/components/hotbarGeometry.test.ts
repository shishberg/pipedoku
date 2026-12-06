import { describe, expect, it } from 'vitest';
import { hotbarGeometry } from './hotbarGeometry';

const view = { side: true, slots: 10, width: 1280, height: 720, rem: 16, border: 3 };

describe('hotbarGeometry shape beside the board', () => {
  it('is one column when a column of slots reaches the minimum', () => {
    expect(hotbarGeometry(view).shape).toBe('column');
    expect(hotbarGeometry({ ...view, width: 1440, height: 800 }).shape).toBe('column');
  });

  it('is two columns in the side layout when one column would be under the minimum', () => {
    expect(hotbarGeometry({ ...view, width: 915, height: 412 }).shape).toBe('two-columns');
    expect(hotbarGeometry({ ...view, width: 568, height: 320 }).shape).toBe('two-columns');
  });

  it('is two columns for 16 slots in the tallest side layout, where one column would still reach 40px', () => {
    for (const height of [830, 860, 900]) {
      const g = hotbarGeometry({ ...view, width: 2560, height, slots: 16 });
      expect(g.shape, `${height}px`).toBe('two-columns');
      expect(g.vars['--hotbar-columns']).toBe(2);
    }
    expect(hotbarGeometry({ ...view, width: 2560, height: 900, slots: 11 }).shape).toBe('two-columns');
    expect(hotbarGeometry({ ...view, width: 2560, height: 900, slots: 10 }).shape).toBe('column');
  });

  it('is one column for fewer slots that still fit', () => {
    expect(hotbarGeometry({ ...view, width: 915, height: 412, slots: 6 }).shape).toBe('column');
  });

  it('is a row under the board when the slots are wide enough', () => {
    expect(hotbarGeometry({ ...view, side: false, width: 600, height: 300 }).shape).toBe('row');
  });

  it('splits at the height where one column of ten slots is 40px', () => {
    // 40 + 6 + 11 gaps of 8 = 134px of fixed size, plus ten 40px slots.
    expect(hotbarGeometry({ ...view, width: 1000, height: 534 }).shape).toBe('column');
    expect(hotbarGeometry({ ...view, width: 1000, height: 533 }).shape).toBe('two-columns');
  });

  it('follows the root font size and the border width', () => {
    expect(hotbarGeometry({ ...view, width: 1000, height: 534, rem: 20 }).shape).toBe('two-columns');
    expect(hotbarGeometry({ ...view, width: 1000, height: 534, border: 4 }).shape).toBe('two-columns');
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

describe('hotbarGeometry under the board', () => {
  const under = { ...view, side: false, height: 740 };

  it('keeps one row for every tier of ten slots or fewer at every width from 320px', () => {
    for (let width = 320; width <= 2560; width++) {
      for (let slots = 1; slots <= 10; slots++) {
        expect(hotbarGeometry({ ...under, width, slots }).shape, `${slots} slots at ${width}px`).toBe('row');
        expect(hotbarGeometry({ ...under, width, slots }).vars, `${slots} slots at ${width}px`).toEqual({ '--hotbar-gap': expect.any(String) });
      }
    }
  });

  it('splits more than ten slots into two rows at every width', () => {
    for (const width of [320, 375, 430, 600, 768, 1024, 2560]) {
      const g = hotbarGeometry({ ...under, width, slots: 16 });
      expect(g.shape, `${width}px`).toBe('two-rows');
      expect(g.vars['--hotbar-columns']).toBe(8);
    }
    expect(hotbarGeometry({ ...under, width: 375, slots: 11 }).shape).toBe('two-rows');
  });

  it('puts the extra slot of an odd count in the top row', () => {
    expect(hotbarGeometry({ ...under, width: 320, slots: 15 }).vars['--hotbar-columns']).toBe(8);
  });

  it('never splits a single slot', () => {
    expect(hotbarGeometry({ ...under, width: 100, slots: 1 }).shape).toBe('row');
  });
});
