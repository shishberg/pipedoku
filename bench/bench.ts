import { performance } from 'node:perf_hooks';
import { generateDaily } from '../src/engine/daily';
import { generate } from '../src/engine/generator';
import { RULE_ORDER, grade } from '../src/engine/grader';
import { countSolutions } from '../src/engine/solver';
import { TIERS, TIER_IDS } from '../src/engine/tiers';

const DAYS = Number(process.env.BENCH_DAYS ?? 40);
// Starts at the first day of generator v2, so the bench times what ships.
const START = Date.UTC(2026, 11, 2);

const pct = (sorted: number[], p: number): number => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)]!;
const fmt = (n: number): string => n.toFixed(1);

for (const tier of TIER_IDS) generate(tier, 'warmup');

const rows: string[][] = [];
for (const tier of TIER_IDS) {
  const times: number[] = [];
  const givenCounts: number[] = [];
  const used: Record<string, number> = {};
  const patterns: Record<string, number> = {};
  let bad = 0;
  let needsTop = 0;
  const top = RULE_ORDER.filter((r) => TIERS[tier].rules.includes(r)).at(-1)!;
  const withoutTop = TIERS[tier].rules.filter((r) => r !== top);
  for (let day = 0; day < DAYS; day++) {
    const date = new Date(START + day * 86_400_000).toISOString().slice(0, 10);
    const t0 = performance.now();
    const { puzzle: p, pattern } = generateDaily(date, tier);
    patterns[pattern ?? 'none'] = (patterns[pattern ?? 'none'] ?? 0) + 1;
    times.push(performance.now() - t0);
    givenCounts.push(p.givens.filter((g) => g !== null).length);
    const unique = countSolutions(p, p.givens, 2) === 1;
    const g = grade(p, TIERS[tier].rules);
    if (!unique || !g.solved) bad++;
    if (!grade(p, withoutTop).solved) needsTop++;
    for (const r of Object.keys(g.rulesUsed)) used[r] = (used[r] ?? 0) + 1;
  }
  times.sort((a, b) => a - b);
  givenCounts.sort((a, b) => a - b);
  const cells = TIERS[tier].size ** 2;
  rows.push([
    tier,
    `${TIERS[tier].size}x${TIERS[tier].size}`,
    fmt(pct(times, 0.5)),
    fmt(pct(times, 0.95)),
    fmt(times.at(-1)!),
    `${givenCounts[0]}/${pct(givenCounts, 0.5)}/${givenCounts.at(-1)} of ${cells}`,
    Object.entries(used).map(([r, c]) => `${r}:${c}/${DAYS}`).join(' ') || '-',
    `${top} ${needsTop}/${DAYS}`,
    Object.entries(patterns).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k}:${c}`).join(' '),
    String(bad),
  ]);
}

const header = ['tier', 'grid', 'median ms', 'p95 ms', 'max ms', 'givens min/med/max', 'puzzles that used rule', 'top rule needed', 'patterns', 'invalid'];
const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
const line = (r: string[]): string => r.map((c, i) => c.padEnd(widths[i]!)).join('  ');
console.log(`${DAYS} daily seeds per tier, node ${process.version}`);
console.log(line(header));
for (const r of rows) console.log(line(r));
