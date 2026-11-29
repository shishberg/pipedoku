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

The subset rule (k cells whose candidates add up to only k tiles, or k tiles that fit in only k cells) first appears in Expert. The probe rule (assume a tile, apply the basic rules, rule it out on contradiction) is not used by any tier, but stays in the grader.

The generator draws the day's tile set from the seeded rng, then the solution. It then goes through the cells once in random order and removes each given if the grader, using only the tier's rules, still solves the puzzle without guessing. It stops at the tier's `minGivens`.

`pnpm bench` times generation, `difficulty` measures grader stalls, and `survey <size> <class+class>` counts solutions for a tile set (for example `pnpm survey 8 L+T`).

## Daily puzzle

- One puzzle per tier per day, with no archive. A shared link is the exception.
- The seed is `pipedoku:v1:YYYY-MM-DD:<tier>`, using the browser's local date. Generation is deterministic (no `Math.random`, no time-based cutoffs) and runs in a Web Worker.
- The generator rejects solutions that map onto themselves under a toroidal translation, and draws again.
- localStorage keeps the current puzzle (givens, solution, tile set) and the walls per date and tier, so a generator change cannot alter today's puzzle. Entries for other dates are pruned. The last selected tier is remembered.

### Shared links

- A link is `<origin><pathname>#<code>`, so the server never sees the code. `game/share.ts` defines the format: a versioned base64url encoding of the grid size, tile set, tier and date (a label only), the givens and, for a board link, the walls. The puzzle is stored explicitly, not as a seed, so links survive generator changes.
- A code is rejected only when it cannot be drawn. A shared puzzle has no stored `solution`.
- Opening a link shows the puzzle in shared mode, labelled with its origin. Progress is kept in one localStorage slot, `pipedoku:v1:shared`, and does not count toward tier checks. Clicking a tier, or an empty or invalid hash, returns to the daily puzzle.

## Interface

The only text is the title, the tier labels, the share menu's two item labels and the shared origin label. Each tile class has its own colour (empty and cross share violet), water is cyan and violations are red. Light and dark themes follow the system, with a remembered toggle. It must work on mobile (375 px wide and up, touch).

- **Layout:** the top bar sits above the board, or in a left column on landscape phones and wide laptop viewports. The hotbar is a row under the board, or beside it in the side layout one column, or two when a single column would make the slots smaller than 40px (`components/hotbarColumns.ts`, decided in JS from the window height). Layout CSS is in `PlayArea` and `Stage`.
- **Top bar:** title, four tier buttons (a check shows when that tier's puzzle is solved), undo, redo, reset, share, theme. Reset needs a second tap within 3 s (the icon turns red) and returns the board to the givens.
- **Undo and redo:** one step per edit, per game, in memory only. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z or Ctrl+Y. A solved board is locked until reset.
- **Share link:** a menu with "Puzzle" (givens only) and "Current board" (givens and walls) that copies the link, or shows it in a field if the clipboard fails.
- **Walls:** the board is a set of walls, each shared by two cells (including across the wrap) and each undecided, pipe or no pipe. Clicking one of a cell's four triangular hit zones, or Shift+arrow, cycles that wall. `nextWall` in `engine/board.ts` skips a state no tile in the set allows; the hover preview shows the result.
- **Blueprint board:** unfinished cells are navy with pale pencil marks. A finished non-given cell turns to paper, so progress shows as the board filling in. Pencil lines are wobbled by `components/sketch.ts` using noise that depends only on board position, so neighbours and wrap copies match.
- **Finished tiles and givens:** a cell with four decided walls draws as a tile in its class colour. Givens and their walls are fixed. A faded strip around the grid shows the opposite edges.
- **Violations (red):** both copies of a finished tile duplicated in a row or column, and a finished tile not in the puzzle's set.
- **Tile menu:** right-click, ContextMenu key, Shift+F10 or long-press on an open cell opens a menu of every tile, in hotbar order. A tile is enabled when `tileFits` (`engine/fit.ts`) allows it: it agrees with the cell's decided and given walls (a finished cell uses `canPlaceOn`) and creates no violation involving the cell. Others are faded. Choosing a tile places it as a hotbar drop does, in one undo step.
- **Hotbar:** one slot per allowed tile. Neighbouring slots connect (both have an arm across the gap, or neither), and `engine/hotbarOrder.ts` finds the order, so it depends on the layout and column count (row, one column, or two columns filled row by row). Drag a slot onto a cell, or tap a slot and then a cell, or press a digit key on a focused cell, to set the cell's four walls and the neighbours' facing arms. Dragging a placed tile off the board clears its walls except fixed ones.
- **Placement rule:** `canPlaceOn` in `engine/board.ts` refuses a given cell, a wall fixed by a given that disagrees, and any change to a wall shared with a finished neighbour. The drop highlight turns red when it refuses.
- **Win:** when every cell is finished and there are no violations, water flows through the pipes, tiles bounce and the tier gets its check. Reduced-motion users get a fade instead.

## Code layout

- `src/engine/` is pure TypeScript with no Vue: tiles, rng, solver, grader, generator, board (walls and the placement rule), validate, fit, hotbarOrder.
- `src/game/` holds game state, storage and share codes; `src/components/` the Vue UI.
- Shared components and theme tokens are in `src/ui/`.
- Tests: Vitest for the engine and components, Playwright for end-to-end.

## Build

`pnpm build` type-checks and builds to `dist/`. To serve the app under a sub-path, pass Vite's `--base=/<path>/` to the build; dev and preview serve from `/`.

`pnpm screenshot` plays a fixed day's puzzle part way and writes `screenshot.png`, the whole window. With `--card <path>` it also writes a 1200x800 image of a block of the board, with no title bar or hotbar.
