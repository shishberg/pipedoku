import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { asymmetricSolution, generate } from '../../src/engine/generator';
import type { RuleId } from '../../src/engine/grader';
import { createRng } from '../../src/engine/rng';
import { TIERS, TIER_IDS, tierTileSets, type TierId } from '../../src/engine/tiers';
import { tileClass, type Tile, type TileClass } from '../../src/engine/tiles';
import { countGivens, median, verify, type Ctx, type Info, type Puzzle } from './core';
import { D1B_STATS, D3_STATS, PATTERNS, holds } from './patterns';

const dir = dirname(fileURLToPath(import.meta.url));
const K = Number(process.env.K ?? 40);
const PASSES = Number(process.env.PASSES ?? 5);
const BASE = Number(process.env.BASE ?? 40);
const PAT = process.env.PAT ? new RegExp(process.env.PAT) : null;
const ONLY_TIERS = process.env.TIERS ? process.env.TIERS.split(',') : null;
const BASE_CAP: Record<TierId, number> = { easy: 16, medium: 8, hard: 11, expert: 13 };
const BONUS = Number(process.env.BONUS ?? 0);
const CAP: Record<TierId, number> = { easy: BASE_CAP.easy + BONUS, medium: BASE_CAP.medium + BONUS, hard: BASE_CAP.hard + BONUS, expert: BASE_CAP.expert + BONUS };

const enc = (t: readonly (Tile | null)[]): string => t.map((v) => (v === null ? '.' : v.toString(16))).join('');
const classesOf = (tiles: Tile[]): TileClass[] => [...new Set(tiles.map(tileClass))];

interface Rec {
  setIdx: number;
  ok: boolean;
  givens: number;
  viable: boolean;
  ms: number;
  reason?: string;
  info?: Info;
}

const t0 = Date.now();
let mismatches = 0;
const data: Record<string, unknown> = { tiers: {} as Record<string, unknown> };

for (const tier of TIER_IDS as readonly TierId[]) {
  if (ONLY_TIERS && !ONLY_TIERS.includes(tier)) continue;
  const spec = TIERS[tier];
  const cap = CAP[tier];
  const sets = tierTileSets(tier);
  const setNames = sets.map((s) => classesOf(s).join('+'));

  const counts: number[] = [];
  for (let i = 0; i < BASE; i++) counts.push(countGivens(generate(tier, `baseline:${tier}:${i}`).givens));
  const baseline = { n: BASE, median: median(counts), min: Math.min(...counts), max: Math.max(...counts), underCap: counts.filter((c) => c <= cap).length / BASE };
  console.log(`[${tier}] cap ${cap}; baseline median ${baseline.median} range ${baseline.min}-${baseline.max}, at or under cap ${(baseline.underCap * 100).toFixed(0)}% (${((Date.now() - t0) / 1000).toFixed(0)}s)`);

  // Draw K asymmetric solutions, spread evenly over the tile sets.
  const sols: { setIdx: number; tiles: Tile[]; sol: Tile[] }[] = [];
  for (let k = 0; k < K; k++) {
    const setIdx = k % sets.length;
    const tiles = sets[setIdx]!.slice();
    sols.push({ setIdx, tiles, sol: asymmetricSolution(tier, spec.size, tiles, createRng(`sol:${tier}:${k}`)) });
  }
  const perSolution = sols.map(() => ({ applicable: 0, viable: 0 }));
  const records = new Map<string, Rec[]>();
  const examples = new Map<string, { rec: Rec; puz: Puzzle; seed: string; rules: Record<string, number> }[]>();

  for (const pat of PATTERNS) {
    if (PAT && !PAT.test(pat.id)) continue;
    const recs: Rec[] = [];
    const exs: { rec: Rec; puz: Puzzle; seed: string; rules: Record<string, number> }[] = [];
    const tp = Date.now();
    for (let k = 0; k < K; k++) {
      const { setIdx, tiles, sol } = sols[k]!;
      const classes = classesOf(tiles);
      if (pat.applies && !pat.applies(classes)) continue;
      const seed = `${pat.id}:${tier}:${k}`;
      const ctx: Ctx = { tier, size: spec.size, tiles, classes, rules: spec.rules as readonly RuleId[], minGivens: spec.minGivens, cap, passes: PASSES, rng: createRng(seed) };
      const ts = Date.now();
      let out;
      try {
        out = pat.run(ctx, sol);
      } catch (e) {
        out = { ok: false as const, reason: `error: ${(e as Error).message}` };
      }
      const ms = Date.now() - ts;
      perSolution[k]!.applicable++;
      const rec: Rec = { setIdx, ok: out.ok, givens: 0, viable: false, ms, info: out.info, reason: out.ok ? undefined : out.reason };
      if (out.ok) {
        rec.givens = countGivens(out.givens);
        rec.viable = rec.givens <= cap;
        if (rec.viable) {
          const puz: Puzzle = { tier, size: spec.size, tiles, givens: out.givens, solution: out.solution, extra: out.extra };
          const v = verify(puz, (p) => holds(pat, p));
          if (v.error) {
            mismatches++;
            console.error(`MISMATCH ${seed}: ${v.error}`);
            rec.viable = false;
          } else {
            perSolution[k]!.viable++;
            exs.push({ rec, puz, seed, rules: v.grade!.rulesUsed as Record<string, number> });
          }
        }
      }
      recs.push(rec);
    }
    records.set(pat.id, recs);
    examples.set(pat.id, exs);
    console.log(`[${tier}] ${pat.id.padEnd(4)} viable ${recs.filter((r) => r.viable).length}/${recs.length} (${((Date.now() - tp) / 1000).toFixed(1)}s, total ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }

  const patterns: unknown[] = [];
  for (const pat of PATTERNS) {
    const recs = records.get(pat.id);
    if (!recs) continue;
    if (!recs.length) {
      patterns.push({ id: pat.id, group: pat.group, name: pat.name, desc: pat.desc, na: true });
      continue;
    }
    const viable = recs.filter((r) => r.viable);
    const okAny = recs.filter((r) => r.ok);
    const perSet = sets.map((_, i) => {
      const rs = recs.filter((r) => r.setIdx === i);
      const keys = new Set(rs.flatMap((r) => Object.keys(r.info ?? {})));
      const info: Record<string, number> = {};
      for (const key of keys) info[key] = median(rs.filter((r) => r.info && key in r.info).map((r) => r.info![key]!));
      return {
        set: setNames[i]!,
        n: rs.length,
        viable: rs.filter((r) => r.viable).length,
        medianViable: rs.some((r) => r.viable) ? median(rs.filter((r) => r.viable).map((r) => r.givens)) : null,
        medianAny: rs.some((r) => r.ok) ? median(rs.filter((r) => r.ok).map((r) => r.givens)) : null,
        within: [0, 1, 2, 3, 4].map((j) => rs.filter((r) => r.ok && r.givens <= BASE_CAP[tier] + j).length),
        minAny: rs.some((r) => r.ok) ? Math.min(...rs.filter((r) => r.ok).map((r) => r.givens)) : null,
        info,
      };
    });
    const rulesUsed: Record<string, number> = {};
    const exs = examples.get(pat.id)!;
    for (const e of exs) for (const [k, n] of Object.entries(e.rules)) rulesUsed[k] = (rulesUsed[k] ?? 0) + n;
    // Up to 3 viable examples from different sets, fewest givens first.
    const bySet = new Map<number, (typeof exs)[number]>();
    for (const e of exs) {
      const cur = bySet.get(e.rec.setIdx);
      if (!cur || e.rec.givens < cur.rec.givens) bySet.set(e.rec.setIdx, e);
    }
    const chosen = [...bySet.values()].sort((a, b) => a.rec.givens - b.rec.givens).slice(0, 3);
    const reasons = new Map<string, number>();
    for (const r of recs) if (!r.ok && r.reason) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
    patterns.push({
      id: pat.id,
      group: pat.group,
      name: pat.name,
      desc: pat.desc,
      n: recs.length,
      viable: viable.length,
      successAny: okAny.length,
      perSet,
      medianViable: viable.length ? median(viable.map((r) => r.givens)) : null,
      medianAny: okAny.length ? median(okAny.map((r) => r.givens)) : null,
      bestSeen: okAny.length ? Math.min(...okAny.map((r) => r.givens)) : null,
      rulesUsed,
      meanMs: Math.round(recs.reduce((a, r) => a + r.ms, 0) / recs.length),
      examples: chosen.map((e) => ({ seed: e.seed, set: setNames[e.rec.setIdx], givens: e.rec.givens, givensStr: enc(e.puz.givens), solutionStr: enc(e.puz.solution), extra: e.puz.extra })),
      reasons: [...reasons.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([r, n]) => ({ r, n })),
    });
  }
  const applicableCounts = perSolution.filter((p) => p.applicable);
  const summary = {
    solutions: K,
    anyViable: perSolution.filter((p) => p.viable > 0).length / K,
    randomViable: applicableCounts.reduce((a, p) => a + p.viable / p.applicable, 0) / K,
  };
  console.log(`[${tier}] solutions with at least one viable pattern ${(summary.anyViable * 100).toFixed(0)}%, random applicable pattern viable ${(summary.randomViable * 100).toFixed(0)}%`);
  const d3stats = Object.fromEntries(Object.entries(D3_STATS).filter(([k]) => k.startsWith(`${tier}|`)).map(([k, v]) => [k.slice(tier.length + 1), v]));
  if (Object.keys(d3stats).length) console.log(`[${tier}] D3 stats`, JSON.stringify(d3stats));
  if (D1B_STATS[tier]) console.log(`[${tier}] D1b stats`, JSON.stringify(D1B_STATS[tier]));
  (data.tiers as Record<string, unknown>)[tier] = { size: spec.size, minGivens: spec.minGivens, cap, rules: spec.rules, sets: setNames, baseline, summary, d1b: D1B_STATS[tier] ?? null, d3: d3stats, patterns };
}

data.meta = { solutions: K, passes: PASSES, baseline: BASE, seconds: Math.round((Date.now() - t0) / 1000) };
writeFileSync(join(dir, 'data.json'), JSON.stringify(data));
const tpl = readFileSync(join(dir, 'template.html'), 'utf8');
writeFileSync(join(dir, 'gallery.html'), tpl.replace('/*__DATA__*/', () => JSON.stringify(data).replace(/</g, '\\u003c')));
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(0)}s, mismatches ${mismatches}`);
if (mismatches) process.exit(1);
