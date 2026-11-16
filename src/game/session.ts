import { computed, shallowReactive, shallowRef } from 'vue';
import { localDateString, type Puzzle } from '../engine/generator';
import { TIER_IDS, type TierId } from '../engine/tiers';
import type { Walls } from '../engine/board';
import { createGame, type Game } from './game';
import { browserStore, type Store } from './storage';
import type { PuzzleLoader } from './loader';

export interface Session {
  readonly tier: TierId;
  /** The selected tier's game, or null while it loads or after it failed. */
  readonly current: Game | null;
  readonly failed: boolean;
  /** Tiers whose puzzle has been solved today. */
  readonly solvedTiers: readonly TierId[];
  select(tier: TierId): void;
  /** Re-checks the date: if the day changed, drops the old day's games and loads the selected tier afresh. */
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
  let day = today();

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
  restore(day);

  const current = computed(() => games.get(tier.value) ?? null);
  const failed = computed(() => failures.has(tier.value));
  const solvedTiers = computed(() => TIER_IDS.filter((t) => games.get(t)?.solved));

  function select(next: TierId): void {
    tier.value = next;
    store.setLastTier(next);
    const date = today();
    if (date !== day) {
      day = date;
      games.clear();
      failures.clear();
      restore(date);
    }
    failures.delete(next);
    if (games.has(next)) return;
    loader.load(next, date).then(
      (puzzle) => {
        if (day === date && !games.has(next)) adopt(next, date, puzzle);
      },
      (e: unknown) => {
        if (day !== date) return;
        failures.add(next);
        console.error(e);
      },
    );
  }

  return {
    get tier() {
      return tier.value;
    },
    get current() {
      return current.value;
    },
    get failed() {
      return failed.value;
    },
    get solvedTiers() {
      return solvedTiers.value;
    },
    select,
    refresh() {
      if (today() !== day) select(tier.value);
    },
  };
}
