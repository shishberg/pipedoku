import { performance } from 'node:perf_hooks';
import { RULE_ORDER } from '../src/engine/grader';
import { allCells, removeBest } from '../src/engine/removal';
import { createRng } from '../src/engine/rng';
import { countSolutions, randomSolution } from '../src/engine/solver';
import { TILE_CLASSES, tilesOfClasses, type Tile, type TileClass } from '../src/engine/tiles';

const [sizeArg, classArg, samplesArg] = process.argv.slice(2);
if (sizeArg === undefined || classArg === undefined) {
  console.error('usage: pnpm survey <size> <class+class...> [samples]   e.g. survey 8 L+T');
  process.exit(1);
}
const isTileClass = (s: string): s is TileClass => (TILE_CLASSES as readonly string[]).includes(s);
const classes = classArg.split('+');
const size = Number(sizeArg);
const SAMPLES = Number(samplesArg ?? 30);
const unknown = classes.filter((c) => !isTileClass(c));
if (!Number.isInteger(size) || size < 1 || !Number.isInteger(SAMPLES) || SAMPLES < 1 || unknown.length > 0) {
  console.error(unknown.length > 0 ? `unknown tile class ${unknown.join(', ')}; use ${TILE_CLASSES.join(', ')}` : 'size and samples must be positive integers');
  process.exit(1);
}
const tiles = tilesOfClasses(classes.filter(isTileClass));
if (tiles.length !== size) {
  console.error(`a ${size}x${size} grid needs ${size} tiles, and ${classArg} has ${tiles.length}`);
  process.exit(1);
}

const RULESETS: Record<string, number> = { basic: 3, agree: 4, subset: 5, probe: 6 };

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
for (const [name, ruleCount] of Object.entries(RULESETS)) {
  const rules = RULE_ORDER.slice(0, ruleCount);
  const counts: number[] = [];
  const times: number[] = [];
  for (let i = 0; i < Math.min(SAMPLES, 12); i++) {
    const g0 = performance.now();
    const cells = removeBest({ size, tiles, rules, minGivens: 0, cap: size * size, rng: createRng(`gen:${i}`), solution: sols[i]! }, allCells(size), undefined, 1);
    if (cells === null) continue;
    times.push(performance.now() - g0);
    counts.push(cells.length);
  }
  counts.sort((a, b) => a - b);
  times.sort((a, b) => a - b);
  gen[name] = counts.length === 0 ? 'no sample solves' : `${counts[0]}/${counts[counts.length >> 1]}/${counts.at(-1)} ${Math.round(times.at(-1)!)}ms`;
}
console.log(JSON.stringify({ size, classes: classArg, solutions: count >= 5000 ? '>=5000' : count, distinctOfSamples: `${distinct.size}/${SAMPLES}`, givens: gen, ms: Math.round(performance.now() - t0) }));
