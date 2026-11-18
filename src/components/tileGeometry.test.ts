import { describe, expect, it } from 'vitest';
import { armBand, armShine, armStart, CAP, capShine, ELBOW_HALVES, elbowPath, elbowShinePath, OVERRUN, PIPE_WIDTH, STUB_WATER_END } from './tileGeometry';

describe('armStart', () => {
  it('stops stubs short of the centre, draft arms at it and every other arm just past it', () => {
    expect(armStart('stub')).toBe(CAP.y + CAP.height / 2);
    expect(armStart('draft')).toBe(50);
    expect(armStart('T')).toBe(50.6);
  });
});

describe('armShine', () => {
  it('sits at x=42 on vertical arms and y=42 on horizontal arms, out past the cell edge', () => {
    for (const d of [0, 2] as const) {
      const l = armShine(d, 50, true);
      expect([l.x1, l.x2]).toEqual([42, 42]);
    }
    for (const d of [1, 3] as const) {
      const l = armShine(d, 50, true);
      expect([l.y1, l.y2]).toEqual([42, 42]);
    }
    expect(armShine(0, 50, true).y1).toBe(-OVERRUN.shine);
    expect(armShine(2, 50, true).y1).toBe(100 + OVERRUN.shine);
    expect(armShine(1, 50, true).x1).toBe(100 + OVERRUN.shine);
    expect(armShine(3, 50, true).x1).toBe(-OVERRUN.shine);
  });

  it('runs a joined arm 3 past the 42 line so arms overlap at a junction', () => {
    expect(armShine(0, 50, true)).toMatchObject({ y2: 45 });
    expect(armShine(2, 50, true)).toMatchObject({ y2: 39 });
    expect(armShine(1, 50, true)).toMatchObject({ x2: 39 });
    expect(armShine(3, 50, true)).toMatchObject({ x2: 45 });
  });

  it('stops an open arm at the end of its pipe', () => {
    expect(armShine(0, 44, false)).toMatchObject({ y2: 44 });
    expect(armShine(2, 44, false)).toMatchObject({ y2: 56 });
    expect(armShine(1, 44, false)).toMatchObject({ x2: 56 });
    expect(armShine(3, 44, false)).toMatchObject({ x2: 44 });
  });
});

describe('capShine', () => {
  it('lies on the top edge of north and south caps and the left edge of east and west caps', () => {
    expect(capShine(0)).toEqual({ x1: 28, y1: 40.5, x2: 72, y2: 40.5 });
    expect(capShine(2)).toEqual({ x1: 28, y1: 43.5, x2: 72, y2: 43.5 });
    expect(capShine(1)).toEqual({ x1: 43.5, y1: 28, x2: 43.5, y2: 72 });
    expect(capShine(3)).toEqual({ x1: 40.5, y1: 28, x2: 40.5, y2: 72 });
  });
});

describe('sleeve cap', () => {
  it('covers the end of a stub pipe, and the water stops short of it', () => {
    expect(armStart('stub')).toBeGreaterThan(CAP.y);
    expect(armStart('stub')).toBeLessThan(CAP.y + CAP.height);
    expect(STUB_WATER_END).toBeLessThan(CAP.y);
  });
});

describe('elbowPath', () => {
  it('is a quarter circle about the corner, running past both cell edges', () => {
    expect(elbowPath(0.8)).toBe('M50 -0.8 V0 A50 50 0 0 0 100 50 H100.8');
  });

  it('draws the two water halves so they overlap and each reaches one edge', () => {
    expect(elbowPath(3.2, ELBOW_HALVES[0])).toBe('M50 -3.2 V0 A50 50 0 0 0 67.86 38.3');
    expect(elbowPath(3.2, ELBOW_HALVES[1])).toBe('M61.7 32.14 A50 50 0 0 0 100 50 H103.2');
  });
});

describe('elbowShinePath', () => {
  it('starts and ends on the neighbouring arm highlights for every turn', () => {
    const o = OVERRUN.shine;
    expect(elbowShinePath(0)).toBe(`M42 -${o} V0 A58 42 0 0 0 100 42 H${100 + o}`);
    expect(elbowShinePath(1)).toBe(`M${100 + o} 42 H100 A58 58 0 0 0 42 100 V${100 + o}`);
    expect(elbowShinePath(2)).toBe(`M-${o} 42 H0 A42 58 0 0 1 42 100 V${100 + o}`);
    expect(elbowShinePath(3)).toBe(`M42 -${o} V0 A42 42 0 0 1 0 42 H-${o}`);
  });
});

describe('OVERRUN', () => {
  it('grows with the paint order, so a layer never shows its edge over the layer above it', () => {
    const order = [OVERRUN.outline, OVERRUN.body, OVERRUN.shine, OVERRUN.wet, OVERRUN.core];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(order.length);
    expect(OVERRUN.outline).toBeGreaterThan(0);
  });
});

describe('armBand', () => {
  it('runs from the centre to just past the edge, a pipe body wide', () => {
    expect(PIPE_WIDTH).toBe(36);
    expect(armBand(0)).toEqual({ x: 32, y: -0.8, width: 36, height: 50.8 });
    expect(armBand(2)).toEqual({ x: 32, y: 50, width: 36, height: 50.8 });
    expect(armBand(1)).toEqual({ x: 50, y: 32, width: 50.8, height: 36 });
    expect(armBand(3)).toEqual({ x: -0.8, y: 32, width: 50.8, height: 36 });
  });
});
