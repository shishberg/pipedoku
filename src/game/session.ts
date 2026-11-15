import { computed, shallowReactive, shallowRef } from 'vue';
import { localDateString } from '../engine/generator';
import type { TierId } from '../engine/tiers';
import { createGame, type Game } from './game';
import type { PuzzleLoader } from './loader';

export interface Session {
  readonly tier: TierId;
  /** The selected tier's game, or null while it loads or after it failed. */
  readonly current: Game | null;
  readonly failed: boolean;
  select(tier: TierId): void;
  /** Re-checks the date: if the day changed, drops the old day's games and loads the selected tier afresh. */
  refresh(): void;
}

/**
 * Holds each tier's game for one day, so switching tiers keeps in-progress boards.
 * Concurrent loads of the same tier are deduped by the loader.
 */
export function createSession(
  loader: PuzzleLoader,
  today: () => string = () => localDateString(new Date()),
  initial: TierId = 'easy',
): Session {
  const tier = shallowRef<TierId>(initial);
  const games = shallowReactive(new Map<TierId, Game>());
  const failures = shallowReactive(new Set<TierId>());
  let day = today();

  const current = computed(() => games.get(tier.value) ?? null);
  const failed = computed(() => failures.has(tier.value));

  function select(next: TierId): void {
    tier.value = next;
    const date = today();
    if (date !== day) {
      day = date;
      games.clear();
      failures.clear();
    }
    failures.delete(next);
    if (games.has(next)) return;
    loader.load(next, date).then(
      (puzzle) => {
        if (day === date && !games.has(next)) games.set(next, createGame(puzzle));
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
    select,
    refresh() {
      if (today() !== day) select(tier.value);
    },
  };
}
