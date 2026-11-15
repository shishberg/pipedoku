<script setup lang="ts">
import { ref } from 'vue';
import { TIER_IDS, type TierId } from './engine/tiers';
import { AppShell, SegmentedButtons, ThemeToggle } from '@shishberg/ui';

const LABELS: Record<TierId, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
};

const tiers = TIER_IDS.map((id) => ({ value: id, label: LABELS[id] }));

const tier = ref<TierId>('easy');
</script>

<template>
  <AppShell title="Pipedoku">
    <template #actions><ThemeToggle /></template>
    <template #header>
      <SegmentedButtons v-model="tier" :options="tiers" label="Difficulty" />
    </template>
    <div class="board" />
  </AppShell>
</template>

<style scoped>
.board {
  width: 100%;
  aspect-ratio: 1;
  background: var(--surface-2);
  border: var(--border-width) solid var(--ink);
  border-radius: var(--radius-l);
  box-shadow: var(--shadow-big);
}
</style>
