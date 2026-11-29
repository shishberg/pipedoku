import { describe, expect, it } from 'vitest';
import { MIN_SLOT, hotbarColumns, hotbarGap, singleColumnSlot } from './hotbarColumns';

describe('hotbarGap', () => {
  it('is 1.2vw between 2px and 8px', () => {
    expect(hotbarGap(100)).toBe(2);
    expect(hotbarGap(500)).toBe(6);
    expect(hotbarGap(1440)).toBe(8);
  });
});

describe('singleColumnSlot', () => {
  it('is the height less 2.5rem, two borders and the gaps, shared by the slots', () => {
    expect(singleColumnSlot({ height: 800, width: 1440, slots: 10 })).toBe((800 - 40 - 6 - 11 * 8) / 10);
  });

  it('gives about 28px at 915x412 and 20px at 568x320, as measured', () => {
    expect(singleColumnSlot({ height: 412, width: 915, slots: 10 })).toBeGreaterThan(27);
    expect(singleColumnSlot({ height: 412, width: 915, slots: 10 })).toBeLessThan(29);
    expect(singleColumnSlot({ height: 320, width: 568, slots: 10 })).toBeGreaterThan(19);
    expect(singleColumnSlot({ height: 320, width: 568, slots: 10 })).toBeLessThan(21);
  });

  it('follows the root font size', () => {
    expect(singleColumnSlot({ height: 412, width: 915, slots: 10, rem: 20 })).toBeLessThan(singleColumnSlot({ height: 412, width: 915, slots: 10 }));
  });
});

describe('hotbarColumns', () => {
  it('is one column when a column of slots reaches the minimum', () => {
    expect(hotbarColumns({ side: true, height: 720, width: 1280, slots: 10 })).toBe(1);
    expect(hotbarColumns({ side: true, height: 800, width: 1440, slots: 10 })).toBe(1);
  });

  it('is two columns in the side layout when one column would be under the minimum', () => {
    expect(hotbarColumns({ side: true, height: 412, width: 915, slots: 10 })).toBe(2);
    expect(hotbarColumns({ side: true, height: 320, width: 568, slots: 10 })).toBe(2);
  });

  it('is one column for fewer slots that still fit', () => {
    expect(hotbarColumns({ side: true, height: 412, width: 915, slots: 6 })).toBe(1);
  });

  it('is one column under the board, where the hotbar is a row', () => {
    expect(hotbarColumns({ side: false, height: 300, width: 600, slots: 10 })).toBe(1);
  });

  it('switches exactly where a single column gives MIN_SLOT', () => {
    const slots = 10;
    const width = 1000;
    let height = 0;
    while (singleColumnSlot({ height, width, slots }) < MIN_SLOT) height++;
    expect(hotbarColumns({ side: true, height, width, slots })).toBe(1);
    expect(hotbarColumns({ side: true, height: height - 1, width, slots })).toBe(2);
  });
});
