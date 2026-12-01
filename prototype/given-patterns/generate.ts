import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate } from '../../src/engine/generator';
import type { RuleId } from '../../src/engine/grader';
import { createRng } from '../../src/engine/rng';
import { TIERS, TIER_IDS, tierTileSets, type TierId } from '../../src/engine/tiers';
import { tileClass, type Tile } from '../../src/engine/tiles';
import { median, verify, type Ctx, type Puzzle } from './core';
import { D1C_STATS, PATTERNS, holds } from './patterns';

const dir = dirname(fileURLToPath(import.meta.url));
const ATTEMPTS = Number(process.env.ATTEMPTS ?? 12);
const BASE = Number(process.env.BASE ?? 30);
const PAT = process.env.PAT ? new RegExp(process.env.PAT) : null;
const ONLY_TIERS = process.env.TIERS ? process.env.TIERS.split(',') : null;

const enc = (t: readonly (Tile | null)[]): string => t.map((v) => (v === null ? '.' : v.toString(16))).join('');
const setLabel = (tiles: Tile[]): string[] => [...new Set(tiles.map(tileClass))];

const t0 = Date.now();
let mismatches = 0;
const data: Record<string, unknown> = { tiers: {} as Record<string, unknown> };

for (const tier of TIER_IDS as readonly TierId[]) {
  if (ONLY_TIERS && !ONLY_TIERS.includes(tier)) continue;
  const spec = TIERS[tier];
  const sets = tierTileSets(tier);
  const setNames = sets.map((s) => setLabel(s).join('+'));

  const counts: number[] = [];
  for (let i = 0; i < BASE; i++) {
    const p = generate(tier, `baseline:${tier}:${i}`);
    counts.push(p.givens.filter((g) => g !== null).length);
  }
  const baseline = { n: BASE, median: median(counts), min: Math.min(...counts), max: Math.max(...counts) };
  console.log(`[${tier}] baseline median ${baseline.median} range ${baseline.min}-${baseline.max} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);

  const patterns: unknown[] = [];
  for (const pat of PATTERNS) {
    if (PAT && !PAT.test(pat.id)) continue;
    const applicable = sets.map((_, i) => i).filter((i) => !pat.applies || pat.applies(setLabel(sets[i]!) as never));
    if (!applicable.length) {
      patterns.push({ id: pat.id, group: pat.group, name: pat.name, desc: pat.desc, na: true });
      continue;
    }
    const perSet = sets.map((_, i) => ({ set: setNames[i]!, ok: 0, n: 0, applicable: applicable.includes(i) }));
    const givensOk: number[] = [];
    const msAll: number[] = [];
    const msOk: number[] = [];
    const rulesUsed: Record<string, number> = {};
    const reasons = new Map<string, number>();
    const examples: unknown[] = [];
    const seenSets = new Set<number>();
    const spare: unknown[] = [];
    let okCount = 0;
    let attempts = 0;
    const tp = Date.now();
    for (let a = 0; a < ATTEMPTS; a++) {
      const setIdx = applicable[a % applicable.length]!;
      const seed = `${pat.id}:${tier}:${a}`;
      const tiles = sets[setIdx]!.slice();
      const ctx: Ctx = { tier, size: spec.size, tiles, classes: setLabel(tiles) as never, rules: spec.rules as readonly RuleId[], minGivens: spec.minGivens, rng: createRng(seed) };
      const ts = Date.now();
      let out;
      try {
        out = pat.run(ctx);
      } catch (e) {
        out = { ok: false as const, reason: `error: ${(e as Error).message}` };
      }
      const ms = Date.now() - ts;
      attempts++;
      perSet[setIdx]!.n++;
      msAll.push(ms);
      if (!out.ok) {
        const key = `[${setNames[setIdx]}] ${out.reason}`;
        reasons.set(key, (reasons.get(key) ?? 0) + 1);
        continue;
      }
      const puz: Puzzle = { tier, size: spec.size, tiles, givens: out.givens, solution: out.solution, extra: out.extra };
      const v = verify(puz, (p) => holds(pat, p));
      if (v.error) {
        mismatches++;
        console.error(`MISMATCH ${seed}: ${v.error}`);
        continue;
      }
      okCount++;
      perSet[setIdx]!.ok++;
      msOk.push(ms);
      givensOk.push(puz.givens.filter((g) => g !== null).length);
      for (const [k, n] of Object.entries(v.grade!.rulesUsed)) rulesUsed[k] = (rulesUsed[k] ?? 0) + n;
      const ex = {
        seed,
        set: setNames[setIdx],
        setIdx,
        givens: givensOk.at(-1),
        givensStr: enc(puz.givens),
        solutionStr: enc(puz.solution),
        extra: puz.extra,
      };
      if (!seenSets.has(setIdx) && examples.length < 3) {
        seenSets.add(setIdx);
        examples.push(ex);
      } else spare.push(ex);
    }
    // top up with same-set successes if fewer than 3 distinct sets
    while (examples.length < 3 && spare.length) examples.push(spare.shift());
    const rec = {
      id: pat.id,
      group: pat.group,
      name: pat.name,
      desc: pat.desc,
      attempts,
      successes: okCount,
      perSet,
      medianGivens: okCount ? median(givensOk) : null,
      minGivensFound: okCount ? Math.min(...givensOk) : null,
      rulesUsed,
      medianMs: Math.round(median(msAll)),
      medianMsOk: okCount ? Math.round(median(msOk)) : null,
      examples,
      reasons: [...reasons.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([r, n]) => ({ r, n })),
    };
    patterns.push(rec);
    console.log(`[${tier}] ${pat.id.padEnd(4)} ${okCount}/${attempts} median ${rec.medianGivens ?? '-'} (${((Date.now() - tp) / 1000).toFixed(1)}s, total ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  for (const k of Object.keys(D1C_STATS)) if (k.endsWith(`:${tier}`)) console.log(`[${tier}] loop stats ${k}`, JSON.stringify(D1C_STATS[k]));
  (data.tiers as Record<string, unknown>)[tier] = { size: spec.size, minGivens: spec.minGivens, rules: spec.rules, sets: setNames, baseline, patterns };
}

(data as Record<string, unknown>).meta = { attempts: ATTEMPTS, baseline: BASE, seconds: Math.round((Date.now() - t0) / 1000) };
writeFileSync(join(dir, 'data.json'), JSON.stringify(data));
const tpl = readFileSync(join(dir, 'template.html'), 'utf8');
const json = JSON.stringify(data).replace(/</g, '\\u003c');
writeFileSync(join(dir, 'gallery.html'), tpl.replace('/*__DATA__*/', () => json));
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(0)}s, mismatches ${mismatches}`);
if (mismatches) process.exit(1);
