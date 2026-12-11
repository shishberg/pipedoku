import { describe, expect, it } from 'vitest';
import { dailyPuzzle, dailySeed, generateDaily, localDateString, versionFor, VERSIONS } from './daily';
import { generate } from './generator';
import { grade } from './grader';
import { countSolutions } from './solver';
import { hasPeriodicArms, hasTranslationSymmetry } from './symmetry';
import { TIERS, type TierId } from './tiers';

const enc = (t: readonly (number | null)[]): string => t.map((v) => (v === null ? '.' : v.toString(16))).join('');

describe('dailySeed', () => {
  it('formats the seed', () => {
    expect(dailySeed('2026-11-16', 'hard')).toBe('pipedoku:v1:2026-11-16:hard');
  });
});

describe('localDateString', () => {
  it('pads month and day', () => {
    expect(localDateString(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('versions', () => {
  it('lists versions in date order, v4 starting on 2026-12-14', () => {
    const froms = VERSIONS.map((v) => v.from);
    expect(froms).toEqual([...froms].sort());
    expect(froms.at(-1)).toBe('2026-12-14');
  });

  it('picks the latest version whose start date is not after the date', () => {
    expect(versionFor('2026-01-01')).toBe(VERSIONS[0]);
    expect(versionFor('2026-12-01')).toBe(VERSIONS[0]);
    expect(versionFor('2026-12-02')).toBe(VERSIONS[1]);
    expect(versionFor('2026-12-03')).toBe(VERSIONS[1]);
    expect(versionFor('2026-12-04')).toBe(VERSIONS[2]);
    expect(versionFor('2026-12-13')).toBe(VERSIONS[2]);
    expect(versionFor('2026-12-14')).toBe(VERSIONS[3]);
    expect(versionFor('2027-05-05')).toBe(VERSIONS[3]);
  });

  it('differs between v3 and v4 only in the walk', () => {
    expect({ ...VERSIONS[3]!, from: '', walk: 'cells' }).toEqual({ ...VERSIONS[2]!, from: '' });
    expect(VERSIONS.map((v) => v.walk)).toEqual(['cells', 'cells', 'cells', 'arms']);
  });

  it('uses the first version for dates before it', () => {
    expect(versionFor('2025-06-01')).toBe(VERSIONS[0]);
  });

  it('generates with v1 on 2026-12-01, v2 on 2026-12-02, v3 on 2026-12-04 and v4 on 2026-12-14', () => {
    for (const [date, version] of [['2026-12-01', VERSIONS[0]!], ['2026-12-02', VERSIONS[1]!], ['2026-12-04', VERSIONS[2]!], ['2026-12-14', VERSIONS[3]!]] as const) {
      const expected = generate(version, 'easy', dailySeed(date, 'easy'));
      expect(generateDaily(date, 'easy')).toEqual(expected);
      expect(dailyPuzzle(date, 'easy')).toEqual(expected.puzzle);
    }
    expect(generateDaily('2026-12-01', 'easy').pattern).toBeNull();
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
  ['2026-12-02', 'easy', '3679bcde', '.b...........b.3.d.b.........3.7.e.9.........d.b..d.........6..9', 'eb93d7c6d6ec7b937d3b96ecb96ec3d76eb93c7d97c6ed3bc3d7b96e3c7d6eb9', 'isolated-diagonal'],
  ['2026-12-02', 'medium', '03569acf', '....a........f...6......c..............9......6...c........0....', '3f96ac05a9056fc306a953fcc56a903f53fc06a9903fc56a6ac3f950fc503a96', 'rot90'],
  ['2026-12-02', 'hard', '01234689c', '..c..4....3.4.....4..........2...............3..........0.......................2', '06c3941288394012c642816c03910283946c6c4028391391286c402806c3914c46912803913c40682', 'isolated'],
  ['2026-12-02', 'expert', '01234689cf', '......................9....8...................................4..6.....0....3..........c.3........9', '416802f93c96fc2810436f93c4281013c6f90428283f96c1048029413c6f02843c6f91c4016f9382f9401382c63c128046f9', 'x'],
  ['2027-03-15', 'easy', '12478bde', '..1.e......1.e......b..74........1.........8...de.4........4..b.', 'bd17e8422b817ed4842ebd1747ed2b81d17b842e12b847ede842d17b7ed412b8', 'isolated'],
  ['2027-03-15', 'medium', '12478bde', '7........2...........b................................2........d', '7b842ed112ed47b82ed17b84ed12b847d12e847bb847ed12847bd12e47b812ed', 'x'],
  ['2027-03-15', 'hard', '03679bcde', '..............................................6.......c.........b.........d.9.b..', '0397ed6bc6c03b97edbd6ec0397e97bd6c03d03c7b96e96ed3c07bc7b903ed67bc06ed393ed697bc0', 'isolated'],
  ['2027-03-15', 'expert', '01234689cf', '........6.c.f.............1.8...4..................................8...c.f.............1.0.3........', '82c014396fc6f8014293f93c4016829041382fc668142c03f914296fc038410693f82c3c6f8294012f93c681400382f96c14', 'rot90'],
  ['2028-01-01', 'easy', '3679bcde', 'b......3.d....9...d..6.....ed.......9.....9..c........6.c......e', 'bc697ed3ed7c3b9697d3c6eb693ed7bcd6eb93c77b96ec3d3ec7bd69c3bd697e', 'x'],
  ['2028-01-01', 'medium', '12478bde', '..................e..........4.....d...4.d.........2............', '8417bd2e47812bed7be842d1b87ed4122ebd1784ed2b8147d142e87b12d47eb8', 'isolated-diagonal'],
  ['2028-01-01', 'hard', '03679bcde', '...........0...b.............b...c.....7.e.............e.....c...................', 'd7903c6be3d06c7be96be97d03c96bed3c0703c7be96dc07d6be93bed3907c6e93c06d7b7c6be93d0', 'mirror-lr'],
  ['2028-01-01', 'expert', '03679bcdef', '.........d........b...c....9.....3..0.................e........7.............0.....................7', '07e93c6bfdc3906d7ebffec6d7b9037fd3b906ec3bfc06ed796c3febd790bd07fe93c6e96d7fc03bd07b93fc6e96bec03fd7', 'x'],
];

describe('v2 output is locked', () => {
  // Calls v2 directly: `generateDaily` uses a later version for later dates in the table.
  it.each(V2_LOCK)('%s %s', (date, tier, tiles, givens, solution, pattern) => {
    const { puzzle: p, pattern: used } = generate(VERSIONS[1]!, tier, dailySeed(date, tier));
    expect(p.tiles.map((t) => t.toString(16)).join('')).toBe(tiles);
    expect(enc(p.givens)).toBe(givens);
    expect(enc(p.solution)).toBe(solution);
    expect(used).toBe(pattern);
  }, 60_000);
});

/**
 * Output of generator v3: date, tier, tile set, givens, solution, pattern. Same rule as v2: any change to v3's output must go into a new version
 * with a later start date, not into v3. If this test fails, add a version and leave these rows as they are.
 */
const V3_LOCK: [string, TierId, string, string, string, string | null][] = [
  ['2026-12-04', 'easy', '3679bcde', '.b.....c...e.......be......c...6b...c......6d.......9...9.....c.', '6be97d3c7c3eb96d3d6bec79e97c3bd6bed3c697c396d7ebd6c793be97bd6ec3', 'rot180'],
  ['2026-12-04', 'medium', '3679bcde', '7......9......e......b...........................6......e.......', '7c6ed3b93d7b96ecc7d6eb93b93d7c6e6ec7b93dd3b96ec796ec3d7beb93c7d6', 'x'],
  ['2026-12-04', 'hard', '03679bcde', '...........3...9...e.....3.............................7.....e...b...d...........', 'b96d7ec03c03bd796e7ec6bd0393d796bec0eb903c7d6d6ec03b9797d3c06eb03be96d7c6c07e93bd', 'd4'],
  ['2026-12-04', 'expert', '12345689ac', '1.....................2..........2..........2..........2..........1.....6....4...c......1..........1', '12c53946a884396c512ac52a9138465142a86c3938142a956c6a8142c39596a85412c3a96c1384522c5386a9144396c52a81', 'x'],
  ['2027-03-15', 'easy', '12478bde', '...7.8.........4.......74......1d......e1......d.......b7.d4....', 'bd17e8422b817ed4842ebd1747ed2b81d17b842e12b847ede842d17b7ed412b8', 'frame'],
  ['2027-03-15', 'medium', '12478bde', '..8..e..1......8................................8......e..b..2..', '7b842ed112ed47b82ed17b84ed12b847d12e847bb847ed12847bd12e47b812ed', 'mirror-both'],
  ['2027-03-15', 'hard', '03679bcde', '....e...........e.b......................b......d...7........d...................', '0397ed6bc6c03b97edbd6ec0397e97bd6c03d03c7b96e96ed3c07bc7b903ed67bc06ed393ed697bc0', 'colour-T'],
  ['2027-03-15', 'expert', '01234689cf', '........................4.........38.......4..0.....29...0..........2c.......4.1.......1............', '82c014396fc6f8014293f93c4016829041382fc668142c03f914296fc038410693f82c3c6f8294012f93c681400382f96c14', 'whole-pipes'],
  ['2028-01-01', 'easy', '3679bcde', '.c6..ed........69......b6......c...............d.........3bd..7.', 'bc697ed3ed7c3b9697d3c6eb693ed7bcd6eb93c77b96ec3d3ec7bd69c3bd697e', 'frame'],
  ['2028-01-01', 'medium', '12478bde', '........4...................d.1..e.d...................b........', '8417bd2e47812bed7be842d1b87ed4122ebd1784ed2b8147d142e87b12d47eb8', 'rot180'],
  ['2028-01-01', 'hard', '03679bcde', '...........0...b...b..7..3.............................e..9..c...3...d...........', 'd7903c6be3d06c7be96be97d03c96bed3c0703c7be96dc07d6be93bed3907c6e93c06d7b7c6be93d0', 'mirror-both'],
  ['2028-01-01', 'expert', '03679bcdef', '.7.......d.......e...e..d.....7.............................b................................e....d.', '07e93c6bfdc3906d7ebffec6d7b9037fd3b906ec3bfc06ed796c3febd790bd07fe93c6e96d7fc03bd07b93fc6e96bec03fd7', 'colour-T'],
];

describe('v3 output is locked', () => {
  it.each(V3_LOCK)('%s %s', (date, tier, tiles, givens, solution, pattern) => {
    const { puzzle: p, pattern: used } = generateDaily(date, tier);
    expect(p.tiles.map((t) => t.toString(16)).join('')).toBe(tiles);
    expect(enc(p.givens)).toBe(givens);
    expect(enc(p.solution)).toBe(solution);
    expect(used).toBe(pattern);
  }, 60_000);
});

/** Nightmare's output on the version in force on each date (v3 before 2026-12-14, v4 from it). Same rule as the versions above: a change to it goes into a new version. */
const NIGHTMARE_LOCK: [string, TierId, string, string, string, string | null][] = [
  ['2026-12-06','nightmare','0123456789abcdef','...............9..........3..7.e...b.0.3.1......bd......3.0.f..7...............................8.06..........1......f.........8..f.........5......b..........6a.e...............................7..9.a.1......c5......b.1.a.9...d.4..9..........3...............','6ad543807bc12fe996fd12ac543807bec57b8043d12ae96fbd12ae943806fc5743806fc52ae97bd112ae97fd06bc5438806fc57be943d12a2e97fd16bc543a80afc17be943d5680207b8543e92fd16ace92ad16f807bc543fc043857ae92bd167be92ad16f8043c5543c06b817ae92fdd143e92ac56f807b3856bc02fd17ae94','rot180'],
  ['2026-12-14', 'nightmare', '0123456789abcdef', '............b.....e..5......0.....7.....4..........0.a81.....c4..7....6..0.....d.b..7....c..................a8............a....9e....b............52..................a....c..e.0.....e..7....3..80.....fd5.6..........9.....7.....4......8..d.....9............', '2a86ec457fd3b91046efd57b913802acd57b913c46ea802f7fd02a813b96ec4557fec46a802913bd3b957fd6ec402a816ec7fd53b912a80413bd57f802aec469ec413b92a8057fd6fd52a8046ec13b97913802afd57c46eb02ac46ed57fb9138a803b917fd546ec2c46a802913bd57feb9146ec02a87fd53802913bec46fd57a', 'rot180'],
  ['2027-03-15', 'nightmare', '0123456789abcdef', '......5....1.............7....eb.......7..c.......c....5.......06....3..2.........941.......3ac..b..........2.....4...6.f..............a.d...8.....6..........0..107.......6ad.........d..7....c5.......1....0.......a..0.......02....b.............c....2......', 'ec7bd052869143affd3a9416c78052ebb92e8507d3c416fa2ac147853ebd6f906ed053c12fa97b847f9412d06be83ac53b8506947afc2ed18043ad6bfc17e952c452e97abd03f816d516f83ea942bc079107bc2fe856ad4346e92fad507b813c57f86be9143ac02d13bc7af8052ed46902ad3ebc416f9578a86fc14392d507be', 'rot180'],
];

describe('v4', () => {
  it.each(['easy', 'medium', 'hard', 'expert'] as const)('makes the same %s puzzle as v3 for the same seed', (tier) => {
    const seed = dailySeed('2026-12-14', tier);
    expect(generate(VERSIONS[3]!, tier, seed)).toEqual(generate(VERSIONS[2]!, tier, seed));
  }, 60_000);

  it('uses the cell-clearing walk on 2026-12-13 and the arm walk on 2026-12-14', () => {
    const seed = dailySeed('2026-12-13', 'nightmare');
    expect(generateDaily('2026-12-13', 'nightmare')).toEqual(generate(VERSIONS[2]!, 'nightmare', seed));
    expect(hasPeriodicArms(generateDaily('2026-12-14', 'nightmare').puzzle.solution, 16)).toBe(false);
  }, 120_000);
});

/** Nightmare on a date v3 covers, as it was when the arm walk was added: v3 is still what 2026-12-13 and earlier get. */
const NIGHTMARE_V3_LOCK: [string, TierId, string, string, string, string | null][] = [
  ['2027-03-15','nightmare','0123456789abcdef','..........a.......7.05.......d6...............b...3.5..17..........a.........7.......b....6.......b.e......54.....a.......0.7......2.f.......6.....ea......8.9.......3....d.......0.........5..........ab..2.5...1...............01.......fb.a.......8..........','154396c2d7aebf80297805143befad6cead6c105429783bffc395041782d6eabbfead450168397c2ad543bf8296c017e83bfea96c01542d76eabfc2d54017839d7c2bf83954016ea3bfead6c01782954429783bfead6c01578016eabfc39542d968017eabfc2d543016c297ead543bf8c01542d783fbea96542d78396ebafc01','rot180'],
];

describe('nightmare under v3', () => {
  it.each(NIGHTMARE_V3_LOCK)('output is locked: %s %s', (date, tier, tiles, givens, solution, pattern) => {
    const { puzzle: p, pattern: used } = generate(VERSIONS[2]!, tier, dailySeed(date, tier));
    expect(p.tiles.map((t) => t.toString(16)).join('')).toBe(tiles);
    expect(enc(p.givens)).toBe(givens);
    expect(enc(p.solution)).toBe(solution);
    expect(used).toBe(pattern);
  }, 60_000);
});

describe('nightmare', () => {
  it.each(NIGHTMARE_LOCK)('output is locked: %s %s', (date, tier, tiles, givens, solution, pattern) => {
    const { puzzle: p, pattern: used } = generateDaily(date, tier);
    expect(p.tiles.map((t) => t.toString(16)).join('')).toBe(tiles);
    expect(enc(p.givens)).toBe(givens);
    expect(enc(p.solution)).toBe(solution);
    expect(used).toBe(pattern);
  }, 60_000);

  it('is a 16x16 puzzle with all 16 tiles and one solution that the tier\'s rules find', () => {
    const p = dailyPuzzle('2026-12-06', 'nightmare');
    expect(p.size).toBe(16);
    expect(p.tiles).toEqual(Array.from({ length: 16 }, (_, i) => i));
    expect(p.givens).toHaveLength(256);
    expect(countSolutions(p, p.givens, 2)).toBe(1);
    const r = grade(p, TIERS.nightmare.rules);
    expect(r.solved).toBe(true);
    expect(r.tiles).toEqual(p.solution);
    expect(hasTranslationSymmetry(p.solution, 16)).toBe(false);
  }, 60_000);
});
