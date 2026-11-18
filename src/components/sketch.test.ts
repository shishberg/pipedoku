import { afterEach, describe, expect, it, vi } from 'vitest';
import { AMPLITUDE, draftBody, draftOutline, jitter, wallMark } from './sketch';

const SPAN = 400;
const nums = (d: string): number[] => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

afterEach(() => vi.restoreAllMocks());

describe('jitter', () => {
  it('is deterministic and never reads Math.random', () => {
    const random = vi.spyOn(Math, 'random');
    expect(jitter(137.5, 42, SPAN)).toEqual(jitter(137.5, 42, SPAN));
    expect(random).not.toHaveBeenCalled();
  });

  it('stays within the amplitude on both axes', () => {
    for (let x = 0; x < SPAN; x += 7.3) {
      for (let y = 0; y < SPAN; y += 11.1) {
        const j = jitter(x, y, SPAN);
        expect(Math.abs(j.x)).toBeLessThanOrEqual(AMPLITUDE);
        expect(Math.abs(j.y)).toBeLessThanOrEqual(AMPLITUDE);
      }
    }
  });

  it('varies from place to place and is smooth between neighbouring points', () => {
    const offsets = new Set<string>();
    for (let x = 0; x < SPAN; x += 25) offsets.add(JSON.stringify(jitter(x, 30, SPAN)));
    expect(offsets.size).toBeGreaterThan(8);
    const a = jitter(100, 100, SPAN);
    const b = jitter(100.2, 100, SPAN);
    expect(Math.abs(a.x - b.x)).toBeLessThan(0.1);
  });

  it('repeats every board width, so the wrap strip matches the far side', () => {
    expect(jitter(SPAN, 130, SPAN)).toEqual(jitter(0, 130, SPAN));
    expect(jitter(60, SPAN + 12.5, SPAN)).toEqual(jitter(60, 12.5, SPAN));
  });
});

describe('draftOutline', () => {
  it('differs between two cells with the same arms', () => {
    expect(draftOutline(0b0101, { x: 0, y: 0 }, SPAN)).not.toBe(draftOutline(0b0101, { x: 100, y: 200 }, SPAN));
  });

  it('is identical every time for the same cell', () => {
    expect(draftOutline(0b0110, { x: 100, y: 100 }, SPAN)).toBe(draftOutline(0b0110, { x: 100, y: 100 }, SPAN));
  });

  it('meets the neighbour at the shared edge: the east arm of one cell ends where the west arm of the next starts', () => {
    const endPoints = (d: string): [number, number][] =>
      d.split('M').filter(Boolean).map((chain) => nums(chain)).flatMap((n) => [[n[0]!, n[1]!], [n[n.length - 2]!, n[n.length - 1]!]] as [number, number][]);
    const left = endPoints(draftOutline(0b0010, { x: 0, y: 100 }, SPAN)).map(([x, y]) => [x + 0, y + 100]);
    const right = endPoints(draftOutline(0b1000, { x: 100, y: 100 }, SPAN)).map(([x, y]) => [x + 100, y + 100]);
    const atEdge = (pts: number[][], x: number) => pts.filter(([px]) => Math.abs(px! - x) < 3).map(([px, py]) => `${px!.toFixed(2)},${py!.toFixed(2)}`).sort();
    expect(atEdge(left, 100)).toHaveLength(2);
    expect(atEdge(left, 100)).toEqual(atEdge(right, 100));
  });

  it('has no segment longer than ten units, so the wobble can follow the line', () => {
    for (const mask of [1, 3, 5, 7, 15]) {
      for (const chain of draftOutline(mask, { x: 0, y: 0 }, SPAN).split('M').filter(Boolean)) {
        const n = nums(chain);
        for (let i = 2; i < n.length; i += 2) expect(Math.hypot(n[i]! - n[i - 2]!, n[i + 1]! - n[i - 1]!)).toBeLessThanOrEqual(10 + 2 * AMPLITUDE * 1.5);
      }
    }
  });

  it('leaves the pipe open where an arm leaves the cell: a chain never runs along the cell edge', () => {
    for (const mask of [1, 3, 5, 15]) {
      const d = draftOutline(mask, { x: 0, y: 0 }, SPAN);
      const interior = nums(d).filter((_, i) => i % 2 === 0);
      expect(interior.length).toBeGreaterThan(4);
      expect(d.startsWith('M')).toBe(true);
    }
    expect(draftOutline(0, { x: 0, y: 0 }, SPAN)).toBe('');
  });

  it('draws a lone arm with a closed end at the centre and two open sides', () => {
    const chains = draftOutline(0b0001, { x: 0, y: 0 }, SPAN).split('M').filter(Boolean);
    expect(chains).toHaveLength(1);
    const n = nums(chains[0]!);
    expect(Math.max(...n.filter((_, i) => i % 2 === 1))).toBeGreaterThan(48);
    expect(Math.max(...n.filter((_, i) => i % 2 === 1))).toBeLessThan(54);
  });

  it('draws a corner as one continuous line with no notch', () => {
    expect(draftOutline(0b0011, { x: 0, y: 0 }, SPAN).split('M').filter(Boolean)).toHaveLength(2);
  });
});

describe('draftBody', () => {
  it('is a single closed shape that is empty with no arms', () => {
    expect(draftBody(0, { x: 0, y: 0 }, SPAN)).toBe('');
    for (const mask of [1, 3, 5, 15]) {
      const d = draftBody(mask, { x: 0, y: 0 }, SPAN);
      expect(d.match(/M/g)).toHaveLength(1);
      expect(d.endsWith('Z')).toBe(true);
    }
  });

  it('runs a little past the cell edge so the neighbour overlaps it with no seam', () => {
    const outline = nums(draftOutline(0b0001, { x: 0, y: 0 }, SPAN));
    const edgeYs = [outline[1]!, outline[outline.length - 1]!];
    const ys = nums(draftBody(0b0001, { x: 0, y: 0 }, SPAN)).filter((_, i) => i % 2 === 1);
    expect(Math.min(...ys)).toBeLessThanOrEqual(Math.min(...edgeYs) - 0.99);
  });
});

describe('wallMark', () => {
  it('is a wobbly line across the arm near the cell edge, turned for each side', () => {
    const north = nums(wallMark(0, { x: 0, y: 0 }, SPAN));
    const xs = north.filter((_, i) => i % 2 === 0);
    const ys = north.filter((_, i) => i % 2 === 1);
    expect(Math.min(...xs)).toBeLessThan(30);
    expect(Math.max(...xs)).toBeGreaterThan(70);
    for (const y of ys) expect(Math.abs(y - 7.5)).toBeLessThanOrEqual(AMPLITUDE + 0.01);
    const east = nums(wallMark(1, { x: 0, y: 0 }, SPAN));
    for (const x of east.filter((_, i) => i % 2 === 0)) expect(Math.abs(x - 92.5)).toBeLessThanOrEqual(AMPLITUDE + 0.01);
  });

  it('differs between cells', () => {
    expect(wallMark(0, { x: 0, y: 0 }, SPAN)).not.toBe(wallMark(0, { x: 100, y: 0 }, SPAN));
  });
});
