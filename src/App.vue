<script setup lang="ts">
import { AppShell, ConfirmIconButton, SegmentedButtons, ThemeToggle } from '@shishberg/ui';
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

const onVisible = (): void => {
  if (document.visibilityState === 'visible') session.refresh();
};
onMounted(() => document.addEventListener('visibilitychange', onVisible));
onUnmounted(() => document.removeEventListener('visibilitychange', onVisible));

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
  <AppShell title="Pipedoku">
    <template #actions>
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
