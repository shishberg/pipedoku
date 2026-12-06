/**
 * Measures how hard puzzles from generator v1 (givens removed in random order, no pattern) are for each tier's spec and for some candidate specs.
 * It does not measure the puzzles that ship now: those use patterns and have fewer givens. For those, see the givens column of `pnpm bench`.
 *
 * For each puzzle it records:
 * - open: cells the player fills (cells minus givens).
 * - basic: share of the open cells that edge, single and hidden alone solve from the start, before any harder rule.
 * - stalls: times the basic rules ran dry and a harder rule (agree, subset, probe) had to find the next deduction.
 *   Each stall is a point where the player must spot something that is not a direct consequence of a placed tile.
 * - score: open + 10 × agree stalls + 25 × subset stalls + 60 × probe stalls. One open cell is about one routine
 *   placement; the weights say a stall costs about as much thinking as 10, 25 or 60 routine placements.
 *
 * Usage: pnpm difficulty [days]
 */
import { dailySeed, VERSIONS } from '../src/engine/daily';
import { generate } from '../src/engine/generator';
import { grade, RULE_ORDER, type RuleId } from '../src/engine/grader';
import { TIERS, type TierId, type TierSpec } from '../src/engine/tiers';
import { printTable } from './table';

const V1 = VERSIONS[0]!;
const DAYS = Number(process.argv[2] ?? 60);
const START = Date.UTC(2026, 0, 1);
const BASIC = RULE_ORDER.slice(0, 3);
const WEIGHT: Partial<Record<RuleId, number>> = { agree: 10, subset: 25, probe: 60 };

const SETS_8 = TIERS.easy.sets;
const SETS_9 = TIERS.hard.sets;
const SETS_10 = TIERS.expert.sets;
// The four tiers, then variants of them: a different givens floor, fewer rules, one more rule, and 10x10 with the probe rule, which no tier uses.
// Nightmare is left out: its 16x16 puzzles take much longer to grade, and it uses Expert's rules.
const { nightmare: _nightmare, ...STANDARD } = TIERS;
const CANDIDATES: Record<string, TierSpec> = {
  ...STANDARD,
  'easy 8x8, min 0': { ...TIERS.easy, minGivens: 0, solution: 'search' },
  'basic 9x9, min 0': { size: 9, sets: SETS_9, rules: BASIC, minGivens: 0, solution: 'search' },
  'agree 8x8, min 8': { size: 8, sets: SETS_8, rules: [...BASIC, 'agree'], minGivens: 8, solution: 'search' },
  'agree 8x8, min 12': { size: 8, sets: SETS_8, rules: [...BASIC, 'agree'], minGivens: 12, solution: 'search' },
  'agree 9x9, min 12': { size: 9, sets: SETS_9, rules: [...BASIC, 'agree'], minGivens: 12, solution: 'search' },
  'subset 9x9, min 0': { size: 9, sets: SETS_9, rules: [...BASIC, 'agree', 'subset'], minGivens: 0, solution: 'search' },
  'probe 10x10, min 0': { size: 10, sets: SETS_10, rules: [...BASIC, 'agree', 'subset', 'probe'], minGivens: 0, solution: 'search' },
};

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
    const tier = name in TIERS ? (name as TierId) : 'easy';
    const p = generate(V1, tier, name in TIERS ? dailySeed(date, tier) : `pipedoku:v1:${date}:candidate-${name}`, spec).puzzle;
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
console.log(`${DAYS} seeds each; ranges are min–median–max; basic solves is the median share of open cells solved before the first stall`);
printTable(header, rows);
