<script setup lang="ts">
withDefaults(defineProps<{ selected?: boolean; icon?: boolean }>(), {
  selected: undefined,
  icon: false,
});
</script>

<template>
  <button
    type="button"
    class="chunky"
    :class="{ selected, icon }"
    :aria-pressed="selected"
  >
    <slot />
  </button>
</template>

<style scoped>
.chunky {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: var(--tap);
  min-width: var(--tap);
  padding: var(--space-2) var(--space-4);
  font: inherit;
  font-weight: 600;
  color: var(--text);
  background: var(--surface);
  border: var(--border-width) solid var(--ink);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform 80ms ease-out,
    box-shadow 80ms ease-out,
    background-color 120ms;
}

.chunky.icon {
  padding: 0;
  width: var(--icon-size, var(--tap));
  height: var(--icon-size, var(--tap));
  min-width: 0;
  min-height: 0;
}

.chunky:hover {
  background: var(--surface-2);
}

.chunky:disabled,
.chunky:disabled:hover,
.chunky[aria-disabled='true'],
.chunky[aria-disabled='true']:hover {
  background: var(--surface);
  color: var(--text);
  opacity: 0.4;
  cursor: default;
  transform: none;
  box-shadow: var(--shadow);
}

.chunky.selected,
.chunky.selected:hover {
  background: var(--accent);
  color: var(--accent-ink);
  transform: translateY(var(--shadow-offset));
  box-shadow: 0 0 0 0 var(--ink);
}

.chunky:not(:disabled, [aria-disabled='true']):active,
.chunky.selected:not(:disabled, [aria-disabled='true']):active {
  transform: translateY(var(--shadow-offset));
  box-shadow: 0 0 0 0 var(--ink);
}

.chunky:focus-visible {
  outline: var(--border-width) solid var(--pipe-blue);
  outline-offset: 3px;
}
</style>
