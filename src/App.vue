<script setup lang="ts">
import { AppShell, ConfirmIconButton, IconButton, SegmentedButtons, ThemeToggle } from '@shishberg/ui';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import BoardFrame from './components/BoardFrame.vue';
import PlayArea from './components/PlayArea.vue';
import Stage from './components/Stage.vue';
import { TIER_IDS, type TierId } from './engine/tiers';
import { createWorkerLoader, type PuzzleLoader } from './game/loader';
import { createSession } from './game/session';
import type { Store } from './game/storage';

const props = defineProps<{ loader?: PuzzleLoader; today?: () => string; store?: Store }>();

const LABELS: Record<TierId, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
};

const tiers = TIER_IDS.map((id) => ({ value: id, label: LABELS[id] }));

const session = createSession(props.loader ?? createWorkerLoader(), props.today, props.store);
session.select(session.tier);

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
});
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisible);
  document.removeEventListener('keydown', onKey);
});

/** The tier whose win is playing on screen: its check mark waits for the celebration. */
const celebrating = ref<TierId | null>(null);
const checked = computed(() => session.solvedTiers.filter((t) => !(t === celebrating.value && t === session.tier)));
watch(
  () => session.tier,
  () => (celebrating.value = null),
);

const tier = computed<TierId>({
  get: () => session.tier,
  set: (t) => session.select(t),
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
      <ConfirmIconButton :key="session.tier" label="Reset board" armed-label="Confirm reset" data-reset @confirm="session.current?.reset()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 12a8 8 0 1 0 2.6-5.9" />
          <path d="M4 4.5v4.5h4.5" />
        </svg>
      </ConfirmIconButton>
      <ThemeToggle />
    </template>
    <template #header>
      <SegmentedButtons v-model="tier" :options="tiers" label="Difficulty" :checked="checked" />
    </template>
    <PlayArea
      v-if="session.current"
      :key="session.tier"
      :game="session.current"
      @solved="celebrating = session.tier"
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
  --hotbar-room: 200px;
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
