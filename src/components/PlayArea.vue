<script setup lang="ts">
/** One game's board and hotbar, plus the tile that follows the pointer while dragging. */
import { Hotbar } from '@shishberg/ui';
import { onMounted, onUnmounted } from 'vue';
import type { Game } from '../game/game';
import BoardView from './BoardView.vue';
import TileArt from './TileArt.vue';
import { usePlacement } from './placement';

const props = defineProps<{ game: Game }>();
const { tiles, selected, armed, preview, hover, toggle, deselect, pressSlot, pressCell } = usePlacement(props.game);

const onKey = (e: KeyboardEvent): void => {
  if (e.key === 'Escape') deselect();
};
onMounted(() => document.addEventListener('keydown', onKey));
onUnmounted(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="play">
    <BoardView :game="game" :tiles="tiles" :armed="armed" :hover="hover" @press="pressCell" />
    <Hotbar :items="tiles" :selected="selected" label="Tiles" @press="pressSlot" @activate="toggle">
      <template #item="{ item }">
        <svg viewBox="0 0 100 100" aria-hidden="true"><TileArt :tile="item" /></svg>
      </template>
    </Hotbar>
    <div
      v-if="preview"
      class="preview"
      data-drag-preview
      :style="{ left: `${preview.px}px`, top: `${preview.py}px`, width: `${preview.size}px`, height: `${preview.size}px` }"
    >
      <svg viewBox="0 0 100 100" aria-hidden="true"><TileArt :tile="preview.tile" :draft="preview.draft" /></svg>
    </div>
  </div>
</template>

<style scoped>
.play {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-5);
}
.preview {
  position: fixed;
  z-index: 10;
  transform: translate(-50%, -50%) scale(1.15);
  pointer-events: none;
  filter: drop-shadow(0 4px 0 var(--ink));
}
.preview svg {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
