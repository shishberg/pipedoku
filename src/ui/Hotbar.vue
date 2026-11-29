<script setup lang="ts" generic="T">
/**
 * A row of square slots. Slots share the width evenly, so up to ten fit one row from 320px up.
 * Pointer and touch handling belongs to the host: the slots report presses and activations.
 * The host can set `--hotbar-width`, `--hotbar-columns`, `--hotbar-gap` (the gap between slots, which is also the padding) and `--slot-max` on any ancestor to resize it.
 * Slots are keyed by their item, so a reorder moves the buttons (and keyboard focus) with their items. Items should be distinct
 * strings, numbers or symbols; any other items, and repeats, are keyed by position instead.
 * `--slot-min` (default 0) is the smallest slot size: the hotbar never gets narrower than its columns of that size.
 */
const props = defineProps<{
  items: readonly T[];
  /** Index of the selected slot, or null. */
  selected: number | null;
  label: string;
}>();

const emit = defineEmits<{
  /** A pointer went down on a slot, so the host can start a drag. */
  press: [event: PointerEvent, index: number];
  /** A slot was tapped, clicked or activated from the keyboard. */
  activate: [index: number];
}>();

const keyOf = (item: T, index: number): string | number | symbol => (typeof item === 'object' || typeof item === 'function' || typeof item === 'boolean' || typeof item === 'undefined' || props.items.indexOf(item) !== index ? `#${index}` : (item as string | number | symbol));

defineSlots<{ item(props: { item: T; index: number; selected: boolean }): unknown }>();
</script>

<template>
  <div class="hotbar" role="toolbar" :aria-label="label" :style="{ '--slots': props.items.length }">
    <button
      v-for="(item, index) in items"
      :key="keyOf(item, index)"
      type="button"
      class="slot"
      :class="{ selected: index === selected }"
      :data-slot="index"
      :aria-pressed="index === selected"
      @pointerdown="emit('press', $event, index)"
      @click="emit('activate', index)"
      @contextmenu.prevent
    >
      <slot name="item" :item="item" :index="index" :selected="index === selected" />
    </button>
  </div>
</template>

<style scoped>
.hotbar {
  --gap: var(--hotbar-gap, clamp(2px, 1.2vw, 8px));
  container-type: inline-size;
  display: grid;
  grid-template-columns: repeat(var(--hotbar-columns, var(--slots)), minmax(0, var(--slot-max, 76px)));
  justify-content: center;
  gap: var(--gap);
  width: var(--hotbar-width, min(100%, 560px));
  min-width: calc(var(--hotbar-columns, var(--slots)) * var(--slot-min, 0px) + (var(--hotbar-columns, var(--slots)) - 1) * var(--gap) + 2 * var(--gap) + 2 * var(--border-width));
  padding: var(--gap);
  background: var(--surface-2);
  border: var(--border-width) solid var(--ink);
  border-radius: var(--radius-l);
  box-shadow: var(--shadow-big);
}

.slot {
  appearance: none;
  position: relative;
  aspect-ratio: 1;
  min-width: 0;
  padding: 0;
  background: var(--surface);
  border: 2px solid var(--ink);
  border-radius: clamp(5px, 1.6vw, var(--radius-s));
  box-shadow: 0 3px 0 0 var(--ink);
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform 80ms ease-out,
    box-shadow 80ms ease-out,
    background-color 120ms;
}

@container (min-width: 340px) {
  .slot {
    border-width: var(--border-width);
  }
}

.slot > :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

@media (hover: hover) {
  .slot:hover {
    background: var(--cell-done-bg);
  }
}

.slot.selected {
  background: var(--accent);
  transform: translateY(3px);
  box-shadow: 0 0 0 0 var(--ink);
  outline: 3px solid var(--ink);
  outline-offset: 1px;
}

.slot:focus-visible {
  outline: var(--border-width) solid var(--pipe-blue);
  outline-offset: 3px;
}
</style>
