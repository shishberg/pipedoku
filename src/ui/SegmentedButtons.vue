<script setup lang="ts" generic="T extends string">
import ChunkyButton from './ChunkyButton.vue';

export interface SegmentOption<V extends string> {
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

defineSlots<{
  option?(props: { option: SegmentOption<T>; selected: boolean }): unknown;
}>();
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
      <slot name="option" :option="option" :selected="option.value === modelValue">
        {{ option.label }}
      </slot>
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

.segment {
  position: relative;
  flex: 1 1 4.25rem;
  padding-inline: var(--space-2);
}

/* In the shell's row layout the header column is narrow: two buttons a row. */
[data-layout='row'] .segment {
  flex-basis: calc(50% - var(--space-2));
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
