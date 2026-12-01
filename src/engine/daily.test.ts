import { describe, expect, it } from 'vitest';
import { dailyPuzzle, generateDaily, versionFor, VERSIONS } from './daily';
import { dailySeed, generate } from './generator';
import { generateV2 } from './generatorV2';
import type { TierId } from './tiers';

const enc = (t: readonly (number | null)[]): string => t.map((v) => (v === null ? '.' : v.toString(16))).join('');

describe('versions', () => {
  it('lists versions in date order, v2 starting on 2026-12-02', () => {
    const froms = VERSIONS.map((v) => v.from);
    expect(froms).toEqual([...froms].sort());
    expect(froms.at(-1)).toBe('2026-12-02');
  });

  it('picks the latest version whose start date is not after the date', () => {
    expect(versionFor('2026-01-01')).toBe(VERSIONS[0]);
    expect(versionFor('2026-12-01')).toBe(VERSIONS[0]);
    expect(versionFor('2026-12-02')).toBe(VERSIONS[1]);
    expect(versionFor('2027-05-05')).toBe(VERSIONS[1]);
  });

  it('uses the first version for dates before it', () => {
    expect(versionFor('2025-06-01')).toBe(VERSIONS[0]);
  });

  it('generates with v1 on 2026-12-01 and v2 on 2026-12-02', () => {
    expect(dailyPuzzle('2026-12-01', 'easy')).toEqual(generate('easy', dailySeed('2026-12-01', 'easy')));
    expect(generateDaily('2026-12-01', 'easy').pattern).toBeNull();
    const v2 = generateV2('easy', dailySeed('2026-12-02', 'easy'));
    expect(generateDaily('2026-12-02', 'easy')).toEqual(v2);
    expect(dailyPuzzle('2026-12-02', 'easy')).toEqual(v2.puzzle);
  });
});

/** Output of the original generator, captured before v2 existed: date, tier, tile set, givens, solution (one hex digit per tile, `.` for no given). */
const V1_LOCK: [string, TierId, string, string, string][] = [
  ['2026-01-01', 'easy', '03569acf', '.3............f......f......a.06...0....a......3..a.95..c.....a.', '53fac069903c56fa6ac53f90fc53a9063f906ac5a906fc5306af953cc56903af'],
  ['2026-01-01', 'medium', '12478bde', '.................e.........1...d...................e.......78...', 'd17be84212d47eb82ebd178447812bed7be842d1b812d47e842ebd17ed47812b'],
  ['2026-01-01', 'hard', '1234689cf', '..........c..f..........2........6.............8........4........3........c......', '13f96c4282c16f9384816f942c34293816fc382c46f91c6813f942f942c3816943812c6f6fc428139'],
  ['2026-01-01', 'expert', '35679abcde', '.....6......3............................e...................5.......e....6..c........d..c.7........', '93ebd6c57aec3ab97d56396eac57bd6a97ed3bc5bec3956ad7ad56c7be93c57d3ba96e7bd56aec3956b97ed3acd7ac5396eb'],
  ['2026-06-15', 'easy', '12478bde', '.4..........2b.d..........7.d...2.b..7..e.....47.b.......2......', '8417bd2e47812bedd142e87bb87ed4122ebd1784ed2b81477be842d112d47eb8'],
  ['2026-06-15', 'medium', '12478bde', '....8.e...........d.7......................8....1...d.......b...', '412b87ed7842ebd1bed4781287bd142eeb812d47d2e8417b147ed2b82d17be84'],
  ['2026-06-15', 'hard', '1234689cf', '..............84..6...........3......8.2.....c.....f........9....................', '4286f913c96c13842f6f942c381f943812c63812c46f9c46813f9213fc429682c3f9681481296fc43'],
  ['2026-06-15', 'expert', '35679abcde', '........e....6.........9.................7e.5..............c......e.b.............7.................', 'd53b96c7ea93c6abd57eeab96c3d573eac7d6b95c7ed5396ab7bd53ea96c5693c7eabdb96ad57ec3ac7eb953d66d57eabc39'],
  ['2026-12-01', 'easy', '1234689c', '2......88..........6.1...4.9...c.......9...4......1.8......c4...', '2c4139688392c416c28691431469283c41386c2996c41382691382c4382c4691'],
  ['2026-12-01', 'medium', '3679bcde', '..e.3.......................................e..d.....7b.........', 'c6ed3b97d7b96ec37d6eb93c93d7c6ebec7b93d63b96ec7d6ec3d7b9b93c7d6e'],
  ['2026-12-01', 'hard', '03679bcde', '...9....e..................................0.3....6.....e...7....................', 'd7b903c6e93c06ed7bc03e97bd6bc03ed697ed6c7b9033b97d6ec006ed397bc697bc03ed7ed6bc039'],
  ['2026-12-01', 'expert', '01234689cf', '....4.....6..............8......................3...........8..............2........f..92..f......6.', '012846c3f96c4293f810f914683c023869102fc4c29684013f96c12f804383fc014296403fc296811403fc69282f8039146c'],
];

describe('v1 output is locked', () => {
  it.each(V1_LOCK)('%s %s', (date, tier, tiles, givens, solution) => {
    const p = dailyPuzzle(date, tier);
    expect(p.tiles.map((t) => t.toString(16)).join('')).toBe(tiles);
    expect(enc(p.givens)).toBe(givens);
    expect(enc(p.solution)).toBe(solution);
  }, 60_000);
});

/**
 * Output of generator v2: date, tier, tile set, givens, solution, pattern. A changed generator would change what a date shows, so any change
 * to v2's output (patterns, caps, search, rng use) must go into a new version with a later start date, not into v2. If this test fails, add a
 * version and leave these rows as they are.
 */
const V2_LOCK: [string, TierId, string, string, string, string | null][] = [
  ['2026-12-02', 'easy', '3679bcde', '.......6...c.b.......6...9..........3....7c....b......6e3....eb.', 'eb93d7c6d6ec7b937d3b96ecb96ec3d76eb93c7d97c6ed3bc3d7b96e3c7d6eb9', 'mirror-diag'],
  ['2026-12-02', 'medium', '03569acf', '.f.........5...3..............3..3..............6...f.........9.', '3f96ac05a9056fc306a953fcc56a903f53fc06a9903fc56a6ac3f950fc503a96', 'rot90'],
  ['2026-12-02', 'hard', '01234689c', '..c.9.1...3.....................................2.....................0.........2', '06c3941288394012c642816c03910283946c6c4028391391286c402806c3914c46912803913c40682', 'checkerboard'],
  ['2026-12-02', 'expert', '01234689cf', '.................................6..0..................1.......4........0....3..........c.3........9', '416802f93c96fc2810436f93c4281013c6f90428283f96c1048029413c6f02843c6f91c4016f9382f9401382c63c128046f9', 'x'],
  ['2027-03-15', 'easy', '12478bde', '..................2..d.....d...1....8.2e..b....d....d......412.8', 'bd17e8422b817ed4842ebd1747ed2b81d17b842e12b847ede842d17b7ed412b8', 'mirror-diag'],
  ['2027-03-15', 'medium', '12478bde', '...........d......d.7....d........2.............................', '7b842ed112ed47b82ed17b84ed12b847d12e847bb847ed12847bd12e47b812ed', 'mirror-diag'],
  ['2027-03-15', 'hard', '03679bcde', '0.........c...................b.................d.......b.............3.........0', '0397ed6bc6c03b97edbd6ec0397e97bd6c03d03c7b96e96ed3c07bc7b903ed67bc06ed393ed697bc0', 'x'],
  ['2027-03-15', 'expert', '01234689cf', '.....4..6.c.....4..............0........6..................8........2..............3.....0.3..f.....', '82c014396fc6f8014293f93c4016829041382fc668142c03f914296fc038410693f82c3c6f8294012f93c681400382f96c14', 'rot90'],
  ['2028-01-01', 'easy', '3679bcde', '.c....d...7c3b..9......b................7......d..c7bd...3....7.', 'bc697ed3ed7c3b9697d3c6eb693ed7bcd6eb93c77b96ec3d3ec7bd69c3bd697e', 'mirror-both'],
  ['2028-01-01', 'medium', '12478bde', '......2......................................1..d.4.........7...', '8417bd2e47812bed7be842d1b87ed4122ebd1784ed2b8147d142e87b12d47eb8', 'isolated-diagonal'],
  ['2028-01-01', 'hard', '03679bcde', '.7.....b.......................................7...e..............c.6....c.....d.', 'd7903c6be3d06c7be96be97d03c96bed3c0703c7be96dc07d6be93bed3907c6e93c06d7b7c6be93d0', 'mirror-lr'],
  ['2028-01-01', 'expert', '03679bcdef', '...............d....f.......0........6.c....................b.0........9.......................0....', '07e93c6bfdc3906d7ebffec6d7b9037fd3b906ec3bfc06ed796c3febd790bd07fe93c6e96d7fc03bd07b93fc6e96bec03fd7', 'checkerboard'],
];

describe('v2 output is locked', () => {
  it.each(V2_LOCK)('%s %s', (date, tier, tiles, givens, solution, pattern) => {
    const { puzzle: p, pattern: used } = generateDaily(date, tier);
    expect(p.tiles.map((t) => t.toString(16)).join('')).toBe(tiles);
    expect(enc(p.givens)).toBe(givens);
    expect(enc(p.solution)).toBe(solution);
    expect(used).toBe(pattern);
  }, 60_000);
});
