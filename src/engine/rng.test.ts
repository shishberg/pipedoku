import { describe, expect, it } from 'vitest';
import { createRng, sfc32 } from './rng';

/** Independent sfc32 using modular arithmetic instead of the bit tricks. */
function referenceSfc32(seed: [number, number, number, number]): () => number {
  const M = 2 ** 32;
  const rotl = (x: number, k: number): number => ((x * 2 ** k) % M) + Math.floor(x / 2 ** (32 - k));
  let [a, b, c, d] = seed;
  return () => {
    const t = (a + b + d) % M;
    d = (d + 1) % M;
    a = (b ^ Math.floor(b / 2 ** 9)) >>> 0;
    b = (c + ((c * 8) % M)) % M;
    c = (rotl(c, 21) + t) % M;
    return t;
  };
}

describe('rng', () => {
  it('sfc32 matches an independent reference implementation', () => {
    for (const seed of [[0, 0, 0, 0], [1, 2, 3, 4], [0xdeadbeef, 0xcafebabe, 0x12345678, 0xffffffff]] as [number, number, number, number][]) {
      const ours = sfc32(...seed);
      const ref = referenceSfc32(seed);
      for (let i = 0; i < 1000; i++) expect(ours()).toBe(ref());
    }
  });

  it('is deterministic per seed', () => {
    const a = createRng('pipedoku:v1:2026-01-01:easy');
    const b = createRng('pipedoku:v1:2026-01-01:easy');
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('differs between seeds', () => {
    const a = createRng('a');
    const b = createRng('b');
    const xs = Array.from({ length: 8 }, () => a.next());
    const ys = Array.from({ length: 8 }, () => b.next());
    expect(xs).not.toEqual(ys);
  });

  it('produces fixed values (guards cross-engine determinism)', () => {
    const r = createRng('pipedoku');
    expect(Array.from({ length: 3 }, () => r.int(1000))).toMatchInlineSnapshot(`
      [
        730,
        318,
        512,
      ]
    `);
  });

  it('int stays in range and shuffle is a permutation', () => {
    const r = createRng('x');
    for (let i = 0; i < 1000; i++) {
      const v = r.int(7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
    }
    const arr = r.shuffle([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...arr].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});
