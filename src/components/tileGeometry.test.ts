import { describe, expect, it } from 'vitest';
import { armShine, collarShine, elbowShine } from './tileGeometry';

describe('armShine', () => {
  it('sits at x=42 on vertical arms and y=42 on horizontal arms', () => {
    for (const d of [0, 2] as const) {
      const l = armShine(d, 50);
      expect([l.x1, l.x2]).toEqual([42, 42]);
    }
    for (const d of [1, 3] as const) {
      const l = armShine(d, 50);
      expect([l.y1, l.y2]).toEqual([42, 42]);
    }
  });

  it('runs along each arm over the span 16..armStart-6, mirrored for S and W', () => {
    expect(armShine(0, 50)).toEqual({ x1: 42, y1: 44, x2: 42, y2: 16 });
    expect(armShine(2, 50)).toEqual({ x1: 42, y1: 56, x2: 42, y2: 84 });
    expect(armShine(1, 50)).toEqual({ x1: 56, y1: 42, x2: 84, y2: 42 });
    expect(armShine(3, 50)).toEqual({ x1: 44, y1: 42, x2: 16, y2: 42 });
  });
});

describe('collarShine', () => {
  it('lies on the top edge of N and S collars and the left edge of E and W collars', () => {
    expect(collarShine(0, false)).toEqual({ x1: 30, y1: 5.5, x2: 70, y2: 5.5 });
    expect(collarShine(2, false)).toEqual({ x1: 30, y1: 90.5, x2: 70, y2: 90.5 });
    expect(collarShine(1, false)).toEqual({ x1: 90.5, y1: 30, x2: 90.5, y2: 70 });
    expect(collarShine(3, false)).toEqual({ x1: 5.5, y1: 30, x2: 5.5, y2: 70 });
  });

  it('uses the fixed collar offsets and length', () => {
    expect(collarShine(0, true)).toEqual({ x1: 24, y1: 4.5, x2: 76, y2: 4.5 });
    expect(collarShine(2, true)).toEqual({ x1: 24, y1: 88.5, x2: 76, y2: 88.5 });
    expect(collarShine(1, true)).toEqual({ x1: 88.5, y1: 24, x2: 88.5, y2: 76 });
    expect(collarShine(3, true)).toEqual({ x1: 4.5, y1: 24, x2: 4.5, y2: 76 });
  });
});

describe('elbowShine', () => {
  it('is the centreline arc translated 8 units up and left, after the elbow turn', () => {
    expect(elbowShine(2)).toBe('translate(-8 -8) rotate(180 50 50)');
  });
});
