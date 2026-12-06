<script setup lang="ts">
import { AppShell, ConfirmIconButton, IconButton, SegmentedButtons, ThemeToggle } from './ui/index.ts';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import BoardFrame from './components/BoardFrame.vue';
import PlayArea from './components/PlayArea.vue';
import ShareMenu, { type ShareKind } from './components/ShareMenu.vue';
import Stage from './components/Stage.vue';
import type { TierId } from './engine/tiers';
import { createWorkerLoader, type PuzzleLoader } from './game/loader';
import { createSession } from './game/session';
import { codeFromHash, encodeShare, formatShareDate, shareUrl } from './game/share';
import type { Store } from './game/storage';

const props = defineProps<{ loader?: PuzzleLoader; today?: () => string; store?: Store; onNewDay?: () => void }>();

const LABELS: Record<TierId, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
  nightmare: 'Nightmare',
};

const session = createSession(props.loader ?? createWorkerLoader(), props.today, props.store, props.onNewDay);
session.select(session.tier);

/** The address holds the start code of a shared puzzle, so a reload resumes the saved progress instead of reapplying a link's walls. */
const setAddress = (hash: string): void => window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${hash}`);
/** Opens the address's link, or returns from a shared puzzle to the daily one when the address has none or an invalid one (Back, or a bad paste). */
function followAddress(): void {
  const raw = codeFromHash(window.location.hash);
  const code = raw === '' ? null : session.openShared(raw);
  if (code === null && session.view.kind === 'shared') session.select(session.tier);
  setAddress(code === null ? '' : `#${code}`);
}
followAddress();

const buildLink = (kind: ShareKind): string => {
  const { game, origin } = session.view;
  const code = encodeShare({ puzzle: game!.puzzle, walls: kind === 'current' ? game!.board : null, origin });
  return shareUrl(code, window.location);
};
const sharedLabel = computed(() => {
  const { kind, origin } = session.view;
  return kind === 'shared' ? `Shared · ${LABELS[origin.tier]} · ${formatShareDate(origin.date)}` : null;
});
const failed = computed(() => session.view.kind === 'daily' && session.view.failed);

/** Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z and Ctrl+Y redo. Shift+arrow, the board's own key, is untouched. */
const onKey = (e: KeyboardEvent): void => {
  const game = session.view.game;
  if (!game || e.altKey || !(e.ctrlKey || e.metaKey)) return;
  // The typed letter wins on Latin layouts (AZERTY's Z is not on KeyZ); other layouts fall back to the physical key.
  const latin = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : null;
  const is = (code: string, letter: string): boolean => (latin !== null ? latin === letter : e.code === code);
  const z = is('KeyZ', 'z');
  const y = is('KeyY', 'y');
  const redo = (z && e.shiftKey) || (y && e.ctrlKey && !e.shiftKey);
  const undo = z && !e.shiftKey;
  if (undo && game.canUndo) game.undo();
  else if (redo && game.canRedo) game.redo();
  else return;
  e.preventDefault();
};

const onVisible = (): void => {
  if (document.visibilityState === 'visible') session.refresh();
};
onMounted(() => {
  document.addEventListener('visibilitychange', onVisible);
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', followAddress);
});
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisible);
  document.removeEventListener('keydown', onKey);
  window.removeEventListener('hashchange', followAddress);
});

/** The tier whose win is playing on screen: its check mark waits for the celebration. */
const celebrating = ref<TierId | null>(null);
const checked = computed(() => session.solvedTiers.filter((t) => t !== celebrating.value));
watch(
  () => session.view.key,
  () => (celebrating.value = null),
);
/**
 * Nightmare is in `session.tiers` the moment the winning Expert puzzle is solved, but its button waits for the celebration, like that tier's check.
 * Once shown it stays, so a later Expert win does not hide it.
 */
const nightmareShown = ref(session.tiers.includes('nightmare'));
watch([() => session.tiers.includes('nightmare'), celebrating], ([unlocked, playing]) => {
  if (unlocked && playing === null) nightmareShown.value = true;
});
const tiers = computed(() => session.tiers.filter((t) => t !== 'nightmare' || nightmareShown.value).map((id) => ({ value: id, label: LABELS[id] })));
const onSolved = (): void => {
  const { kind, key } = session.view;
  celebrating.value = kind === 'daily' ? key : null;
};

/** No tier is selected while a shared puzzle is on screen. Any tier button returns to that tier's daily puzzle. */
const tier = computed<TierId | null>({
  get: () => (session.view.kind === 'shared' ? null : session.tier),
  set: (t) => {
    if (t === null) return;
    if (session.view.kind === 'shared') setAddress('');
    session.select(t);
  },
});
</script>

<template>
  <AppShell class="pipedoku" :class="{ 'five-tiers': tiers.length > 4 }" title="Pipedoku">
    <template #actions>
      <IconButton label="Undo" data-undo :aria-disabled="session.view.game?.canUndo ? undefined : 'true'" @click="session.view.game?.undo()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </svg>
      </IconButton>
      <IconButton label="Redo" data-redo :aria-disabled="session.view.game?.canRedo ? undefined : 'true'" @click="session.view.game?.redo()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m15 14 5-5-5-5" />
          <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
        </svg>
      </IconButton>
      <ConfirmIconButton :key="session.view.key" label="Reset board" armed-label="Confirm reset" data-reset @confirm="session.view.game?.reset()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 12a8 8 0 1 0 2.6-5.9" />
          <path d="M4 4.5v4.5h4.5" />
        </svg>
      </ConfirmIconButton>
      <ShareMenu :key="session.view.key" :disabled="!session.view.game" :build="buildLink" />
      <ThemeToggle />
    </template>
    <template #header>
      <SegmentedButtons v-model="tier" :options="tiers" label="Difficulty" :checked="checked" />
      <p v-if="sharedLabel" class="shared" data-shared-label>{{ sharedLabel }}</p>
    </template>
    <PlayArea
      v-if="session.view.game"
      :key="session.view.key"
      :game="session.view.game"
      @solved="onSolved"
      @celebrate="celebrating = null"
    />
    <Stage v-else>
      <template #board>
        <BoardFrame class="loading" :class="{ failed }" data-loading />
      </template>
    </Stage>
  </AppShell>
</template>

<style scoped>
/* In the side-header layout the shell is as wide as its header, a full-size board and the hotbar, so they sit together. */
.pipedoku {
  --board-max: 640px;
  --hotbar-room: 110px;
  --shell-side-max: calc(
    2 * var(--space-4) + var(--side-header-width) + var(--board-max) + var(--shadow-x) + var(--hotbar-room) + 2 * var(--space-5)
  );
}
/* Below 360 px the four tier buttons share one row instead of wrapping to three and one. Five would not fit: "Nightmare" would clip, so they wrap. */
@media (max-width: 359px) {
  .pipedoku:not(.five-tiers) {
    --segment-basis: 0;
    --segment-padding: 2px;
    --segment-font-size: 0.9em;
  }
}
/* The shared label is the puzzle's ID: tier and date. */
.shared {
  margin: var(--space-2) 0 0;
  font-size: 0.85rem;
  font-weight: 600;
  line-height: 1.2;
  color: var(--text);
}
.loading {
  aspect-ratio: 1;
  animation: pulse 1.2s ease-in-out infinite alternate;
}
.loading.failed {
  animation: none;
  opacity: 0.5;
}
@keyframes pulse {
  from {
    opacity: 0.55;
  }
  to {
    opacity: 1;
  }
}
</style>
