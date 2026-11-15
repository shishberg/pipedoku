import { getModel, initialCandidates, lowestBitIndex, neighbourFit, type Model } from './model';
import { popcount, type Tile } from './tiles';

/**
 * Named deduction rules, cheapest first.
 * - edge: a placed tile's arms limit its neighbours to tiles with the matching arm.
 * - single: a placed tile leaves its row and column's other cells.
 * - hidden: a tile with one possible cell in a line goes there (when every tile must appear in each line).
 * - agree: when every remaining candidate of a cell agrees on an arm, the neighbour's matching arm is forced.
 * - subset: naked pairs/triples in a line, plus hidden pairs/triples when every tile must appear.
 * - probe: assume a candidate, apply the basic rules, and eliminate it if they reach a contradiction.
 */
export type RuleId = 'edge' | 'single' | 'hidden' | 'agree' | 'subset' | 'probe';

export const RULE_ORDER: readonly RuleId[] = ['edge', 'single', 'hidden', 'agree', 'subset', 'probe'];

export interface GradeInput {
  size: number;
  tiles: readonly Tile[];
  givens: readonly (Tile | null)[];
}

export interface GradeResult {
  solved: boolean;
  /** Tile per cell as far as the rules got, null where still undecided. */
  tiles: (Tile | null)[];
  /** How many times each rule made progress. Rules never needed are absent. */
  rulesUsed: Partial<Record<RuleId, number>>;
}

const CONTRADICTION = -1;

const isSingle = (v: number): boolean => (v & (v - 1)) === 0;

/** Returns eliminations made, or CONTRADICTION. */
type Rule = (m: Model, cands: Uint16Array) => number;

function narrow(cands: Uint16Array, cell: number, next: number): number {
  if (next === cands[cell]) return 0;
  if (next === 0) return CONTRADICTION;
  cands[cell] = next;
  return 1;
}

/** Applies each cell's forced arms to its neighbours. `singlesOnly` restricts this to placed cells. */
function forceArms(m: Model, cands: Uint16Array, singlesOnly: boolean): number {
  let changes = 0;
  for (let c = 0; c < m.cells; c++) {
    const mask = cands[c]!;
    if (singlesOnly && !isSingle(mask)) continue;
    for (let d = 0; d < 4; d++) {
      const fit = neighbourFit(m, mask, d);
      if (fit < 0) continue;
      const nb = m.neighbour[c * 4 + d]!;
      const r = narrow(cands, nb, cands[nb]! & fit);
      if (r === CONTRADICTION) return r;
      changes += r;
    }
  }
  return changes;
}

const edge: Rule = (m, cands) => forceArms(m, cands, true);

const agree: Rule = (m, cands) => forceArms(m, cands, false);

const single: Rule = (m, cands) => {
  let changes = 0;
  for (let c = 0; c < m.cells; c++) {
    const mask = cands[c]!;
    if (!isSingle(mask)) continue;
    const ps = m.peers[c]!;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!;
      if (!(cands[p]! & mask)) continue;
      const r = narrow(cands, p, cands[p]! & ~mask);
      if (r === CONTRADICTION) return r;
      changes += r;
    }
  }
  return changes;
};

const hidden: Rule = (m, cands) => {
  if (!m.hiddenApplies) return 0;
  let changes = 0;
  for (const line of m.lines) {
    let once = 0;
    let twice = 0;
    for (let i = 0; i < line.length; i++) {
      const v = cands[line[i]!]!;
      twice |= once & v;
      once |= v;
    }
    if (once !== m.full) return CONTRADICTION;
    const unique = once & ~twice;
    if (unique === 0) continue;
    for (let i = 0; i < line.length; i++) {
      const cell = line[i]!;
      const hit = cands[cell]! & unique;
      if (hit === 0 || hit === cands[cell]) continue;
      if (!isSingle(hit)) return CONTRADICTION;
      cands[cell] = hit;
      changes++;
    }
  }
  return changes;
};

const MAX_SUBSET = 3;

/** Naked subsets: k cells whose candidates union to k tiles own those tiles. */
function nakedSubsets(m: Model, cands: Uint16Array): number {
  let changes = 0;
  for (const line of m.lines) {
    const n = line.length;
    const walk = (start: number, depth: number, union: number, members: number): number => {
      if (depth >= 2) {
        if (popcount(union) < depth) return CONTRADICTION;
        if (popcount(union) === depth) {
          for (let i = 0; i < n; i++) {
            if (members & (1 << i)) continue;
            const cell = line[i]!;
            if (!(cands[cell]! & union)) continue;
            const r = narrow(cands, cell, cands[cell]! & ~union);
            if (r === CONTRADICTION) return r;
            changes += r;
          }
        }
      }
      if (depth === MAX_SUBSET) return 0;
      for (let i = start; i < n; i++) {
        const v = cands[line[i]!]!;
        if (isSingle(v)) continue;
        const r = walk(i + 1, depth + 1, union | v, members | (1 << i));
        if (r === CONTRADICTION) return r;
      }
      return 0;
    };
    if (walk(0, 0, 0, 0) === CONTRADICTION) return CONTRADICTION;
  }
  return changes;
}

/** Hidden subsets: k tiles confined to k cells force those cells to hold only those tiles. */
function hiddenSubsets(m: Model, cands: Uint16Array): number {
  let changes = 0;
  const k = m.tiles.length;
  const where = new Int32Array(k);
  for (const line of m.lines) {
    where.fill(0);
    for (let i = 0; i < line.length; i++) {
      const v = cands[line[i]!]!;
      for (let t = 0; t < k; t++) if (v & (1 << t)) where[t]! |= 1 << i;
    }
    const walk = (start: number, depth: number, cellUnion: number, tiles: number): number => {
      if (depth >= 2) {
        const cellCount = popcount(cellUnion);
        if (cellCount < depth) return CONTRADICTION;
        if (cellCount === depth) {
          for (let i = 0; i < line.length; i++) {
            if (!(cellUnion & (1 << i))) continue;
            const cell = line[i]!;
            const r = narrow(cands, cell, cands[cell]! & tiles);
            if (r === CONTRADICTION) return r;
            changes += r;
          }
        }
      }
      if (depth === MAX_SUBSET) return 0;
      for (let t = start; t < k; t++) {
        if (isSingle(where[t]!)) continue;
        const r = walk(t + 1, depth + 1, cellUnion | where[t]!, tiles | (1 << t));
        if (r === CONTRADICTION) return r;
      }
      return 0;
    };
    if (walk(0, 0, 0, 0) === CONTRADICTION) return CONTRADICTION;
  }
  return changes;
}

const subset: Rule = (m, cands) => {
  const a = nakedSubsets(m, cands);
  if (a !== 0) return a;
  return m.hiddenApplies ? hiddenSubsets(m, cands) : 0;
};

const RULES: Record<Exclude<RuleId, 'probe'>, Rule> = { edge, single, hidden, agree, subset };

/** Runs the given cheap rules to a fixpoint. Returns false on contradiction. */
function settle(m: Model, cands: Uint16Array, rules: readonly Rule[]): boolean {
  for (;;) {
    let progressed = false;
    for (const rule of rules) {
      const r = rule(m, cands);
      if (r === CONTRADICTION) return false;
      if (r > 0) {
        progressed = true;
        break;
      }
    }
    if (!progressed) return true;
  }
}

function makeProbe(basic: readonly Rule[]): Rule {
  return (m, cands) => {
    const trial = new Uint16Array(m.cells);
    let changes = 0;
    for (let c = 0; c < m.cells; c++) {
      for (let bits = cands[c]!; bits && !isSingle(cands[c]!); bits &= bits - 1) {
        const bit = bits & -bits;
        trial.set(cands);
        trial[c] = bit;
        if (settle(m, trial, basic)) continue;
        const r = narrow(cands, c, cands[c]! & ~bit);
        if (r === CONTRADICTION) return r;
        changes += r;
      }
    }
    return changes;
  };
}

/** Solves with only the allowed rules, never guessing. Always cheapest rule first. */
export function grade(input: GradeInput, allowed: readonly RuleId[]): GradeResult {
  const m = getModel(input.size, input.tiles);
  const cands = initialCandidates(m, input.givens);
  const rulesUsed: Partial<Record<RuleId, number>> = {};
  if (cands === null) return { solved: false, tiles: new Array<Tile | null>(m.cells).fill(null), rulesUsed };
  const report = (solved: boolean): GradeResult => ({
    solved,
    tiles: Array.from(cands, (v) => (isSingle(v) ? m.tiles[lowestBitIndex(v)]! : null)),
    rulesUsed,
  });
  const ordered = RULE_ORDER.filter((r) => allowed.includes(r));
  const basic = ordered.filter((r): r is Exclude<RuleId, 'probe'> => r !== 'probe' && r !== 'subset').map((r) => RULES[r]);
  const steps: [RuleId, Rule][] = ordered.map((id) => [id, id === 'probe' ? makeProbe(basic) : RULES[id]]);
  for (;;) {
    let progressed = false;
    for (const [id, rule] of steps) {
      const r = rule(m, cands);
      if (r === CONTRADICTION) return report(false);
      if (r > 0) {
        rulesUsed[id] = (rulesUsed[id] ?? 0) + 1;
        progressed = true;
        break;
      }
    }
    if (!progressed) break;
  }
  for (let i = 0; i < m.cells; i++) if (!isSingle(cands[i]!)) return report(false);
  return report(true);
}
