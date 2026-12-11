# Pipedoku design

Pipedoku is a daily browser puzzle.

## Rules

- The grid is N×N and toroidal: opposite edges join.
- Each cell holds one tile: a set of pipes going north, east, south and west (a 4-bit value).
- Each puzzle allows a set of exactly N tiles, closed under rotation.
- Every row and every column contains every tile of the set exactly once.
- Neighbouring pipes join up, including across the wrap: an east pipe means the cell to the east has a west pipe, and likewise north/south.
- Some cells are givens (fixed tiles). Daily puzzles have a unique solution.

A shared puzzle may have no solution or several, and its givens may contradict each other. Its tile set need only have N tiles. See Shared links.

Tile classes: empty, cross, stub, straight, L, T.

## Difficulty tiers

| Tier | Grid | Tile sets (one chosen per day from the seed) | Grader rules | Min givens |
|---|---|---|---|---|
| Easy | 8×8 | stub+L, stub+T, L+T, empty+cross+straight+L | edge, single, hidden | 14 |
| Medium | 8×8 | same as Easy | edge, single, hidden, agree | 0 |
| Hard | 9×9 | empty+stub+L, empty+L+T, cross+stub+L, cross+L+T | edge, single, hidden, agree | 0 |
| Expert | 10×10 | straight+stub+L, straight+L+T, empty+cross+stub+L, empty+cross+L+T | edge, single, hidden, agree, subset | 0 |
| Nightmare (hidden, see below) | 16×16 | all six classes (all 16 tiles) | edge, single, hidden, agree, subset | 0 |

The subset rule (k cells whose candidates add up to only k tiles, or k tiles that fit in only k cells) first appears in Expert. The probe rule (assume a tile, apply the basic rules, rule it out on contradiction) is not used by any tier, but stays in the grader.

The generator draws the day's tile set from the seeded rng, then the solution. Which givens it keeps depends on the version (see Daily puzzle).

`pnpm bench` times generation, `difficulty` measures grader stalls on puzzles from generator v1, and `survey <size> <class+class>` counts solutions for a tile set (for example `pnpm survey 8 L+T`).

### Nightmare

A fifth tier that does not appear until the player has solved a daily Expert puzzle. While it is locked nothing in the page mentions it. The unlock is permanent (`pipedoku:v1:nightmare` in localStorage, never pruned), and only a daily Expert game unlocks it: a shared puzzle never does, whatever its origin tier. A solved Expert game restored from today's storage also unlocks it. After the Expert win its button waits for the celebration, like the tier's check mark, and after a reload it shows at once. A locked player has no Nightmare game restored, a remembered Nightmare tier falls back to Easy, and selecting it does nothing. A shared link whose origin is Nightmare still opens for a locked player and is labelled as usual. In development, `?nightmare` in the URL unlocks it (`main.ts`, not in a production build).

A 16×16 grid needs exactly 16 tiles, so the only tile set is all 16, and `randomSolution`'s search cannot find a full solution of that size. `TierSpec.solution` says how a tier makes its solution (`'search'`, or `'walk'` for Nightmare), and the generator follows it. A `'walk'` tier makes its solution with one of two walks in `engine/walk.ts`, chosen by the generator version (`GeneratorConfig.walk`): the cell-clearing walk (`walkedSolution`) in versions 1 to 3, and the arm walk (`armWalkedSolution`) from version 4. Both start from a fixed valid solution moved by a symmetry of the puzzle, take random-completion steps from the solver under a node limit, and are driven only by the seeded rng and node counts, so they are deterministic. Patterns and removal then run unchanged with a cap of 48 givens (see the measured givens above). Both walks measure how much a board repeats itself with the echo: the most cells equal to their translated cell, over all 255 non-zero toroidal translations (`engine/echo.ts`). The diagonal pairs are the cells equal to the cell one down and one right, plus those equal to the cell one down and one left. Both walks steer on the score echo plus twice the diagonal pairs.

**Cell-clearing walk (versions 1 to 3).** It starts from a fixed cyclic solution, each row the previous one shifted by a cell. Because 300 steps do not mix that grid (seeds shared 47 to 96 cells with it and up to 119 with each other, against about 16 by chance), four rng draws first pick a symmetry of the puzzle and apply it to the start: one of the 8 rotations and reflections of the square (tiles move with the cells), a toroidal translation, and optionally the pipe complement (tile `t` becomes `15 - t`). Each step clears every cell with probability 0.8 and asks the solver (`randomCompletion`, with a limit of 300 nodes) for a random completion; a step that hits the limit leaves the grid. The warm-up accepts every completion for at least 300 steps, and goes on while the grid has a translation symmetry. It throws if it takes more than 600 steps (the worker reports a failed puzzle). Steering then takes exactly 1500 steps. It skips a completion equal to the current grid, refuses one with a translation symmetry, and accepts another only when its score does not rise. The symmetry refusal matters because a completion with fewer diagonal pairs can still leave the echo at 256, so score alone could hold a grid in the symmetric state, or move it there, with no way out. The 300-node limit is a trade: a 300-step walk with a limit of 5000 nodes makes 140 moves in 1207 ms, and with 300 nodes it makes 125 in 171 ms. Measured on 400 consecutive daily seeds from 2026-12-06, none threw; the warm-up took 300 steps on 333 days and at most 373 (median 300); the boards have an echo of 82 to 240 cells of 256 (median 144), 4 to 97 diagonal pairs of 512 (median 40) and the puzzles 36 to 48 givens (median 44). Generating a puzzle, patterns and removal included, takes a median of 1.1 s in Node (99th percentile 1.3 s, maximum 1.3 s). The echo is reduced, not removed, and each tile tends to stay on one family of diagonals.

**Arm walk (version 4 onward).** It starts from `mixedGrid`, a fixed valid solution stored as 256 hex digits, with no periodic arms and an echo of at most 64, moved by the same four-draw symmetry. Each step keeps two arms of every cell and re-solves the other two (`randomCompletionKeeping`, with a limit of 300 nodes; a step that hits the limit leaves the grid). Even steps keep every cell's north and south arms and re-solve its east and west arms; odd steps do the reverse. Changing the arms of whole rows or columns at once moves the board further per step than clearing cells does. A board whose east arms (or south arms) are unchanged by some non-zero translation (`hasPeriodicArms` in `engine/symmetry.ts`) tends to stay that way under this move, which is why the start is a mixed grid and not the cyclic one, and why every board the walk accepts is checked for it. The warm-up accepts every completion without periodic arms for at least 300 steps and goes on while the echo is above 64; it throws at 1200 steps. Steering then takes exactly 300 more steps, counted on from the warm-up so the two step kinds keep alternating. It skips a completion equal to the current grid or with periodic arms, and accepts another only when its score does not rise. Measured on 2,000 seeds, no warm-up took more than 400 steps. Measured on 400 consecutive daily seeds from 2026-12-14, none threw; the boards have an echo of 28 to 62 cells of 256 (median 38), 4 to 36 diagonal pairs of 512 (median 21) and the puzzles 40 to 48 givens (median 46). Generating a puzzle, patterns and removal included, takes a median of 0.6 s in Node (99th percentile 1.0 s, maximum 1.3 s).

Nightmare uses whichever generator version applies to the date; it has no version of its own.

## Daily puzzle

- One puzzle per tier per day, with no archive. A shared link is the exception.
- The seed is `pipedoku:v1:YYYY-MM-DD:<tier>`, using the browser's local date. Generation is deterministic (no `Math.random`, no time-based cutoffs) and runs in a Web Worker.
- `engine/daily.ts` lists the generator versions with start dates, each with its pattern list, number of removal orders and which walk makes Nightmare's solution, and `engine/generator.ts` is the one generator they all run through. A date uses the latest version that starts on or before it, so a new version never changes an earlier day. Version 1 applies until 2026-12-01, version 2 from 2026-12-02 to 2026-12-03, version 3 from 2026-12-04 to 2026-12-13 and version 4 from 2026-12-14. Version 4 differs from version 3 only in Nightmare's walk.
- Version 1 has no patterns. It goes through the cells once in random order and removes each given if the grader, using only the tier's rules, still solves the puzzle without guessing. It stops at the tier's `minGivens`.
- Version 2 makes the givens follow a pattern, so the clues have a shape. It shuffles the patterns that fit the tile set and takes the first whose givens come within the tier's cap (easy 16, medium 8, hard 11, expert 13; whole pipes gets 3 more). If none does, it removes givens with no pattern and accepts the result, even over the cap.
- Version 3 uses the same method with four patterns removed from the list: the left-right mirror, the diagonal mirror and both isolated patterns, whose givens look scattered. It also adds the inward and outward patterns. Everything else (caps, removal, fallback) is unchanged.
- A pattern starts from the largest set it allows. When that set does not solve, or has fewer than `minGivens` cells, the pattern fails at once, because more givens never make the grader do worse. Otherwise it removes givens (single cells, or whole groups such as orbits or pipe networks) in random order, and a removal is kept only while the tier's rules still solve the puzzle and `minGivens` remain. Most patterns try 5 removal orders and keep the fewest givens. Isolated tries 5 random starting sets with one order each. Closed outline builds a few valid sets, then does 5 removals from sets drawn from them.
- Patterns (`engine/patterns.ts`, each with a predicate that checks a set of givens). Each version in `engine/daily.ts` lists the ones it uses, in order. Version 2 uses all but inward and outward. Version 3 leaves out the left-right mirror, the diagonal mirror and both isolated patterns, and adds inward and outward:
  - Symmetry: the givens are a union of cell orbits under rotation by 180 or 90 degrees, a left-right mirror (not in v3), a diagonal mirror (not in v3), both mirrors, or all eight symmetries of the square. The tiles need not match.
  - Allowed cells: the frame (outer rows and columns), the two diagonals, the tiles of one colour (one pattern per class in the set, and one for empty and cross together), or the tiles that say nothing about direction (empty, cross, straight).
  - Inward and outward (v3 only, not on easy, where too few cells qualify to reach its minimum givens): the givens are cells whose solution tile suits that place on a grid without wrap. The centre band is the middle row and column (the middle two of each on an even grid). The cells in both are the centre, the rest of the band on each side are four arms, and the other cells are four quadrants. In the centre the tile is empty, cross or a straight. In a quadrant it is the corner whose arms point at the centre (inward) or away from it (outward). On an arm it is a straight running along the arm, or a stub or T whose stem points at the centre (inward) or away from it (outward).
  - Isolated (not in v3): no two givens touch orthogonally, with wrap. A second variant also forbids touching diagonally.
  - Closed outline: without wrap, a given has an arm in a direction exactly when the next given that way is reached by it, so the pipes join consecutive givens in each row and column and none leaves the board. Whole connected pieces, and single cells that pass straight through, are removed.
  - Whole pipes: every arm of a given leads to a given, so the givens are complete pipe networks of the solution. Networks larger than the cap are left out, and the rest are removed whole. If the result is over the cap, a bounded search tries unions of networks.
- The generator rejects solutions that map onto themselves under a toroidal translation, and draws again.
- localStorage keeps the current puzzle (givens, solution, tile set) and the walls per date and tier, so a generator change cannot alter a puzzle already started. Entries for other dates are pruned. The last selected tier is remembered, and so is whether Nightmare is unlocked (`pipedoku:v1:nightmare`, kept by pruning).

### Shared links

- A link is `<origin><pathname>#<code>`, so the server never sees the code. `game/share.ts` defines the format: a versioned base64url encoding of the grid size (4 to 16), tile set, tier and date (a label only), the givens and, for a board link, the walls. The puzzle is stored explicitly, not as a seed, so links survive generator changes.
- A code is rejected only when it cannot be drawn. A shared puzzle has no stored `solution`.
- Opening a link shows the puzzle in shared mode, labelled with its origin. Progress is kept in one localStorage slot, `pipedoku:v1:shared`, and does not count toward tier checks. Clicking a tier, or an empty or invalid hash, returns to the daily puzzle.

## Interface

The only text is the title, the tier labels, the share menu's two item labels and the shared origin label. Each tile class has its own colour (empty and cross share violet), water is cyan and violations are red. Light and dark themes follow the system, with a remembered toggle. It must work on mobile (375 px wide and up, touch).

- **Layout:** the top bar sits above the board, or in a left column on landscape phones and wide laptop viewports. The hotbar is a row under the board (two rows of `ceil(slots / 2)` when there are more than ten slots, which only Nightmare's 16 are), or beside it in the side layout one column, or two when a single column would make the slots smaller than 40px or there are more than ten slots (`components/hotbarGeometry.ts`, decided in JS from the window height; the same file sets the gap and slot sizes as custom properties). Layout CSS is in `PlayArea` and `Stage`.
- **Top bar:** title, four tier buttons, or five once Nightmare is unlocked (a check shows when that tier's puzzle is solved), undo, redo, reset, share, theme. Reset needs a second tap within 3 s (the icon turns red) and returns the board to the givens.
- **Undo and redo:** one step per edit, per game, in memory only. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z or Ctrl+Y. A solved board is locked until reset.
- **Share link:** a menu with "Puzzle" (givens only) and "Current board" (givens and walls) that copies the link, or shows it in a field if the clipboard fails.
- **Walls:** the board is a set of walls, each shared by two cells (including across the wrap) and each undecided, pipe or no pipe. Clicking one of a cell's four triangular hit zones, or Shift+arrow, cycles that wall. `nextWall` in `engine/board.ts` skips a state no tile in the set allows; the hover preview shows the result.
- **Blueprint board:** unfinished cells are navy with pale pencil marks. A finished non-given cell turns to paper, so progress shows as the board filling in. Pencil lines are wobbled by `components/sketch.ts` using noise that depends only on board position, so neighbours and wrap copies match.
- **Finished tiles and givens:** a cell with four decided walls draws as a tile in its class colour. Givens and their walls are fixed. A faded strip around the grid shows the opposite edges.
- **Violations (red):** both copies of a finished tile duplicated in a row or column, and a finished tile not in the puzzle's set.
- **Tile menu:** right-click, ContextMenu key, Shift+F10 or long-press on an open cell opens a menu of every tile, in hotbar order. A tile is enabled when `tileFits` (`engine/fit.ts`) allows it: it agrees with the cell's decided and given walls (a finished cell uses `canPlaceOn`) and no other cell in its row or column is already finished as that tile. Neighbours the placement would finish are not considered. Others are faded. Choosing a tile places it as a hotbar drop does, in one undo step.
- **Hotbar:** one slot per allowed tile (digit keys place the first ten in DOM order, which is reading order, so in two rows 1 to 8 are the top row). Tiles stay in colour groups (one group per tile class, except that empty and cross form one group), and neighbouring slots connect (both have an arm across the gap, or neither) wherever that allows; some sets have broken neighbours because grouping comes first. `engine/hotbarOrder.ts` finds the order, so it depends on the layout and column count (row, two rows with the top row filled first, one column, or two columns filled row by row). The full 16-tile set is always the same, so its `row`, `column` and `two-columns` orders ship as constants (the search takes about 320 ms for two columns) and a test checks them against the search. Other sets are searched. The two-rows order is the two-columns order of tiles reflected across the main diagonal, then reflected back. Drag a slot onto a cell, or tap a slot and then a cell, or press a digit key on a focused cell, to set the cell's four walls and the neighbours' facing arms. Dragging a placed tile off the board clears its walls except fixed ones.
- **Placement rule:** `canPlaceOn` in `engine/board.ts` refuses a given cell, a wall fixed by a given that disagrees, and any change to a wall shared with a finished neighbour. The drop highlight turns red when it refuses.
- **Win:** when every cell is finished and there are no violations, water flows through the pipes, tiles bounce and the tier gets its check. Reduced-motion users get a fade instead.

## Code layout

- `src/engine/` is pure TypeScript with no Vue: tiles, rng, solver, grader, puzzle (the `Puzzle` type), generator, daily (versions, seed and local date), patterns, board (walls and the placement rule), validate, fit, hotbarOrder.
- `src/game/` holds game state, storage and share codes; `src/components/` the Vue UI.
- Shared components and theme tokens (`tokens.css`) are in `src/ui/`. The board's colours are in `src/components/board.css`.
- Tests: Vitest for the engine and components, Playwright for end-to-end. Playwright owns what needs a real browser (layout at real viewports, real pointer, touch and drag input, the clipboard, reload and persistence, the address bar, focus movement, hit-testing CSS); Vitest owns everything else.

## Build

`pnpm build` type-checks and builds to `dist/`. To serve the app under a sub-path, pass Vite's `--base=/<path>/` to the build; dev and preview serve from `/`.

`pnpm screenshot` plays a fixed day's puzzle part way and writes `screenshot.png`, the whole window. With `--card <path>` it also writes a 1200x800 image of a block of the board, with no title bar or hotbar.

## Development tools

Only the dev server (`pnpm dev`, mode `development`) has these. `main.ts` loads them behind that check, so a production build, and the e2e server (mode `e2e`), contain none of it.

- **Date bar** (`devDate.ts`): a small bar at the bottom left changes the day the app plays, through `?date=YYYY-MM-DD`. Each change reloads the page, because the session reads the date once.
- **Solution button** (`devSolution.ts`, `DevSolutionGrid.vue`): a toggle in the date bar. While on, a panel over the board draws the solution of the tier on screen with `TileArt`, givens in grey. It reads the saved game (`pipedoku:v1:<date>:<tier>`) and the pressed tier button, and writes nothing, so progress, the solved mark and the Nightmare unlock are untouched and the app has no code for it. It follows a tier change. A shared puzzle has no stored solution, so the button is disabled until a tier is chosen. Typing a digit with a cell focused still edits the hidden board.
- **Reset button** (`devReset.ts`): in the date bar. It removes the app's own localStorage keys (every key starting with `pipedoku:`: saved games, last tier, the shared slot, the Nightmare unlock; and the theme choice) and leaves any other key on the origin, then reloads with the URL unchanged, so a regenerated puzzle shows up and `?date=` and `?nightmare` still apply (`?nightmare` unlocks again on load). A blocked or failing storage does not stop the reload.
- `?nightmare` unlocks Nightmare (see Nightmare).
