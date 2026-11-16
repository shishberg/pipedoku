# Pipedoku design

Pipedoku is a daily browser puzzle, served at `https://shishberg.click/pipedoku/`.

## Rules

- The grid is N×N and toroidal: the right edge joins the left edge, and the top edge joins the bottom edge.
- Each cell holds one tile. A tile is a set of pipes going north, east, south and west, so it is a 4-bit value (16 possible tiles).
- Each puzzle allows a set of tiles. The set is closed under rotation: if a tile is allowed, all its rotations are allowed.
- No tile appears twice in a row or twice in a column. When the set has exactly N tiles, every row and column contains every tile once.
- Pipes join up with their neighbours. If a cell has an east pipe, the cell to its east has a west pipe, and the reverse. The same holds north/south. This includes pairs that wrap around the edges.
- Some cells are givens (fixed tiles). The solution is unique.

Tile classes by rotation: empty (1), cross (1), stub/dead-end (4), straight (2), L/elbow (4), T (4).

## Difficulty tiers

| Tier | Grid | Tile set | Tiles |
|---|---|---|---|
| Easy | 6×6 | stub + T | 8 |
| Medium | 6×6 | L + T | 8 |
| Hard | 8×8 | L + T | 8 |
| Expert | 9×9 | empty + L + T | 9 |

These come from a brute-force survey. Smaller grids and smaller tile sets are degenerate: their solutions are a handful of patterns and their translations, so two givens decide the grid. 7×7 has no solutions with any 8-tile set. Survey numbers (Python prototype, solution counts capped):

| Grid | Set | Solutions | Locally-minimal givens for uniqueness |
|---|---|---|---|
| 6×6 | stub+T | 576 | 3–4 |
| 6×6 | L+T | ≥5000 | 4–6 |
| 8×8 | L+T | ≥300 | 3–4 |
| 9×9 | empty+L+T | ≥300 | 4 |

Minimal-givens puzzles need deep guessing. The generator adds givens until a human-style logic grader solves the puzzle without guessing, and the tier sets which grader rules are allowed and the target number of givens.

## Daily puzzle

- One puzzle per tier per day. No archive, no "new puzzle" button.
- The seed is `pipedoku:v1:YYYY-MM-DD:<tier>`, using the browser's local date. Generation is deterministic for a seed (no `Math.random`, no time-based cutoffs).
- Generation runs in a Web Worker. If a tier's p95 generation time is over about 1 s, precompute that tier offline into JSON with the same generator and fetch it.
- localStorage keeps the current puzzle (givens and tile set) and the walls per date and tier, so a generator change after a deploy cannot change today's puzzle. Entries for other dates are pruned. The last selected tier is remembered. If the tab stays open past midnight, the new day loads when the tab becomes visible again.

## Interface

Minimal text. The only text is the title "Pipedoku" and the tier labels. Everything else is self-explanatory through visuals. Friendly and blocky: chunky rounded squares, thick outlines, hard offset shadows, bright pipe colours. Light and dark themes: follow the system, with an icon toggle that is remembered. Must work well on mobile (375 px wide and up, touch input).

- **Top bar:** title, four tier buttons (each shows a check when today's puzzle in that tier is solved), theme toggle icon, reset icon. Reset needs a second tap within 3 s (the icon turns red after the first tap) and clears the board back to the givens.
- **Cells and walls:** the board is a set of walls. Each wall sits between two cells, and has three states: undecided (ghost), pipe, or no pipe. A cell's four arms are the four walls around it, so a wall is both cells' arm at once, including across the wrap. Each cell is split into four triangular hit zones, one per wall. Clicking a zone cycles that wall: ghost, pipe, no pipe, ghost. "No pipe" shows as a small flat cap at the cell edge. Hovering a wall lights both of its triangles, one in each cell. When all four walls of a cell are set, the cell renders as a finished tile: curved elbow for L, a junction collar for T, a cross, a straight, a rounded end cap for a stub, and a small circle in the middle for the empty tile (pipe-opening look, inspired by but not copying any game's art). Shift+arrow cycles the wall in that direction on the focused cell.
- **Givens:** a given cell is fixed. Its four walls are fixed too, so a wall between a given and an open cell cannot be clicked, has no hover and shows the default cursor. A given looks like solid metal: steel-coloured pipes with a light highlight stripe, a bolted flange where each pipe meets the cell edge, a plate background with four corner bolts, and a bolted round cap plate for an empty given. Water in the win animation flows through givens like any other tile.
- **Wrap strip:** a faded border around the grid shows the adjacent edge of the opposite side, so the wraparound is visible without text.
- **Violations (red):** both copies of a finished tile duplicated in a row or column; a finished tile not in the puzzle's set. Neighbouring cells cannot disagree, because they share their walls.
- **Hotbar:** under the grid, one slot per allowed tile, drawn as a small finished tile. It shows which tiles exist in this puzzle. Drag a slot onto a cell to set all four of its walls to that tile (pointer events, so touch works). This also sets the facing arm of each of the four neighbours. A drop is disallowed when the cell is a given, or when one of its walls is fixed by a given and the tile disagrees. While the pointer is over such a cell, the drop highlight turns red, and releasing does nothing. Tap a slot, then tap a cell, does the same and follows the same rule. Dragging a placed tile off the board sets its walls back to undecided, except fixed walls. This also clears the facing arms of its neighbours. Not a copy of any game's hotbar.
- **Win:** when every cell is finished and there are no violations: water flows outward through the connected pipes, tiles bounce, and the tier button gets its check. Reduced-motion users get a simple version.

## Code layout

- pnpm workspace at the repo root.
- `packages/ui`: shared Vue components and theme tokens for future puzzles and toys (shell, button bar, theme toggle, hotbar, reset button, win effect).
- `apps/pipedoku`: Vue 3 + Vite + TypeScript app. `src/engine/` is pure TypeScript with no Vue: `tiles`, `rng`, `solver`, `grader`, `generator`, `board` (walls, fixed walls, placement rule), `validate`.
- Tests: Vitest for the engine and components, Playwright for end-to-end.

## Hosting

The CloudFront router maps `shishberg.click` to the `www/` prefix in the bucket, so `/pipedoku/` is served from `s3://<bucket>/www/pipedoku/`. The repo is the only source of truth for the bucket, and `deploy.sh` syncs with `--delete`. So `deploy.sh` builds the workspace and copies each `apps/<name>/dist` into `www/public/<name>/` after Hugo builds `www`, before the sync. Vite's `base` is `/pipedoku/`.

The `www` home page gets a card linking to Pipedoku with a screenshot, generated by a Playwright script from a fixed seed so it can be regenerated.
