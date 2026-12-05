<script setup lang="ts">
import { AppShell, ConfirmIconButton, IconButton, SegmentedButtons, ThemeToggle } from './ui/index.ts';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import BoardFrame from './components/BoardFrame.vue';
import PlayArea from './components/PlayArea.vue';
import ShareMenu, { type ShareKind } from './components/ShareMenu.vue';
import Stage from './components/Stage.vue';
import { TIER_IDS, type TierId } from './engine/tiers';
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
};

const tiers = TIER_IDS.map((id) => ({ value: id, label: LABELS[id] }));

const session = createSession(props.loader ?? createWorkerLoader(), props.today, props.store, props.onNewDay);
session.select(session.tier);

/** The address holds the start code of a shared puzzle, so a reload resumes the saved progress instead of reapplying a link's walls. */
const setAddress = (hash: string): void => window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${hash}`);
function openAddress(): void {
  const code = codeFromHash(window.location.hash);
  if (code === '') return;
  if (session.openShared(code)) setAddress(`#${session.shared!.code}`);
  else setAddress('');
}
openAddress();

/** The address changed while the page was open. A link opens, and an empty or invalid hash (Back, or a bad paste) leaves a shared puzzle for the daily one. */
function onHashChange(): void {
  const code = codeFromHash(window.location.hash);
  if (code !== '' && session.openShared(code)) {
    setAddress(`#${session.shared!.code}`);
    return;
  }
  setAddress('');
  if (session.shared) session.select(session.tier);
}

const buildLink = (kind: ShareKind): string => {
  const game = session.current!;
  const code = encodeShare({ puzzle: game.puzzle, walls: kind === 'current' ? game.board : null, origin: session.origin });
  return shareUrl(code, window.location);
};
const sharedLabel = computed(() => {
  const shared = session.shared;
  return shared ? `Shared · ${LABELS[shared.origin.tier]} · ${formatShareDate(shared.origin.date)}` : null;
});

/** Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z and Ctrl+Y redo. Shift+arrow, the board's own key, is untouched. */
const onKey = (e: KeyboardEvent): void => {
  const game = session.current;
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

/** The buttons stay focusable when idle (aria-disabled), so a click must check. */
const onUndo = (): void => {
  if (session.current?.canUndo) session.current.undo();
};
const onRedo = (): void => {
  if (session.current?.canRedo) session.current.redo();
};

const onVisible = (): void => {
  if (document.visibilityState === 'visible') session.refresh();
};
onMounted(() => {
  document.addEventListener('visibilitychange', onVisible);
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', onHashChange);
});
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisible);
  document.removeEventListener('keydown', onKey);
  window.removeEventListener('hashchange', onHashChange);
});

/** The view key (a tier, for a daily game) whose win is playing on screen: its tier's check mark waits for the celebration. */
const celebrating = ref<string | null>(null);
const checked = computed(() => session.solvedTiers.filter((t) => t !== celebrating.value));
watch(
  () => session.viewKey,
  () => (celebrating.value = null),
);

/** No tier is selected while a shared puzzle is on screen. Any tier button returns to that tier's daily puzzle. */
const tier = computed<TierId | null>({
  get: () => (session.shared ? null : session.tier),
  set: (t) => {
    if (t === null) return;
    if (session.shared) setAddress('');
    session.select(t);
  },
});
</script>

<template>
  <AppShell class="pipedoku" title="Pipedoku">
    <template #actions>
      <IconButton label="Undo" data-undo :aria-disabled="session.current?.canUndo ? undefined : 'true'" @click="onUndo">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </svg>
      </IconButton>
      <IconButton label="Redo" data-redo :aria-disabled="session.current?.canRedo ? undefined : 'true'" @click="onRedo">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m15 14 5-5-5-5" />
          <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
        </svg>
      </IconButton>
      <ConfirmIconButton :key="session.viewKey" label="Reset board" armed-label="Confirm reset" data-reset @confirm="session.current?.reset()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 12a8 8 0 1 0 2.6-5.9" />
          <path d="M4 4.5v4.5h4.5" />
        </svg>
      </ConfirmIconButton>
      <ShareMenu :key="session.viewKey" :disabled="!session.current" :build="buildLink" />
      <ThemeToggle />
    </template>
    <template #header>
      <SegmentedButtons v-model="tier" :options="tiers" label="Difficulty" :checked="checked" />
      <p v-if="sharedLabel" class="shared" data-shared-label>{{ sharedLabel }}</p>
    </template>
    <PlayArea
      v-if="session.current"
      :key="session.viewKey"
      :game="session.current"
      @solved="celebrating = session.viewKey"
      @celebrate="celebrating = null"
    />
    <Stage v-else>
      <template #board>
        <BoardFrame class="loading" :class="{ failed: session.failed }" data-loading />
      </template>
    </Stage>
  </AppShell>
</template>

<style scoped>
/* In the side-header layout the shell is as wide as its header, a full-size board and the hotbar, so they sit together. */
.pipedoku {
  --board-max: 640px;
  --board-shadow: 6px;
  --hotbar-room: 110px;
  --shell-side-max: calc(
    2 * var(--space-4) + var(--side-header-width) + var(--board-max) + var(--board-shadow) + var(--hotbar-room) + 2 * var(--space-5)
  );
}
/* Below 360 px the four tier buttons share one row instead of wrapping to three and one. */
@media (max-width: 359px) {
  .pipedoku :deep(.segment) {
    flex-basis: 0;
    padding-inline: 2px;
    font-size: 0.9em;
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
