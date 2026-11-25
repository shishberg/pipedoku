import { computed, shallowReactive, shallowRef } from 'vue';
import { localDateString, type Puzzle } from '../engine/generator';
import { TIER_IDS, type TierId } from '../engine/tiers';
import type { Walls } from '../engine/board';
import { createGame, type Game } from './game';
import { browserStore, type Store } from './storage';
import type { PuzzleLoader } from './loader';
import { decodeShare, encodeShare, type ShareOrigin } from './share';

export interface Session {
  readonly tier: TierId;
  /** The game on screen: the shared game in shared mode, otherwise the selected tier's game, or null while it loads or after it failed. */
  readonly current: Game | null;
  /** Set while a puzzle opened from a share link is on screen. `code` is the share code of its starting puzzle. */
  readonly shared: { readonly origin: ShareOrigin; readonly code: string } | null;
  /** Where the current puzzle comes from: the shared link's origin, or the selected tier and today's date. */
  readonly origin: ShareOrigin;
  /** Changes whenever the screen shows a different game, including a newly opened link to the same puzzle. */
  readonly viewKey: string;
  readonly failed: boolean;
  /** Tiers whose puzzle has been solved today. */
  readonly solvedTiers: readonly TierId[];
  /** Shows the daily game of `tier` and leaves shared mode. */
  select(tier: TierId): void;
  /** Opens a puzzle from a share code in shared mode. Returns false, and changes nothing, when the code does not decode. */
  openShared(code: string): boolean;
  /** Re-checks the date: if the day changed, drops the old day's games and loads the selected tier afresh. Shared mode stays. */
  refresh(): void;
}

/**
 * Holds each tier's game for one day, so switching tiers keeps in-progress boards.
 * Games saved in the store for today are restored without asking the loader. The loader dedupes concurrent loads of a tier.
 */
export function createSession(
  loader: PuzzleLoader,
  today: () => string = () => localDateString(new Date()),
  store: Store = browserStore(),
): Session {
  const tier = shallowRef<TierId>(store.lastTier() ?? 'easy');
  const games = shallowReactive(new Map<TierId, Game>());
  const failures = shallowReactive(new Set<TierId>());
  const day = shallowRef(today());
  const shared = shallowRef<{ game: Game; origin: ShareOrigin; code: string; id: number } | null>(null);
  let sharedCount = 0;

  function adopt(t: TierId, date: string, puzzle: Puzzle, board?: Walls, solved?: boolean): void {
    const game = createGame(puzzle, {
      board,
      solved,
      onChange: (state) => store.save(date, t, { puzzle, walls: state.board, solved: state.solved }),
    });
    games.set(t, game);
    if (board === undefined) store.save(date, t, { puzzle, walls: game.board, solved: game.solved });
  }

  /** Restores every tier saved for `date`, so the solved marks show before those tiers are opened. */
  function restore(date: string): void {
    store.prune(date);
    for (const t of TIER_IDS) {
      const saved = store.load(date, t);
      if (saved !== null) adopt(t, date, saved.puzzle, saved.walls, saved.solved);
    }
  }
  restore(day.value);

  const current = computed(() => (shared.value ? shared.value.game : (games.get(tier.value) ?? null)));
  const failed = computed(() => failures.has(tier.value));
  const solvedTiers = computed(() => TIER_IDS.filter((t) => games.get(t)?.solved));

  /** Drops the games of the old day and restores any saved for `date`. The shared slot is not a daily game and stays. */
  function rollover(date: string): void {
    day.value = date;
    games.clear();
    failures.clear();
    restore(date);
  }

  function select(next: TierId): void {
    shared.value = null;
    tier.value = next;
    store.setLastTier(next);
    const date = today();
    if (date !== day.value) rollover(date);
    failures.delete(next);
    if (games.has(next)) return;
    loader.load(next, date).then(
      (puzzle) => {
        if (day.value === date && !games.has(next)) adopt(next, date, puzzle);
      },
      (e: unknown) => {
        if (day.value !== date) return;
        failures.add(next);
        console.error(e);
      },
    );
  }

  /** A start link with the same puzzle and origin as the saved slot resumes that progress. A link with walls replaces it with those walls. Another puzzle replaces the slot. */
  function openShared(code: string): boolean {
    const link = decodeShare(code);
    if (link === null) return false;
    const { puzzle, origin } = link;
    const startCode = encodeShare({ puzzle, origin });
    const saved = store.loadSharedFor(startCode, puzzle);
    const game = createGame(puzzle, {
      board: link.walls ?? saved?.walls,
      // A link's board is judged by the game itself. Only a resumed slot keeps its solved flag.
      solved: link.walls === null ? (saved?.solved ?? false) : false,
      onChange: (state) => store.saveShared({ puzzle, origin, walls: state.board, solved: state.solved }),
    });
    store.saveShared({ puzzle, origin, walls: game.board, solved: game.solved });
    shared.value = { game, origin, code: startCode, id: ++sharedCount };
    return true;
  }

  return {
    get tier() {
      return tier.value;
    },
    get current() {
      return current.value;
    },
    get shared() {
      return shared.value ? { origin: shared.value.origin, code: shared.value.code } : null;
    },
    get origin() {
      return shared.value ? shared.value.origin : { tier: tier.value, date: day.value };
    },
    get viewKey() {
      return shared.value ? `shared:${shared.value.id}` : tier.value;
    },
    get failed() {
      return failed.value;
    },
    get solvedTiers() {
      return solvedTiers.value;
    },
    select,
    openShared,
    refresh() {
      const date = today();
      if (date === day.value) return;
      if (shared.value) rollover(date);
      else select(tier.value);
    },
  };
}
