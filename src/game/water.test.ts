import { describe, expect, it } from 'vitest';
import { rippleSteps, waterWave, winTimeline, winView } from './water';

const E_W = 10;
const N_S = 5;

/** 4x4: rows 0 and 2 are rings of east-west straights through the wrap, everything else is empty. */
const rings = (): number[] => Array.from({ length: 16 }, (_, i) => (Math.floor(i / 4) % 2 === 0 ? E_W : 0));

describe('waterWave', () => {
  it('numbers cells by pipe distance from the start, across the wrap', () => {
    const wave = waterWave(4, rings(), 1);
    expect(wave.dist.slice(0, 4)).toEqual([1, 0, 1, 2]);
  });

  it('records the arm each cell is filled from, toward its parent', () => {
    const wave = waterWave(4, rings(), 1);
    expect(wave.entry[1]).toBeNull();
    expect(wave.entry[0]).toBe(1);
    expect(wave.entry[2]).toBe(3);
    expect(wave.entry[3]).toBe(3);
  });

  it('follows a vertical wrap', () => {
    const tiles = Array.from({ length: 9 }, (_, i) => (i % 3 === 1 ? N_S : 0));
    const wave = waterWave(3, tiles, 1);
    expect(wave.dist[4]).toBe(1);
    expect(wave.dist[7]).toBe(1);
    expect(wave.entry[7]).toBe(2);
  });

  it('does not cross a pipe that has no partner', () => {
    const tiles = [N_S, 0, 0, 0, N_S, 0, 0, 0, 0];
    const wave = waterWave(3, tiles, 0);
    expect(wave.dist[1]).toBe(-1);
  });

  it('leaves empty tiles dry', () => {
    const wave = waterWave(4, rings(), 1);
    expect(wave.dist.slice(4, 8)).toEqual([-1, -1, -1, -1]);
  });

  it('floods separate pipe networks after the first, starting at the one nearest the start', () => {
    const wave = waterWave(4, rings(), 1);
    expect(wave.dist.slice(8, 12)).toEqual([4, 3, 4, 5]);
    expect(wave.entry[9]).toBeNull();
    expect(wave.max).toBe(5);
  });
});

describe('rippleSteps', () => {
  it('times each empty tile by the nearest wet cell in its row or column', () => {
    const tiles = rings();
    const wave = waterWave(4, tiles, 1);
    const ripples = rippleSteps(4, tiles, wave.dist);
    expect(ripples[0]).toBeNull();
    expect(ripples[5]).toBe(wave.dist[1]! + 1);
    expect(ripples[4]).toBe(Math.min(wave.dist[0]!, wave.dist[8]!) + 1);
  });
});

describe('winTimeline', () => {
  it('spreads the water over about 1.5 s whatever the distance, then bounces, then celebrates', () => {
    for (const max of [3, 12, 30]) {
      const t = winTimeline(max, 6, false);
      expect(t.waterEnd).toBeLessThanOrEqual(1500);
      if (t.step < 120) expect(t.waterEnd).toBeGreaterThan(1500 - (max + 2));
      expect(t.waterEnd).toBe(t.step * (max + 2));
      expect(t.bounceStart).toBeGreaterThanOrEqual(t.waterEnd);
      expect(t.celebrateAt).toBeGreaterThan(t.bounceStart);
      expect(t.total).toBeGreaterThanOrEqual(t.celebrateAt);
      expect(t.total).toBeLessThan(3000);
    }
  });

  it('ends the last splash before the bounce starts', () => {
    const tiles = rings();
    const wave = waterWave(4, tiles, 1);
    const t = winTimeline(wave.max, 4, false);
    const last = Math.max(...wave.dist, ...rippleSteps(4, tiles, wave.dist).map((r) => r ?? 0));
    expect(last * t.step).toBeLessThanOrEqual(t.waterEnd);
    expect(t.waterEnd).toBeLessThan(t.bounceStart);
  });

  it('caps the step so a short chain does not crawl', () => {
    expect(winTimeline(2, 6, false).step).toBe(120);
  });

  it('is a short fade with no stagger for reduced motion', () => {
    const t = winTimeline(12, 6, true);
    expect(t.total).toBeLessThan(700);
    expect(t.reduced).toBe(true);
  });
});

describe('winView', () => {
  const view = (animate: boolean, reducedMotion = false) => winView(4, rings(), 1, animate, reducedMotion);

  it('gives each cell the arm its water arrives by, its splash step and when it starts to fill', () => {
    const v = view(true);
    const wave = waterWave(4, rings(), 1);
    expect(v.animate).toBe(true);
    expect(v.cells).toHaveLength(16);
    expect(v.cells[1]).toMatchObject({ animate: true, entry: null, delay: 0, ripple: null });
    expect(v.cells[0]!.entry).toBe(wave.entry[0]);
    expect(v.cells[2]!.delay).toBe(wave.dist[2]! * v.timeline.step);
    expect(v.cells[4]!.ripple).toBe(rippleSteps(4, rings(), wave.dist)[4]);
  });

  it('starts each diagonal of cells bouncing one stagger after the last, and the last cell ends the sequence', () => {
    const { cells, timeline } = view(true);
    expect(cells[0]!.bounce).toEqual({ delay: timeline.bounceStart, duration: timeline.bounceDuration });
    expect(cells[5]!.bounce!.delay).toBe(timeline.bounceStart + 2 * timeline.stagger);
    expect(cells[15]!.bounce!.delay + timeline.bounceDuration).toBe(timeline.total);
  });

  it('shows the finished water with no motion when not animating', () => {
    const { animate, cells, timeline } = view(false);
    expect(animate).toBe(false);
    expect(timeline.reduced).toBe(true);
    for (const c of cells) expect(c).toMatchObject({ animate: false, step: 0, delay: 0, bounce: null });
  });

  it('drops the fill timing and the bounce but keeps the water when the player prefers reduced motion', () => {
    const { cells, timeline } = view(true, true);
    expect(timeline.reduced).toBe(true);
    for (const c of cells) expect(c).toMatchObject({ animate: true, step: 0, delay: 0, bounce: null });
  });
});
