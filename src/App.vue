<script setup lang="ts">
import { AppShell, SegmentedButtons, ThemeToggle } from '@shishberg/ui';
import { computed, onMounted, onUnmounted } from 'vue';
import BoardFrame from './components/BoardFrame.vue';
import BoardView from './components/BoardView.vue';
import { TIER_IDS, type TierId } from './engine/tiers';
import { createWorkerLoader, type PuzzleLoader } from './game/loader';
import { createSession } from './game/session';

const props = defineProps<{ loader?: PuzzleLoader; today?: () => string }>();

const LABELS: Record<TierId, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
};

const tiers = TIER_IDS.map((id) => ({ value: id, label: LABELS[id] }));

const session = createSession(props.loader ?? createWorkerLoader(), props.today);
session.select('easy');

const onVisible = (): void => {
  if (document.visibilityState === 'visible') session.refresh();
};
onMounted(() => document.addEventListener('visibilitychange', onVisible));
onUnmounted(() => document.removeEventListener('visibilitychange', onVisible));

const tier = computed<TierId>({
  get: () => session.tier,
  set: (t) => session.select(t),
});
</script>

<template>
  <AppShell title="Pipedoku">
    <template #actions><ThemeToggle /></template>
    <template #header>
      <SegmentedButtons v-model="tier" :options="tiers" label="Difficulty" />
    </template>
    <BoardView v-if="session.current" :key="session.tier" :game="session.current" />
    <BoardFrame v-else class="loading" :class="{ failed: session.failed }" data-loading />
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
