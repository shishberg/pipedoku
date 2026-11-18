# Pipedoku design

Pipedoku is a daily browser puzzle, served at `https://shishberg.click/pipedoku/`.

## Rules

- The grid is N×N and toroidal: the right edge joins the left edge, and the top edge joins the bottom edge.
- Each cell holds one tile. A tile is a set of pipes going north, east, south and west, so it is a 4-bit value (16 possible tiles).
- Each puzzle allows a set of tiles. The set is closed under rotation: if a tile is allowed, all its rotations are allowed. The set has exactly N tiles.
- Every row and every column contains every tile of the set exactly once.
- Pipes join up with their neighbours. If a cell has an east pipe, the cell to its east has a west pipe, and the reverse. The same holds north/south. This includes pairs that wrap around the edges.
- Some cells are givens (fixed tiles). The solution is unique.

Tile classes by rotation: empty (1), cross (1), stub/dead-end (4), straight (2), L/elbow (4), T (4).

## Difficulty tiers

| Tier | Grid | Tile sets | Tiles per set | Grader rules | Min givens |
|---|---|---|---|---|---|
| Easy | 8×8 | one of 4, chosen per day from the seed: stub + L, stub + T, L + T, empty + cross + straight + L | 8 | edge, single, hidden | 14 |
| Medium | 9×9 | one of 4: empty + stub + L, empty + L + T, cross + stub + L, cross + L + T | 9 | edge, single, hidden, agree, subset | 0 |
| Hard | 10×10 | one of 4: straight + stub + L, straight + L + T, empty + cross + stub + L, empty + cross + L + T | 10 | edge, single, hidden, agree, subset, probe | 0 |

Every tile set has exactly as many tiles as the grid has columns. The generator draws the day's set from the seeded rng before it draws the solution, so a seed always gives the same set and puzzle. A brute-force survey (`bench/survey.ts`) chose the sizes and the sets:

- Every valid set on a grid smaller than 8×8 is degenerate: at most 80 solutions, at most 8 of 30 sampled solutions distinct up to translation, and 2-4 givens decide the grid. Some sets have no solution (4×4 empty+cross+straight, 7×7 cross+straight+stub, 7×7 empty+straight+T).
- 8×8 (solutions; distinct of 30 sampled solutions up to translation): stub+L 1344, 20/30; stub+T 3392, 23/30; L+T 1344, 19/30; empty+cross+straight+L 3264, 18/30. Greedy removal with the basic rules left 5/7/10 givens for stub+T and 5/7/8 for L+T (min/median/max). Excluded as degenerate: empty+cross+straight+stub and empty+cross+straight+T (32 solutions, 4/30).
- 9×9: empty+stub+L, empty+L+T, cross+stub+L and cross+L+T each have at least 5000 solutions and 27-30 of 30 distinct. For empty+L+T, greedy removal left 7/9/11 givens with basic rules and 4/5/7 with probe. Excluded: empty+stub+T and cross+stub+T (414 solutions, 14/30, and at most 5 solutions up to translation once translation-symmetric ones are rejected).
- 10×10: straight+stub+L, straight+L+T, empty+cross+stub+L and empty+cross+L+T each have at least 5000 solutions and 28-30 of 30 distinct. Excluded: straight+stub+T and empty+cross+stub+T. They have 2720 solutions and 25/30 and 27/30 distinct, but every solution sampled (60 of 60) was invariant under a toroidal translation, so the generator rejects all of them and never finishes.
- Generation time with probe on 10×10 is a median of about 225 ms and a p95 of about 500 ms (`pnpm --filter pipedoku bench`, 40 days). Easy and medium take under 15 ms.
- On a 375 px wide phone, a 10×10 board is 337 px wide, so a cell is about 33 px, and the ten hotbar slots in one row are 28 px wide. At 320 px wide the board is 282 px (cells about 28 px) and the slots are 23 px.

Run it with `pnpm --filter pipedoku survey <size> <class+class>`, for example `pnpm --filter pipedoku survey 8 L+T`.

Minimal-givens puzzles need deep guessing. The generator adds givens until a human-style logic grader solves the puzzle without guessing, and the tier sets which grader rules are allowed and the target number of givens.

## Daily puzzle

- One puzzle per tier per day. No archive, no "new puzzle" button.
- The seed is `pipedoku:v1:YYYY-MM-DD:<tier>`, using the browser's local date. Generation is deterministic for a seed (no `Math.random`, no time-based cutoffs).
- Generation runs in a Web Worker. If a tier's p95 generation time is over about 1 s, precompute that tier offline into JSON with the same generator and fetch it.
- The generator rejects solutions that map onto themselves under any toroidal translation (for example, every row being the previous row shifted one column) and draws again from the same rng. The solution picker is a shuffled depth-first search and is not uniform, and it favoured these repeated patterns.
- localStorage keeps the current puzzle (givens and tile set) and the walls per date and tier, so a generator change after a deploy cannot change today's puzzle. Entries for other dates are pruned. A stored puzzle is valid when its size matches its tier and its tiles equal any one of the tier's sets; otherwise it is discarded, so changing a tier's size or removing a set drops the saves that no longer fit. The last selected tier is remembered. If the tab stays open past midnight, the new day loads when the tab becomes visible again.

## Interface

Minimal text. The only text is the title "Pipedoku" and the tier labels. Everything else is self-explanatory through visuals. Friendly and blocky: chunky rounded squares, thick outlines, hard offset shadows, bright pipe colours. Light and dark themes: follow the system, with an icon toggle that is remembered. Must work well on mobile (375 px wide and up, touch input).

- **Layout:** the top bar sits above the board by default. It moves to a 20 rem column on the left, with the board and hotbar to its right, when the viewport is a landscape phone (landscape and at most 520 px tall), or is at least 900 px wide, at most 900 px tall and at least 3:2 (a laptop). Above 900 px tall the board is already near full size with the bar on top, and below 3:2 the board is wider than the room beside the bar. In the side layout the board (at most 640 px), the bar and the hotbar are top-aligned, and the group is centred when the viewport is wider than it. The bar is 13 to 20 rem wide (32% of the viewport width, clamped). Below 1000 px wide its title takes its own row above the buttons, because the title and four icon buttons do not fit on one line. The hotbar is two columns of slots, each at most 76 px and at least 40 px, or less where the viewport height cannot hold five rows of 40 px (the minimum never exceeds the largest slot the height allows). The board takes the width left after the hotbar's minimum width, so the slots never shrink below that minimum.
- **Top bar:** title, three tier buttons (each shows a check when today's puzzle in that tier is solved), undo icon, redo icon, theme toggle icon, reset icon. Reset needs a second tap within 3 s (the icon turns red after the first tap) and clears the board back to the givens. Undo and redo step back and forward through the board's edits (wall cycles, tile placements, cell clears and resets), one edit per step. When there is nothing to undo or redo the buttons look disabled but stay focusable (`aria-disabled`), and pressing them does nothing. Ctrl/Cmd+Z undoes, and Ctrl/Cmd+Shift+Z or Ctrl+Y redoes; shortcuts follow the typed letter on Latin layouts (so AZERTY works) and the physical key on other layouts. A new edit discards the redo steps. A reset is an edit, so it can be undone, unless the board is already at the givens. History belongs to one tier's game and is kept in memory only, so a reload clears it. Once the puzzle is solved the board is locked, so undo and redo are unavailable until the board is reset. Undoing a reset of a solved board shows it solved again (finished water, locked) without replaying the win animation or confetti. On narrow phones the icon buttons shrink (38 px, or 34 px below 360 px wide) so the title and four icons fit in one row.
- **Cells and walls:** the board is a set of walls. Each wall sits between two cells, and has three states: undecided (ghost), pipe, or no pipe. A cell's four arms are the four walls around it, so a wall is both cells' arm at once, including across the wrap. Each cell is split into four triangular hit zones, one per wall. Clicking a zone cycles that wall: ghost, pipe, no pipe, ghost. "No pipe" shows as a small flat cap at the cell edge. Hovering a wall draws a translucent band in the hover colour, with a faint ink outline so it shows over a yellow draft pipe, that follows the pipe a click would change: a pipe-width strip, flat at both ends, from one cell's centre across the shared edge to its neighbour's centre (across the wrap too, including the part in the faded strip). It shows over whatever is underneath, so the state stays readable. The triangles are the click targets and are not drawn. When all four walls of a cell are set, the cell renders as a finished tile: a curved elbow for L, a plain junction for T and for the cross, a straight, a stub that ends square in a sleeve cap, and a small ring in the middle for the empty tile (inspired by but not copying any game's art). The sleeve cap is a rounded rectangle wider than the pipe, across the pipe's end, in the pipe's own colour with an ink outline and a thin highlight on its top or left edge. Pipes have no collars where they meet the cell edge, so a pipe runs unbroken across the boundary into the next cell. Each arm and its highlight run slightly past the cell edge, and the layers of a pipe (outline, body, highlight, water) overshoot by growing amounts, so adjacent cells overlap and no hairline shows between them. A cell draws its grid line inside its own box, so a neighbour's line never crosses a pipe,. Violation frames are drawn in a layer above all cells, so a neighbour's pipe overshoot never cuts into one. Highlights are an opaque lighter tint of the pipe colour, always on the left of a vertical arm and the top of a horizontal arm (light from the top left), and run the whole length of an arm, through junctions and elbows, so they line up across cells. In a cell that is not finished, the arms set so far are drawn in the draft colour: a lone arm stops flat at the cell centre, and two or more arms meet in a square middle. Shift+arrow cycles the wall in that direction on the focused cell.
- **Givens:** a given cell is fixed. Its four walls are fixed too, so a wall between a given and an open cell cannot be clicked, has no hover and shows the default cursor. A given keeps its tile class colour, so the colour cues stay the same. Its pipes look the same as a free tile's. It sits on an embossed plate: the given background colour, an ink border and four corner bolts. Pipes cross the plate border without a break. Water in the win animation flows through givens like any other tile.
- **Wrap strip:** a faded border around the grid shows the adjacent edge of the opposite side, so the wraparound is visible without text.
- **Violations (red):** both copies of a finished tile duplicated in a row or column; a finished tile not in the puzzle's set. Neighbouring cells cannot disagree, because they share their walls.
- **Hotbar:** under the grid (or right of it in the side layout), one slot per allowed tile, drawn as a small finished tile. It shows which tiles exist in this puzzle. Drag a slot onto a cell to set all four of its walls to that tile (pointer events, so touch works). This also sets the facing arm of each of the four neighbours. A drop is disallowed when the cell is a given, or when one of its walls is fixed by a given and the tile disagrees. While the pointer is over such a cell, the drop highlight turns red, and releasing does nothing. Tap a slot, then tap a cell, does the same and follows the same rule. Dragging a placed tile off the board sets its walls back to undecided, except fixed walls. This also clears the facing arms of its neighbours. Not a copy of any game's hotbar.
- **Win:** when every cell is finished and there are no violations: water flows outward through the connected pipes, tiles bounce, and the tier button gets its check. The water runs to the cell edge and is continuous across cells, with no hub at T and cross tiles. In a stub it ends flat just short of the sleeve cap. Each tile draws all its wide wet strokes first and then all its narrow white cores, so a core is never painted over at a junction, and both are opaque, so overlaps do not double up. Reduced-motion users get a simple version: each tile's water fades in as one.

## Code layout

- pnpm workspace at the repo root.
- `packages/ui`: shared Vue components and theme tokens for future puzzles and toys (shell, button bar, theme toggle, hotbar, reset button, win effect).
- `apps/pipedoku`: Vue 3 + Vite + TypeScript app. `src/engine/` is pure TypeScript with no Vue: `tiles`, `rng`, `solver`, `grader`, `generator`, `board` (walls, fixed walls, placement rule), `validate`.
- Tests: Vitest for the engine and components, Playwright for end-to-end.

## Hosting

The CloudFront router maps `shishberg.click` to the `www/` prefix in the bucket, so `/pipedoku/` is served from `s3://<bucket>/www/pipedoku/`. The repo is the only source of truth for the bucket, and `deploy.sh` syncs with `--delete`. So `deploy.sh` builds the workspace and copies each `apps/<name>/dist` into `www/public/<name>/` after Hugo builds `www`, before the sync. Vite's `base` is `/pipedoku/`.

The `www` home page gets a card linking to Pipedoku with an image, generated by a Playwright script from a fixed seed so it can be regenerated (`pnpm --filter pipedoku screenshot`). The image is 1200x800 and shows only the game board, partly filled: a 6x4 block of whole cells from the middle of the medium board, with no title bar and no hotbar.
