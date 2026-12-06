import { createApp, h, shallowRef } from 'vue';
import DevSolutionGrid from './DevSolutionGrid.vue';
import type { DailyPuzzle } from './engine/puzzle';
import { TIER_IDS, type TierId } from './engine/tiers';
import type { Store } from './game/storage';

/** The tier whose button is pressed, which is none while a shared puzzle is on screen. */
export function selectedTier(root: ParentNode): TierId | null {
  const value = root.querySelector<HTMLElement>('[data-value][aria-pressed="true"]')?.dataset.value;
  return TIER_IDS.find((t) => t === value) ?? null;
}

interface Options {
  /** The app's element: where the tier buttons and the board are. */
  root: ParentNode;
  /** Where the button goes. */
  bar: HTMLElement;
  date: () => string;
  store: Store;
}

/**
 * Development only: adds a Solution toggle to `bar`. While it is on, a panel over the board shows the solution of the
 * puzzle on screen. The panel is separate from the app: it reads the saved game, writes nothing, and the game never knows.
 * A shared puzzle has no stored solution, so the toggle stays off for it. Returns a function that removes everything.
 */
export function installSolutionToggle({ root, bar, date, store }: Options): () => void {
  let on = false;
  let resizeObserver: ResizeObserver | undefined;
  let followed: Element | null = null;
  const found = new Map<string, DailyPuzzle>();
  const shown = shallowRef<DailyPuzzle | null>(null);

  /** The saved puzzle of the tier on screen, once its game is saved and has a solution. */
  function solved(): DailyPuzzle | null {
    const tier = selectedTier(root);
    if (tier === null) return null;
    const key = `${date()}:${tier}`;
    let puzzle = found.get(key);
    if (puzzle === undefined) {
      const saved = store.load(date(), tier)?.puzzle;
      if (saved?.solution === undefined) return null;
      puzzle = { ...saved, solution: saved.solution };
      found.set(key, puzzle);
    }
    return puzzle;
  }

  const button = document.createElement('button');
  button.textContent = 'Solution';
  button.title = 'Show or hide the solution of this puzzle';
  button.onclick = () => {
    on = !on;
    sync();
  };

  const panel = document.createElement('div');
  panel.dataset.devSolution = '';
  panel.style.cssText =
    'position:fixed;z-index:4;box-sizing:border-box;overflow:hidden;line-height:0;display:none;' +
    'background:var(--strip-bg);border:var(--border-width) solid var(--ink);border-radius:var(--radius-l)';
  const view = createApp({ render: () => (shown.value ? h(DevSolutionGrid, { puzzle: shown.value }) : null) });

  /** Stops following the board. */
  function unfollow(): void {
    resizeObserver?.disconnect();
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    followed = null;
  }

  /** Follows the board's size, and the window's size and scroll, which move it. A tier change replaces the board. */
  function follow(board: Element): void {
    if (followed === board) return;
    unfollow();
    followed = board;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver ??= new ResizeObserver(place);
      resizeObserver.observe(board);
    }
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
  }

  function place(): void {
    if (followed === null) return;
    const r = followed.getBoundingClientRect();
    Object.assign(panel.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  }

  function sync(): void {
    const puzzle = solved();
    const board = root.querySelector('[data-board]');
    const visible = on && puzzle !== null && board !== null;
    button.disabled = !on && puzzle === null;
    button.setAttribute('aria-pressed', String(on));
    button.style.outline = on ? '2px solid #fc0' : '';
    panel.style.display = visible ? 'block' : 'none';
    if (!visible) {
      unfollow();
      return;
    }
    shown.value = puzzle;
    follow(board);
    place();
  }

  const observer = new MutationObserver(sync);
  observer.observe(root as Node, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  bar.append(button);
  document.body.append(panel);
  view.mount(panel);
  sync();

  return () => {
    unfollow();
    observer.disconnect();
    view.unmount();
    panel.remove();
    button.remove();
  };
}
