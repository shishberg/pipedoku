/**
 * Measures how hard each tier's daily puzzles are, and how hard some candidate tiers would be.
 *
 * For each puzzle it records:
 * - open: cells the player fills (cells minus givens).
 * - basic: share of the open cells that edge, single and hidden alone solve from the start, before any harder rule.
 * - stalls: times the basic rules ran dry and a harder rule (agree, subset, probe) had to find the next deduction.
 *   Each stall is a point where the player must spot something that is not a direct consequence of a placed tile.
 * - score: open + 10 × agree stalls + 25 × subset stalls + 60 × probe stalls. One open cell is about one routine
 *   placement; the weights say a stall costs about as much thinking as 10, 25 or 60 routine placements.
 *
 * Usage: pnpm --filter pipedoku difficulty [days]
 */
import { asymmetricSolution } from '../src/engine/generator';
import { grade, type RuleId } from '../src/engine/grader';
import { createRng } from '../src/engine/rng';
import { TIERS, TIER_IDS, type TierSpec } from '../src/engine/tiers';
import { tilesOfClasses, type Tile } from '../src/engine/tiles';

const DAYS = Number(process.argv[2] ?? 60);
const START = Date.UTC(2026, 0, 1);
const BASIC: RuleId[] = ['edge', 'single', 'hidden'];
const WEIGHT: Partial<Record<RuleId, number>> = { agree: 10, subset: 25, probe: 60 };

const SETS_8 = TIERS.easy.sets;
const SETS_9 = TIERS.hard.sets;
const SETS_10 = TIERS.expert.sets;
// The four tiers, then variants of them: a different givens floor, fewer rules, one more rule, and 10x10 with the probe rule, which no tier uses now.
const CANDIDATES: Record<string, TierSpec> = {
  ...TIERS,
  'easy 8x8, min 0': { ...TIERS.easy, minGivens: 0 },
  'basic 9x9, min 0': { size: 9, sets: SETS_9, rules: BASIC, minGivens: 0 },
  'agree 8x8, min 8': { size: 8, sets: SETS_8, rules: [...BASIC, 'agree'], minGivens: 8 },
  'agree 8x8, min 12': { size: 8, sets: SETS_8, rules: [...BASIC, 'agree'], minGivens: 12 },
  'agree 9x9, min 12': { size: 9, sets: SETS_9, rules: [...BASIC, 'agree'], minGivens: 12 },
  'subset 9x9, min 0': { size: 9, sets: SETS_9, rules: [...BASIC, 'agree', 'subset'], minGivens: 0 },
  'probe 10x10, min 0': { size: 10, sets: SETS_10, rules: [...BASIC, 'agree', 'subset', 'probe'], minGivens: 0 },
};

/** The same steps as `generate`, for any spec. */
function generateSpec(spec: TierSpec, seed: string): { size: number; tiles: Tile[]; givens: (Tile | null)[] } {
  const rng = createRng(seed);
  const sets = spec.sets.map((s) => tilesOfClasses(s));
  const tiles = sets[rng.int(sets.length)]!.slice();
  const solution = asymmetricSolution('easy', spec.size, tiles, rng);
  const givens: (Tile | null)[] = solution.slice();
  const order = rng.shuffle(Array.from({ length: spec.size ** 2 }, (_, i) => i));
  let remaining = spec.size ** 2;
  for (const cell of order) {
    if (remaining <= spec.minGivens) break;
    const kept = givens[cell]!;
    givens[cell] = null;
    if (grade({ size: spec.size, tiles, givens }, spec.rules).solved) remaining--;
    else givens[cell] = kept;
  }
  return { size: spec.size, tiles, givens };
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};
const range = (xs: number[]): string => `${Math.min(...xs)}–${median(xs)}–${Math.max(...xs)}`;

const rows: string[][] = [];
for (const [name, spec] of Object.entries(CANDIDATES)) {
  const open: number[] = [];
  const basic: number[] = [];
  const stalls: Record<string, number[]> = { agree: [], subset: [], probe: [] };
  const score: number[] = [];
  for (let day = 0; day < DAYS; day++) {
    const date = new Date(START + day * 86_400_000).toISOString().slice(0, 10);
    const tierId = (TIER_IDS as readonly string[]).includes(name) ? name : `candidate-${name}`;
    const p = generateSpec(spec, `pipedoku:v1:${date}:${tierId}`);
    const openCells = p.givens.filter((g) => g === null).length;
    const basicSolved = grade(p, BASIC).tiles.filter((t, i) => t !== null && p.givens[i] === null).length;
    const used = grade(p, spec.rules).rulesUsed;
    open.push(openCells);
    basic.push(Math.round((100 * basicSolved) / openCells));
    let s = openCells;
    for (const r of ['agree', 'subset', 'probe'] as const) {
      stalls[r]!.push(used[r] ?? 0);
      s += (used[r] ?? 0) * WEIGHT[r]!;
    }
    score.push(s);
  }
  rows.push([
    name,
    `${spec.size}x${spec.size}`,
    range(open),
    `${median(basic)}%`,
    ...(['agree', 'subset', 'probe'] as const).map((r) => (stalls[r]!.some((x) => x > 0) ? range(stalls[r]!) : '-')),
    range(score),
  ]);
}

const header = ['tier', 'grid', 'open cells', 'basic solves', 'agree stalls', 'subset stalls', 'probe stalls', 'score'];
const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
const line = (r: string[]): string => r.map((c, i) => c.padEnd(widths[i]!)).join('  ');
console.log(`${DAYS} seeds each; ranges are min–median–max; basic solves is the median share of open cells solved before the first stall`);
console.log(line(header));
for (const r of rows) console.log(line(r));
