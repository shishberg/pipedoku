<script setup lang="ts" generic="T extends string">
import ChunkyButton from './ChunkyButton.vue';

interface SegmentOption<V extends string> {
  value: V;
  label: string;
}

defineProps<{
  options: readonly SegmentOption<T>[];
  /** The selected option, or null when none is selected. */
  modelValue: T | null;
  label: string;
  /** Options that show a check mark badge. */
  checked?: readonly T[];
}>();

defineEmits<{ 'update:modelValue': [value: T] }>();
</script>

<template>
  <div class="segments" role="group" :aria-label="label">
    <ChunkyButton
      v-for="option in options"
      :key="option.value"
      class="segment"
      :data-value="option.value"
      :selected="option.value === modelValue"
      @click="$emit('update:modelValue', option.value)"
    >
      {{ option.label }}
      <span v-if="checked?.includes(option.value)" class="badge" data-badge role="img" aria-label="Done">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.5 4.5 8.5-9.5" /></svg>
      </span>
    </ChunkyButton>
  </div>
</template>

<style scoped>
.segments {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

/* `--segment-basis`, `--segment-padding` and `--segment-font-size` can be set on any ancestor. */
.segments > .segment {
  position: relative;
  flex: 1 1 var(--segment-basis, 4.25rem);
  padding-inline: var(--segment-padding, var(--space-2));
  font-size: var(--segment-font-size, 1em);
}

.badge {
  position: absolute;
  top: -9px;
  right: -7px;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  color: var(--accent-ink);
  background: var(--ok);
  border: 2.5px solid var(--ink);
  border-radius: 50%;
  box-shadow: 0 2px 0 0 var(--ink);
  pointer-events: none;
}

.badge svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
