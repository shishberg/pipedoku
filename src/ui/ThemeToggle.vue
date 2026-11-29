<script setup lang="ts">
import { computed, ref } from 'vue';
import IconButton from './IconButton.vue';
import { applyTheme, nextTheme, readStoredTheme } from './theme';

const choice = ref(readStoredTheme());
applyTheme(choice.value);

const label = computed(
  () => `Theme: ${choice.value}. Switch to ${nextTheme(choice.value)}.`,
);

function cycle() {
  choice.value = nextTheme(choice.value);
  applyTheme(choice.value);
}
</script>

<template>
  <IconButton data-theme-toggle :label="label" @click="cycle">
    <svg v-if="choice === 'light'" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
    </svg>
    <svg v-else-if="choice === 'dark'" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </svg>
    <svg v-else viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4a8 8 0 0 1 0 16z" style="fill: currentColor" />
    </svg>
  </IconButton>
</template>
