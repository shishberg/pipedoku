# Pipedoku

A daily pipe puzzle for the browser. Play it at <https://shishberg.click/pipedoku/>.

<img src="screenshot.png" alt="A Medium Pipedoku puzzle, partly solved" width="600">

## Rules

- The board is a square grid that wraps around: the right edge joins the left edge, and the top edge joins the bottom.
- Each puzzle has a set of tiles, shown in the bar under the board. Every row and every column holds each tile exactly once.
- Pipes must join up. If a cell has a pipe on its east side, the cell to its east has one on its west side, and the same for north and south, including across the wrapped edges.
- Some cells are given. Each puzzle has one solution, which you can reach without guessing.

There is a new puzzle each day in four tiers: Easy and Medium (8×8), Hard (9×9) and Expert (10×10).

## Playing

- Drag a tile from the bar onto a cell, or tap a tile and then tap cells.
- Click near a cell's edge to cycle the wall there: undecided, pipe, no pipe.
- Right-click a cell (or long-press on touch) for a menu of the tiles that fit there.
- Keyboard: Tab into the board, arrows move, Shift+arrow cycles a wall, 1–9 and 0 place a tile from the bar, Backspace clears a cell, Ctrl/Cmd+Z undoes and Ctrl/Cmd+Shift+Z redoes.
- The link button copies a link to the puzzle or to your current board.

## Development

Pipedoku is a Vue 3, Vite and TypeScript app. It is developed inside a larger pnpm workspace and uses a shared UI package from it (`@shishberg/ui`), so it does not build on its own from this repo.

    pnpm --filter pipedoku dev         # dev server
    pnpm --filter pipedoku test        # unit and component tests (Vitest)
    pnpm --filter pipedoku test:e2e    # end-to-end tests (Playwright)
    pnpm --filter pipedoku build       # type-check, then build to dist/
    pnpm --filter pipedoku screenshot  # regenerate screenshot.png and the home-page card image

[DESIGN.md](DESIGN.md) describes the rules, the puzzle generator, the difficulty tiers and the interface in detail.

## License

MIT. See [LICENSE](LICENSE).
