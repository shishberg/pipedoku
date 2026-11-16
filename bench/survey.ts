import { performance } from 'node:perf_hooks';
import { grade, type RuleId } from '../src/engine/grader';
import { createRng } from '../src/engine/rng';
import { countSolutions, randomSolution } from '../src/engine/solver';
import { tilesOfClasses, type Tile, type TileClass } from '../src/engine/tiles';

const [sizeArg, classArg, samplesArg] = process.argv.slice(2);
if (sizeArg === undefined || classArg === undefined) {
  console.error('usage: pnpm --filter pipedoku survey <size> <class+class...> [samples]   e.g. survey 8 L+T');
  process.exit(1);
}
const size = Number(sizeArg);
const tiles = tilesOfClasses(classArg.split('+') as TileClass[]);
const SAMPLES = Number(samplesArg ?? 30);

const RULESETS: Record<string, RuleId[]> = {
  basic: ['edge', 'single', 'hidden'],
  agree: ['edge', 'single', 'hidden', 'agree'],
  subset: ['edge', 'single', 'hidden', 'agree', 'subset'],
  probe: ['edge', 'single', 'hidden', 'agree', 'subset', 'probe'],
};

function canon(sol: Tile[]): string {
  let best = '';
  for (let dr = 0; dr < size; dr++)
    for (let dc = 0; dc < size; dc++) {
      let s = '';
      for (let r = 0; r < size; r++)
        for (let c = 0; c < size; c++) s += sol[((r + dr) % size) * size + ((c + dc) % size)]!.toString(16);
      if (best === '' || s < best) best = s;
    }
  return best;
}

const t0 = performance.now();
const first = randomSolution({ size, tiles }, createRng('survey'));
if (first === null) {
  console.log(JSON.stringify({ size, classes: classArg, solutions: 0, ms: Math.round(performance.now() - t0) }));
  process.exit(0);
}
const count = countSolutions({ size, tiles }, new Array(size * size).fill(null), 5000);
const distinct = new Set<string>();
const sols: Tile[][] = [];
for (let i = 0; i < SAMPLES; i++) {
  const s = randomSolution({ size, tiles }, createRng(`survey:${i}`))!;
  distinct.add(canon(s));
  sols.push(s);
}
const gen: Record<string, string> = {};
for (const [name, rules] of Object.entries(RULESETS)) {
  const counts: number[] = [];
  const times: number[] = [];
  let failed = 0;
  for (let i = 0; i < Math.min(SAMPLES, 12); i++) {
    const rng = createRng(`gen:${i}`);
    const solution = sols[i]!;
    const givens: (Tile | null)[] = solution.slice();
    const g0 = performance.now();
    if (!grade({ size, tiles, givens }, rules).solved) { failed++; continue; }
    for (const cell of rng.shuffle(Array.from({ length: size * size }, (_, k) => k))) {
      const kept = givens[cell]!;
      givens[cell] = null;
      if (!grade({ size, tiles, givens }, rules).solved) givens[cell] = kept;
    }
    times.push(performance.now() - g0);
    counts.push(givens.filter((g) => g !== null).length);
  }
  counts.sort((a, b) => a - b);
  times.sort((a, b) => a - b);
  gen[name] = `${counts[0]}/${counts[counts.length >> 1]}/${counts.at(-1)} ${Math.round(times.at(-1)!)}ms`;
}
console.log(JSON.stringify({ size, classes: classArg, solutions: count >= 5000 ? '>=5000' : count, distinctOfSamples: `${distinct.size}/${SAMPLES}`, givens: gen, ms: Math.round(performance.now() - t0) }));
