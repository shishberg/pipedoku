<script setup lang="ts">
/** The right-click menu of one cell: every tile of the hotbar, to place it there. It hangs from the cell, and focus returns there. */
import { computed, onMounted } from 'vue';
import { tileLabel, type Tile } from '../engine/tiles';
import { tileFits } from '../engine/fit';
import type { Game } from '../game/game';
import TileArt from './TileArt.vue';
import { usePopupMenu } from './popup';

const props = defineProps<{
  game: Game;
  /** The hotbar's tile order. */
  tiles: readonly Tile[];
  cell: number;
  /** The cell's element. */
  anchor: HTMLElement;
}>();
const emit = defineEmits<{ close: [] }>();

const { el, open, style, show, close, onKeydown, onFocusOut } = usePopupMenu({
  anchor: () => props.anchor,
  onClose: () => emit('close'),
});

/** Every tile in hotbar order, and whether it fits the cell. Follows the board, so an undo while the menu is open stays correct. */
const items = computed(() => {
  const { puzzle, board } = props.game;
  const current = props.game.tiles[props.cell] ?? null;
  return props.tiles.map((tile) => ({ tile, fits: tileFits(puzzle, board, props.cell, tile), current: tile === current }));
});

const enabled = (b: HTMLElement): boolean => b.getAttribute('aria-disabled') !== 'true';
onMounted(() => void show((buttons) => buttons.find((b) => b.getAttribute('aria-current') === 'true' && enabled(b)) ?? buttons.find(enabled)));

function choose(tile: Tile, fits: boolean): void {
  if (!fits) return;
  props.game.placeTile(props.cell, tile); // a no-op on the current tile: the board is unchanged, so no undo step
  close(true);
}
</script>

<template>
  <div v-if="open" ref="el" class="popup menu" role="menu" aria-label="Place a tile" :style="style" @keydown="onKeydown" @focusout="onFocusOut" @contextmenu.prevent>
    <button
      v-for="item in items"
      :key="item.tile"
      type="button"
      role="menuitem"
      class="popup-item item"
      :class="{ out: !item.fits, current: item.current }"
      :aria-label="tileLabel(item.tile)"
      :aria-disabled="!item.fits || undefined"
      :aria-current="item.current || undefined"
      tabindex="-1"
      @click="choose(item.tile, item.fits)"
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <TileArt :tile="item.tile" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.menu {
  display: grid;
  grid-template-columns: repeat(5, 44px);
  gap: 6px;
}
.item {
  position: relative;
  width: 44px;
  height: 44px;
  padding: 0;
}
.item svg {
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
/* Faded to 35% part by part rather than with the button's own opacity, so the focus ring keeps full strength. */
.item.out {
  cursor: not-allowed;
  background: color-mix(in srgb, var(--surface) 35%, transparent);
  border-color: color-mix(in srgb, var(--ink) 35%, transparent);
  box-shadow: none;
}
/* The finished cell's own tile: a thick ink ring outside the border. The focus ring keeps its usual offset and covers the ring's outer edge, so it stays inside the menu's padding. */
.item.current {
  box-shadow: 0 0 0 3px var(--ink);
}
.item.current:not(.out) {
  background: var(--accent);
}
.item.current.out {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ink) 35%, transparent);
}
.item.out svg {
  opacity: 0.35;
}
</style>
